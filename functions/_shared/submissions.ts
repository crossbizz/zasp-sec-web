export type FormEnv = {
  WAITLIST_DB?: D1Database;
};

type Form = "waitlist" | "demo" | "voice-agent-audit";
type Fields = FormData | Record<string, unknown>;

const maxBodyBytes = 16_384;
const emailPattern = /^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;

const forms = {
  waitlist: {
    back: "/early-access/",
    confirmation: "You're on the early-access list.",
  },
  demo: {
    back: "/#demo",
    confirmation: "We received your demo request.",
  },
  "voice-agent-audit": {
    back: "/resources/voice-agent-audit/#request-audit",
    confirmation: "We received your voice agent audit request.",
  },
};

class FormError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

async function readFields(request: Request, mediaType: string): Promise<Fields> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!["application/json", "application/x-www-form-urlencoded", "multipart/form-data"].includes(mediaType)) {
    throw new FormError(415, "Use a supported form format and try again.");
  }
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    throw new FormError(413, "This submission is too long.");
  }

  const reader = request.body?.getReader();
  if (!reader) throw new FormError(400, "The form is empty.");

  const bytes = new Uint8Array(maxBodyBytes);
  let length = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (length + chunk.value.byteLength > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new FormError(413, "This submission is too long.");
      }
      bytes.set(chunk.value, length);
      length += chunk.value.byteLength;
    }
  } catch (error) {
    if (error instanceof FormError) throw error;
    throw new FormError(400, "We couldn't read the form. Please try again.");
  } finally {
    reader.releaseLock();
  }

  const body = new Response(bytes.subarray(0, length), { headers: { "Content-Type": contentType } });
  try {
    if (mediaType !== "application/json") return await body.formData();

    const fields: unknown = await body.json();
    if (typeof fields === "object" && fields !== null && !Array.isArray(fields)) {
      return fields as Record<string, unknown>;
    }
  } catch {
    // Parsing errors use the same response as an invalid form body.
  }
  throw new FormError(400, "We couldn't read the form. Please try again.");
}

function field(fields: Fields, name: string, maxLength: number, message: string): string {
  let value: unknown;
  if (fields instanceof FormData) {
    const values = fields.getAll(name);
    if (values.length > 1) throw new FormError(400, message);
    [value] = values;
  } else if (Object.hasOwn(fields, name)) {
    value = fields[name];
  }

  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > maxLength || value.includes("\0")) {
    throw new FormError(400, message);
  }
  return value.trim();
}

function validEmail(fields: Fields): string {
  const message = "Enter a valid email address.";
  const email = field(fields, "email", 254, message).toLowerCase();
  const [localPart = ""] = email.split("@");
  if (
    !emailPattern.test(email) || localPart.length > 64 ||
    localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")
  ) {
    throw new FormError(400, message);
  }
  return email;
}

function validAgentUrl(fields: Fields): string {
  const message = "Enter a valid HTTPS link for your voice agent.";
  const value = field(fields, "agentUrl", 2048, message);
  if (!value) return "";

  if (/^https:\/\//i.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    if (!url.username && !url.password) return url.href;
  }
  throw new FormError(400, message);
}

function formResponse(form: Form, expectsJson: boolean, status: number, message: string): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  });
  if (status === 405) headers.set("Allow", "POST");
  if (expectsJson) return Response.json({ message }, { status, headers });
  if (status === 200) {
    headers.set("Location", `/thanks/?form=${form}`);
    return new Response(null, { status: 303, headers });
  }

  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Submission error | Zasp</title>
<main>
  <h1>We couldn't submit your request</h1>
  <p>${message}</p>
  <p><a href="${forms[form].back}">Return to the form</a></p>
</main>
</html>`, { status, headers });
}

export async function handleSubmission(
  request: Request,
  database: D1Database | undefined,
  endpoint: "waitlist" | "voice-agent-audit",
): Promise<Response> {
  let form: Form = endpoint;
  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  const expectsJson = mediaType === "application/json" || Boolean(
    request.headers.get("accept")?.split(",").some((type) => type.split(";")[0]?.trim().toLowerCase() === "application/json"),
  );
  const reply = (status: number, message: string) => formResponse(form, expectsJson, status, message);

  if (request.method !== "POST") return reply(405, "Submit the form using POST.");
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return reply(403, "Submit this form from the Zasp website.");
  }

  try {
    const fields = await readFields(request, mediaType);
    if (endpoint === "waitlist") {
      const sourceMessage = "Return to the Zasp form and try again.";
      const source = field(fields, "source", 20, sourceMessage);
      if (source === "demo") form = "demo";
      else if (source && source !== "early-access") throw new FormError(400, sourceMessage);
    }
    if (field(fields, "website", maxBodyBytes, "Please check the form and try again.")) {
      return reply(200, forms[form].confirmation);
    }

    const email = validEmail(fields);
    if (!database) return reply(503, "We couldn't save your request. Please try again in a moment.");

    const statement = form === "voice-agent-audit"
      ? database.prepare(`INSERT INTO voice_agent_audit_requests (email, agent_url, details)
          VALUES (?, ?, ?) ON CONFLICT (email, agent_url, details) DO NOTHING`)
        .bind(email, validAgentUrl(fields), field(fields, "details", 1200, "Use 1,200 characters or fewer for the details."))
      : database.prepare(`INSERT INTO waitlist_signups (email, source, interest)
          VALUES (?, ?, ?) ON CONFLICT (email, source) DO NOTHING`)
        .bind(email, form === "demo" ? "demo" : "early-access", field(fields, "interest", 160, "Use 160 characters or fewer for your area of interest."));

    const result = await statement.run();
    if (!result.success) throw new Error("D1 write did not succeed.");
    return reply(200, forms[form].confirmation);
  } catch (error) {
    if (error instanceof FormError) return reply(error.status, error.message);
    return reply(503, "We couldn't save your request. Please try again in a moment.");
  }
}
