import { NextResponse } from "next/server";

/**
 * Generates permissive CORS headers for ResuMake web + Chrome Extension requests.
 * Echoes the requesting Origin when present (e.g. chrome-extension://... or job board tabs).
 */
export function buildCorsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get("origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function withCors(res: NextResponse, req?: Request): NextResponse {
  const headers = buildCorsHeaders(req);
  for (const [k, v] of Object.entries(headers)) {
    res.headers.set(k, v);
  }
  return res;
}

export function handleCorsPreflight(req: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(req),
  });
}
