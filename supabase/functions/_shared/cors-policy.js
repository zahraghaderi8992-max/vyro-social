const DEFAULT_ALLOWED_ORIGINS = [
  "https://vyro-web-b9p.pages.dev",
  "https://zahraghaderi8992-max.github.io",
  "https://vyro-ai-engine.vyro-social.workers.dev",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
];

export function getCorsHeaders(request, configuredOrigins = "") {
  const origin = request.headers.get("Origin") || "";
  const configured = String(configuredOrigins || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const allowedOrigins = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  const headers = {
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-supabase-api-version, prefer",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
