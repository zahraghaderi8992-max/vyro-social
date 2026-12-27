import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const apiKey = req.headers.get("apikey") || "";
  if (!authorization.startsWith("Bearer ") || !apiKey) return json({ error: "ورود معتبر لازم است." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "https://drwnfifwvyfplsiqnvlp.supabase.co";
  try {
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: apiKey, Authorization: authorization },
    });
    if (!authResponse.ok) return json({ error: "نشست ورود معتبر نیست." }, 401);
    const user = await authResponse.json();
    const payload = await req.json();
    const agentKey = String(payload?.agentKey || "");
    const conversationId = String(payload?.conversationId || "");
    const message = String(payload?.message || "").trim();
    if (!["ai_support", "live_kod", "edit_sorc"].includes(agentKey) || !conversationId || !message || message.length > 12000) {
      return json({ error: "درخواست ناقص یا نامعتبر است." }, 400);
    }

    const profileResponse = await fetch(supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=role", {
      headers: { apikey: apiKey, Authorization: authorization, Accept: "application/json" },
    });
    const profileRows = profileResponse.ok ? await profileResponse.json() : [];
    const isOwner = Array.isArray(profileRows) && profileRows[0]?.role === "owner";
    const permissionKey = agentKey === "ai_support" ? "support" : agentKey;
    if (!isOwner) {
      const accessResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_operators?user_id=eq." + encodeURIComponent(user.id) + "&select=permissions", {
        headers: { apikey: apiKey, Authorization: authorization, Accept: "application/json" },
      });
      const accessRows = accessResponse.ok ? await accessResponse.json() : [];
      if (!Array.isArray(accessRows) || accessRows.length === 0 || accessRows[0]?.permissions?.[permissionKey] !== true) {
        return json({ error: "این گفت‌وگوی اختصاصی فقط برای مالک و افراد تأییدشده است." }, 403);
      }
    }

    if (agentKey === "edit_sorc") {
      const title = message.replace(/\s+/g, " ").slice(0, 170) || "درخواست تغییر کد";
      const job = {
        source_agent: "owner",
        target_agent: "edit_sorc",
        job_type: "feature_change",
        title,
        prompt: message,
        status: isOwner ? "approved" : "awaiting_owner_approval",
        requested_by: user.id,
        approved_by: isOwner ? user.id : null,
        approved_at: isOwner ? new Date().toISOString() : null,
      };
      const insertResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs", {
        method: "POST",
        headers: { apikey: apiKey, Authorization: authorization, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(job),
      });
      const inserted = await insertResponse.json().catch(() => null);
      if (!insertResponse.ok) return json({ error: "ثبت درخواست برای Edit Sorce انجام نشد.", detail: JSON.stringify(inserted).slice(0, 240) }, 502);
      return json({
        answer: isOwner
          ? "درخواست مستقیم مالک ثبت و تأیید شد. اجرای واقعی تغییرات پس از اتصال عامل اجرایی GitHub فعال می‌شود؛ هنوز هیچ فایلی تغییر نکرده است."
          : "درخواست ثبت شد و تا تأیید مالک در صف انتظار می‌ماند.",
        job: Array.isArray(inserted) ? inserted[0] : inserted,
      });
    }

    const workerService = agentKey === "live_kod" ? "code" : "assistant";
    const modelId = agentKey === "live_kod" ? "cf-llama-strong" : "cf-llama-fast";
    const ownerInstructions = agentKey === "live_kod"
      ? "تو Live Kod هستی؛ فقط برای مالک وایرو گزارش فنی می‌نویسی. مخزن و وضعیت CI را فقط از داده‌های واقعاً دریافت‌شده تحلیل کن. هر مورد را با شماره، وضعیت انجام‌شدن، علت و اقدام بعدی بنویس. هیچ کدی را تغییر نده، commit نکن و ادعای رفع باگ بدون شواهد نکن. اگر تغییر سورس لازم است، پیشنهاد ساخت job برای Edit Sorce بده و صریحاً منتظر تأیید مالک بمان."
      : "تو AI Support اختصاصی مالک وایرو هستی. پیام مالک را تحلیل کن، وضعیت سامانه را روشن و بی‌طرفانه توضیح بده، مواردی را که به Live Kod یا Edit Sorce مربوط است تشخیص بده. بدون تأیید صریح مالک هیچ job تغییردهنده‌ای را تأیید نکن. هیچ ادعای دسترسی یا اجرای انجام‌نشده نداشته باش.";
    const workerResponse = await fetch("https://vyro-ai-engine.vyro-social.workers.dev", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authorization, apikey: apiKey },
      body: JSON.stringify({
        service: workerService,
        modelId,
        messages: [{ role: "user", content: message }],
        preferences: { tone: "professional", language: "auto", custom_instructions: ownerInstructions, memory_enabled: false },
        projectSnapshot: {
          product: "VYRO",
          repository: "zahraghaderi8992-max/vyro-social",
          branch: "main",
          reportWindow: "7 days",
          requestedBy: "mohammad0900",
          agent: agentKey,
        },
      }),
    });
    const workerBody = await workerResponse.json().catch(() => ({}));
    if (!workerResponse.ok || workerBody?.error) {
      return json({ error: workerBody?.error || "عامل هوشمند فعلاً پاسخ نداد.", detail: workerBody?.code || null }, workerResponse.status || 502);
    }
    return json({ answer: workerBody.answer || "پاسخی دریافت نشد.", model: workerBody.model, provider: workerBody.provider, quota: workerBody.quota });
  } catch (error) {
    console.error("VYRO owner agent bridge failed", error);
    return json({ error: "ارتباط با عامل هوشمند برقرار نشد." }, 502);
  }
});
