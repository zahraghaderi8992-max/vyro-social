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
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: apiKey, Authorization: authorization },
    });
    if (!authResponse.ok) return json(req, { error: "نشست ورود معتبر نیست." }, 401);
    const user = await authResponse.json();
    const payload = await req.json();
    const agentKey = String(payload?.agentKey || "");
    const conversationId = String(payload?.conversationId || "");
    const message = String(payload?.message || "").trim();
    if (!["ai_support", "live_kod", "edit_sorc"].includes(agentKey) || !conversationId || !message || message.length > 12000) {
      return json(req, { error: "درخواست ناقص یا نامعتبر است." }, 400);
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
        return json(req, { error: "این گفت‌وگوی اختصاصی فقط برای مالک و افراد تأییدشده است." }, 403);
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
      if (!insertResponse.ok) return json(req, { error: "ثبت درخواست برای Edit Sorce انجام نشد.", detail: JSON.stringify(inserted).slice(0, 240) }, 502);
      return json(req, {
        answer: isOwner
          ? "درخواست مستقیم مالک ثبت و تأیید شد. اجرای واقعی تغییرات پس از اتصال عامل اجرایی GitHub فعال می‌شود؛ هنوز هیچ فایلی تغییر نکرده است."
          : "درخواست ثبت شد و تا تأیید مالک در صف انتظار می‌ماند.",
        job: Array.isArray(inserted) ? inserted[0] : inserted,
      });
    }

    const historyResponse = await fetch(
      supabaseUrl + "/rest/v1/vyro_agent_messages?conversation_id=eq." + encodeURIComponent(conversationId) +
      "&agent_key=eq." + encodeURIComponent(agentKey) +
      "&select=sender_type,content,created_at&order=created_at.desc&limit=16",
      { headers: { apikey: apiKey, Authorization: authorization, Accept: "application/json" } },
    );
    const historyRows = historyResponse.ok ? await historyResponse.json() : [];
    const orderedHistory = Array.isArray(historyRows) ? historyRows.slice().reverse() : [];
    // The UI stores the current owner/operator message before invoking this function.
    // Remove that final copy and append it exactly once below.
    const lastHistory = orderedHistory[orderedHistory.length - 1];
    if (lastHistory && ["owner", "operator"].includes(lastHistory.sender_type) && lastHistory.content === message) {
      orderedHistory.pop();
    }
    const conversationMessages = orderedHistory
      .filter((row: { sender_type?: string; content?: string }) => typeof row.content === "string")
      .map((row: { sender_type?: string; content?: string }) => ({
        role: row.sender_type === "agent" ? "assistant" : "user",
        content: String(row.content).slice(0, 9000),
      }))
      .slice(-14);
    conversationMessages.push({ role: "user", content: message.slice(0, 9000) });

    const workerService = agentKey === "live_kod" ? "code" : "assistant";
    const modelId = agentKey === "live_kod" ? "si-hybrid" : "cf-llama-fast";
    const ownerInstructions = agentKey === "live_kod"
      ? "تو Live Kod هستی؛ فقط برای مالک وایرو گزارش فنی می‌نویسی. مخزن و وضعیت CI را فقط از داده‌های واقعاً دریافت‌شده تحلیل کن. گزارش هفت روز اخیر را با شماره‌گذاری، وضعیت، علت و اقدام بعدی بنویس. برای هر مورد فقط از نماد متنی ✓ در صورت وجود issue بسته یا PR mergeشده استفاده کن؛ برای مورد باز، شکست‌خورده یا حل‌نشده از × استفاده کن. از عنوان commit به‌تنهایی نتیجه نگیر که باگ رفع شده است. هیچ کدی را تغییر نده، commit نکن و ادعای رفع باگ بدون شواهد نکن. در انتهای پاسخ دقیقاً یک بلوک [[VYRO_EDIT_TASKS]] و سپس یک آرایه JSON معتبر و سپس [[/VYRO_EDIT_TASKS]] قرار بده. هر عضو آرایه باید title و prompt و job_type داشته باشد؛ فقط تغییراتی را فهرست کن که واقعاً نیازمند تغییر سورس و Edit Sorce هستند. اگر موردی نیست آرایه خالی [] باشد. هیچ متن دیگری داخل بلوک ننویس. این وظایف تا تأیید صریح مالک اجرا نمی‌شوند."
      : "تو AI Support اختصاصی مالک وایرو هستی. پیام مالک را تحلیل کن، وضعیت سامانه را روشن و بی‌طرفانه توضیح بده، مواردی را که به Live Kod یا Edit Sorce مربوط است تشخیص بده. بدون تأیید صریح مالک هیچ job تغییردهنده‌ای را تأیید نکن. هیچ ادعای دسترسی یا اجرای انجام‌نشده نداشته باش.";
    const workerResponse = await fetch("https://vyro-ai-engine.vyro-social.workers.dev", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authorization, apikey: apiKey },
      body: JSON.stringify({
        service: workerService,
        modelId,
        messages: conversationMessages,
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
      return json(req, { error: workerBody?.error || "عامل هوشمند فعلاً پاسخ نداد.", detail: workerBody?.code || null }, workerResponse.status || 502);
    }
    let answer = String(workerBody.answer || "پاسخی دریافت نشد.");
    const createdJobs: unknown[] = [];
    const taskBlock = answer.match(/\[\[VYRO_EDIT_TASKS\]\]([\s\S]*?)\[\[\/VYRO_EDIT_TASKS\]\]/);
    if (agentKey === "live_kod" && isOwner && taskBlock) {
      try {
        const tasks = JSON.parse(taskBlock[1]);
        if (Array.isArray(tasks)) {
          for (const task of tasks.slice(0, 12)) {
            const title = String(task?.title || "").trim().slice(0, 180);
            const prompt = String(task?.prompt || "").trim().slice(0, 30000);
            const jobType = ["bug_fix", "feature_change", "code_review", "support_escalation", "maintenance"].includes(task?.job_type)
              ? task.job_type : "feature_change";
            if (!title || !prompt) continue;
            const jobResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs", {
              method: "POST",
              headers: { apikey: apiKey, Authorization: authorization, "Content-Type": "application/json", Prefer: "return=representation" },
              body: JSON.stringify({
                source_agent: "live_kod", target_agent: "edit_sorc", job_type: jobType,
                title, prompt, status: "awaiting_owner_approval", requested_by: user.id,
              }),
            });
            const jobData = await jobResponse.json().catch(() => null);
            if (jobResponse.ok) createdJobs.push(Array.isArray(jobData) ? jobData[0] : jobData);
          }
        }
      } catch (parseError) {
        console.warn("Live Kod task block could not be parsed", parseError);
      }
      answer = answer.replace(taskBlock[0], "").trim();
    }
    return json(req, { answer, jobs: createdJobs, model: workerBody.model, provider: workerBody.provider, quota: workerBody.quota });
  } catch (error) {
    console.error("VYRO owner agent bridge failed", error);
    return json(req, { error: "ارتباط با عامل هوشمند برقرار نشد." }, 502);
  }
});
