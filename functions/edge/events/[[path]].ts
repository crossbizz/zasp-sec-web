const siteOrigin = "https://www.zasp.dev";
const proxyPrefix = "/edge/events";
const ingestionOrigin = "https://us.i.posthog.com";
const assetOrigin = "https://us-assets.i.posthog.com";

const ingestionPath = /^\/(?:e|flags|i\/v0\/e|i\/v1\/analytics\/events)\/?$/;
const assetPath = /^\/(?:array\/phc_[A-Za-z0-9_-]+\/config|static\/(?:\d+\.\d+\.\d+\/)?web-vitals(?:-v2)?\.js)$/;
const upstreamRequestHeaders = [
  "Accept", "Content-Type", "Content-Encoding", "User-Agent",
  "PostHog-Sdk-Info", "PostHog-Attempt", "PostHog-Request-Id", "PostHog-Request-Timestamp",
];
const upstreamResponseHeaders = ["Content-Type", "Content-Encoding", "Retry-After"];
const privateResponseHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "sandbox; default-src 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export const onRequest: PagesFunction = async ({ request }) => {
  const incoming = new URL(request.url);
  if (incoming.origin !== siteOrigin || !incoming.pathname.startsWith(proxyPrefix + "/")) {
    return new Response(null, { status: 404, headers: privateResponseHeaders });
  }

  const path = incoming.pathname.slice(proxyPrefix.length);
  const isAsset = assetPath.test(path);
  if (!isAsset && !ingestionPath.test(path)) {
    return new Response(null, { status: 404, headers: privateResponseHeaders });
  }

  const method = isAsset ? "GET" : "POST";
  if (request.method !== method) {
    return new Response(null, { status: 405, headers: { ...privateResponseHeaders, Allow: method } });
  }

  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if ((origin && origin !== siteOrigin) || (fetchSite && fetchSite !== "same-origin")) {
    return new Response(null, { status: 403, headers: privateResponseHeaders });
  }

  const upstream = new URL(isAsset ? assetOrigin : ingestionOrigin);
  upstream.pathname = path;
  upstream.search = incoming.search;

  // Build new headers instead of forwarding website cookies, authentication or referrers.
  const headers = new Headers();
  for (const name of upstreamRequestHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!isAsset) {
    // Pages supplies the client IP. An inbound X-Forwarded-For can be supplied by the caller.
    const clientIP = request.headers.get("CF-Connecting-IP");
    if (clientIP) headers.set("X-Forwarded-For", clientIP);
  }
  if (path === "/i/v1/analytics/events" || path === "/i/v1/analytics/events/") {
    const authorization = request.headers.get("Authorization");
    if (authorization && /^Bearer phc_[A-Za-z0-9_-]+$/.test(authorization)) {
      headers.set("Authorization", authorization);
    }
  }

  try {
    const response = await fetch(upstream, {
      method,
      headers,
      body: isAsset ? undefined : request.body,
      redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return new Response(null, { status: 502, headers: privateResponseHeaders });
    }
    const responseHeaders = new Headers(privateResponseHeaders);
    for (const name of upstreamResponseHeaders) {
      const value = response.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return new Response(null, { status: 502, headers: privateResponseHeaders });
  }
};
