import { getCorsHeaders } from "../_shared/cors-policy.js";

const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...getCorsHeaders(req, Deno.env.get("VYRO_ALLOWED_ORIGINS") || ""), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: getCorsHeaders(req, Deno.env.get("VYRO_ALLOWED_ORIGINS") || "") });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization") || "";
  const apiKey = req.headers.get("apikey") || "";
  if (!authorization.startsWith("Bearer ") || !apiKey) return json(req, { error: "ورود معتبر لازم است." }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "https://drwnfifwvyfplsiqnvlp.supabase.co";
  try {
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", { headers: { apikey: apiKey, Authorization: authorization } });
    if (!authResponse.ok) return json(req, { error: "نشست ورود معتبر نیست." }, 401);
    const user = await authResponse.json();
    const profileResponse = await fetch(supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=role", {
      headers: { apikey: apiKey, Authorization: authorization, Accept: "application/json" },
    });
    const profiles = profileResponse.ok ? await profileResponse.json() : [];
    if (!Array.isArray(profiles) || profiles[0]?.role !== "owner") return json(req, { error: "فقط مالک می‌تواند اجرای Edit Sorce را آغاز کند." }, 403);
    const payload = await req.json();
    const jobId = String(payload?.jobId || "");
    if (!jobId) return json(req, { error: "شناسه وظیفه ارسال نشده است." }, 400);
    const jobResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs?id=eq." + encodeURIComponent(jobId) + "&select=id,status,target_agent,approved_by", {
      headers: { apikey: apiKey, Authorization: authorization, Accept: "application/json" },
    });
    const jobs = jobResponse.ok ? await jobResponse.json() : [];
    const job = Array.isArray(jobs) ? jobs[0] : null;
    if (!job || job.target_agent !== "edit_sorc" || job.status !== "approved" || job.approved_by !== user.id) {
      return json(req, { error: "وظیفه هنوز تأیید نشده یا برای Edit Sorce نیست." }, 409);
    }
    const workerResponse = await fetch("https://vyro-ai-engine.vyro-social.workers.dev", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authorization, apikey: apiKey },
      body: JSON.stringify({ service: "edit_sorc", jobId }),
    });
    const result = await workerResponse.json().catch(() => ({}));
    if (!workerResponse.ok) return json(req, { error: result?.error || "عامل اجرایی نتوانست وظیفه را اجرا کند.", code: result?.code || "EDIT_SORC_RUN_FAILED" }, workerResponse.status || 502);
    return json(req, result);
  } catch (error) {
    console.error("VYRO Edit Sorce runner failed", error);
    return json(req, { error: "اجرای Edit Sorce ناموفق بود." }, 502);
  }
});
