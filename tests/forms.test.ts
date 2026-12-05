import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { URL as NodeURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { onRequest as waitlist } from "../functions/api/waitlist";
import { onRequest as voiceAudit } from "../functions/api/voice-agent-audit";

const origin = "https://www.zasp.dev";
const migration = readFileSync(new NodeURL("../migrations/0001_forms.sql", import.meta.url), "utf8");

let sqlite: DatabaseSync;
let binding: D1Database;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(migration);
  binding = {
    prepare(sql: string) {
      return {
        bind(...parameters: SQLInputValue[]) {
          return {
            async run() {
              sqlite.prepare(sql).run(...parameters);
              return { success: true };
            },
          };
        },
      };
    },
  } as D1Database;
});

afterEach(() => sqlite.close());

function post(
  endpoint: "waitlist" | "voice-agent-audit",
  fields: Record<string, string>,
  options: { native?: boolean; origin?: string; json?: boolean; database?: boolean } = {},
) {
  const handler = endpoint === "waitlist" ? waitlist : voiceAudit;
  const headers = new Headers({
    Accept: options.native ? "text/html" : "application/json",
    Origin: options.origin ?? origin,
  });
  if (options.json) headers.set("Content-Type", "application/json");
  const request = new Request(`${origin}/api/${endpoint}`, {
    method: "POST",
    headers,
    body: options.json ? JSON.stringify(fields) : new URLSearchParams(fields),
  });
  const env = options.database === false ? {} : { WAITLIST_DB: binding };
  return handler({ request, env } as Parameters<typeof handler>[0]);
}

describe("Pages form submissions", () => {
  it("keeps one normalized email per source and preserves the first request", async () => {
    const first = await post("waitlist", {
      email: " Person@Example.com ",
      source: "demo",
      interest: "AI agents",
    });
    const duplicate = await post("waitlist", {
      email: "person@example.com",
      source: "demo",
      interest: "Cloud access",
    });
    const early = await post("waitlist", { email: "person@example.com" }, { json: true });

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ message: expect.any(String) });
    expect(duplicate.status).toBe(200);
    expect(early.status).toBe(200);
    expect(sqlite.prepare("SELECT email, source, interest FROM waitlist_signups ORDER BY source").all())
      .toEqual([
        { email: "person@example.com", source: "demo", interest: "AI agents" },
        { email: "person@example.com", source: "early-access", interest: "" },
      ]);
  });

  it("redirects a native demo POST to the demo confirmation", async () => {
    const response = await post("waitlist", { email: "hello@example.com", source: "demo" }, { native: true });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/thanks/?form=demo");
  });

  it("accepts browser FormData and saves a voice audit request independently", async () => {
    const form = new FormData();
    form.set("email", "voice@example.com");
    form.set("agentUrl", "https://example.com/voice");
    form.set("details", "Our agent books sales calls.");
    const request = new Request(`${origin}/api/voice-agent-audit`, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
    });
    for (const payload of [request.clone(), request]) {
      const response = await voiceAudit({
        request: payload,
        env: { WAITLIST_DB: binding },
      } as Parameters<typeof voiceAudit>[0]);
      expect(response.status).toBe(200);
    }
    expect(sqlite.prepare("SELECT email, agent_url, details FROM voice_agent_audit_requests").all())
      .toEqual([{
        email: "voice@example.com",
        agent_url: "https://example.com/voice",
        details: "Our agent books sales calls.",
      }]);
    expect(sqlite.prepare("SELECT email FROM waitlist_signups").all()).toEqual([]);
  });

  it("rejects malformed email, unsafe URL and oversized entries without writing", async () => {
    expect((await post("waitlist", { email: "person" })).status).toBe(400);
    expect((await post("voice-agent-audit", {
      email: "person@example.com",
      agentUrl: "http://example.com/voice",
    })).status).toBe(400);
    expect((await post("voice-agent-audit", {
      email: "person@example.com",
      details: "x".repeat(20_000),
    })).status).toBe(413);
    expect(sqlite.prepare("SELECT email FROM waitlist_signups").all()).toEqual([]);
    expect(sqlite.prepare("SELECT email FROM voice_agent_audit_requests").all()).toEqual([]);
  });

  it("rejects browser cross-origin posts and silently discards honeypot entries", async () => {
    const email = "bot@example.com";
    expect((await post("waitlist", { email }, { origin: "https://somewhere.example" })).status).toBe(403);
    expect((await post("waitlist", { email, website: "spam" })).status).toBe(200);
    expect(sqlite.prepare("SELECT email FROM waitlist_signups").all()).toEqual([]);
  });

  it("returns a retriable error when D1 isn't configured", async () => {
    const response = await post("waitlist", { email: "person@example.com" }, { database: false });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ message: expect.any(String) });
  });
});
