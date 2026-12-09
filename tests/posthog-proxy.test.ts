import { afterEach, expect, it, vi } from "vitest";
import { onRequest } from "../functions/edge/events/[[path]]";
import productionRoutes from "../public/_routes.json";

const origin = "https://www.zasp.dev";

function proxy(path: string, options?: RequestInit) {
  const request = new Request(`${origin}/edge/events/${path}`, options);
  return onRequest({ request } as Parameters<typeof onRequest>[0]);
}

afterEach(() => vi.unstubAllGlobals());

it("routes production analytics traffic to Pages Functions", () => {
  expect(productionRoutes.include).toContain("/edge/events/*");
});

it("forwards the SDK payload and Cloudflare's client IP without site credentials", async () => {
  const body = '{"event":"$pageview"}';
  const upstream = vi.fn(async (input: URL, init: RequestInit) => {
    expect(input.href).toBe("https://us.i.posthog.com/e/?ip=1&compression=base64");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    const headers = new Headers(init.headers);
    expect(headers.get("X-Forwarded-For")).toBe("203.0.113.8");
    expect(headers.get("User-Agent")).toBe("test-browser");
    expect(headers.get("Content-Type")).toBe("text/plain");
    expect(headers.get("Content-Encoding")).toBe("gzip");
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("Cookie")).toBeNull();
    expect(headers.get("Referer")).toBeNull();
    expect(await new Response(init.body).text()).toBe(body);
    return new Response('{"status":1}', {
      status: 202,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": "upstream=blocked",
        "Retry-After": "1",
      },
    });
  });
  vi.stubGlobal("fetch", upstream);

  const response = await proxy("e/?ip=1&compression=base64", {
    method: "POST",
    body,
    headers: {
      "Origin": origin,
      "User-Agent": "test-browser",
      "Content-Type": "text/plain",
      "Content-Encoding": "gzip",
      "CF-Connecting-IP": "203.0.113.8",
      "X-Forwarded-For": "198.51.100.3",
      "Authorization": "Bearer website-auth-token",
      "Cookie": "site-session=private",
      "Referer": `${origin}/?private=query`,
    },
  });

  expect(upstream).toHaveBeenCalledOnce();
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual({ status: 1 });
  expect(response.headers.get("Retry-After")).toBe("1");
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

it("routes remote config and the web vitals asset to the US asset endpoint", async () => {
  const upstream = vi.fn(async (_input: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    expect(headers.has("X-Forwarded-For")).toBe(false);
    expect(headers.has("Cookie")).toBe(false);
    return new Response("asset");
  });
  vi.stubGlobal("fetch", upstream);

  await proxy("array/phc_test/config", { headers: { "CF-Connecting-IP": "203.0.113.8", "Cookie": "session=private" } });
  await proxy("static/1.457.11/web-vitals.js?v=1.457.11");

  expect(upstream.mock.calls.map(([url]) => url.href)).toEqual([
    "https://us-assets.i.posthog.com/array/phc_test/config",
    "https://us-assets.i.posthog.com/static/1.457.11/web-vitals.js?v=1.457.11",
  ]);
});

it("forwards capture v1 SDK headers and only the public project token", async () => {
  const upstream = vi.fn(async (_input: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer phc_public_test");
    expect(headers.get("PostHog-Sdk-Info")).toBe("sdk");
    expect(headers.get("PostHog-Request-Id")).toBe("request-id");
    expect(headers.has("X-Forwarded-For")).toBe(false);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", upstream);

  const response = await proxy("i/v1/analytics/events", {
    method: "POST",
    headers: {
      "Authorization": "Bearer phc_public_test",
      "PostHog-Sdk-Info": "sdk",
      "PostHog-Request-Id": "request-id",
      "X-Forwarded-For": "198.51.100.3",
    },
    body: "{}",
  });

  expect(response.status).toBe(204);
  expect(upstream).toHaveBeenCalledOnce();
});

it("rejects other endpoints, methods and browser origins at the edge", async () => {
  const upstream = vi.fn();
  vi.stubGlobal("fetch", upstream);

  expect((await proxy("api/projects/795548")).status).toBe(404);
  expect((await proxy("//other.example/e/")).status).toBe(404);
  expect((await proxy("static/toolbar.js")).status).toBe(404);
  expect((await proxy("e/")).status).toBe(405);
  expect((await proxy("flags/", { method: "POST", headers: { Origin: "https://other.example" }, body: "{}" })).status).toBe(403);
  expect((await proxy("array/phc_test/config", { headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it("drops upstream redirects instead of sending the browser to another host", async () => {
  const upstream = vi.fn(async () => Response.redirect("https://other.example"));
  vi.stubGlobal("fetch", upstream);

  const response = await proxy("e/", { method: "POST", body: "{}" });

  expect(response.status).toBe(502);
  expect(response.headers.get("Location")).toBeNull();
  expect(upstream).toHaveBeenCalledOnce();
});
