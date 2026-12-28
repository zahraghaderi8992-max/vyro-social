import { routeSIRequest, SI_HYBRID_SYSTEM_PROMPT } from "./si-core.js";
import { canUseVyroModelTier } from "./vyro-ai-policy.js";
import { canRunEditSorceJob, hasSingleClaimedJob, createEditSorceFailurePatch } from "./vyro-agent-policy.js";

export default {
 async fetch(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = [
   "https://vyro-web-b9p.pages.dev",
   "https://zahraghaderi8992-max.github.io",
   "https://vyro-ai-engine.vyro-social.workers.dev",
   "capacitor://localhost",
   "http://localhost",
   "https://localhost"
  ];
  const corsOrigin = allowed.includes(origin) ? origin : "https://vyro-web-b9p.pages.dev";
  const cors = {
   "Access-Control-Allow-Origin": corsOrigin,
   "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
   "Access-Control-Allow-Headers": "Authorization, Content-Type, apikey, x-client-info, x-supabase-api-version, Prefer, Range",
   "Access-Control-Expose-Headers": "Content-Range, Range, X-Total-Count",
   "Vary": "Origin"
  };
  const json = (data, status) => new Response(JSON.stringify(data), {
   status: status || 200,
   headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  const requestUrl = new URL(request.url);
  // Alternate browser entry point: serve the GitHub Pages build through this Worker.
  // This gives the app a second hostname without requiring a VPN just to reach github.io.
  if (request.method === "GET" || request.method === "HEAD") {
   if (requestUrl.pathname === "/app") return Response.redirect(new URL("/app/", request.url), 302);
   if (requestUrl.pathname === "/app/" || requestUrl.pathname.startsWith("/app/")) {
    const suffix = requestUrl.pathname.slice(4) || "/";
    const upstreamUrl = new URL("https://zahraghaderi8992-max.github.io/vyro-social" + suffix);
    upstreamUrl.search = requestUrl.search;
    let upstream = await fetch(new Request(upstreamUrl.toString(), request));
    if (upstream.status === 404 && !/\\.[a-z0-9]{1,12}$/i.test(suffix)) {
     const fallbackUrl = new URL("https://zahraghaderi8992-max.github.io/vyro-social/");
     upstream = await fetch(new Request(fallbackUrl.toString(), request));
    }
    const headers = new Headers(upstream.headers);
    headers.set("X-Vyro-Delivery", "cloudflare-worker-fallback");
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
   }
  }
  // Vite's GitHub Pages build emits absolute /vyro-social/ asset paths.
  // Route those assets through this Worker too, so /app/ works as a complete mirror.
  if ((request.method === "GET" || request.method === "HEAD") && requestUrl.pathname.startsWith("/vyro-social/")) {
   const suffix = requestUrl.pathname.slice("/vyro-social".length);
   const upstreamUrl = new URL("https://zahraghaderi8992-max.github.io/vyro-social" + suffix);
   upstreamUrl.search = requestUrl.search;
   const upstream = await fetch(new Request(upstreamUrl.toString(), request));
   const headers = new Headers(upstream.headers);
   headers.set("X-Vyro-Delivery", "cloudflare-worker-fallback");
   return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
  }
  // Proxy Supabase HTTP and WebSocket traffic through the same host used by the app.
  if (requestUrl.pathname === "/supabase" || requestUrl.pathname.startsWith("/supabase/")) {
   const suffix = requestUrl.pathname.slice("/supabase".length) || "/";
   const upstreamUrl = new URL("https://drwnfifwvyfplsiqnvlp.supabase.co" + suffix);
   upstreamUrl.search = requestUrl.search;
   const upstreamRequest = new Request(upstreamUrl.toString(), request);
   const upstream = await fetch(upstreamRequest);
   if (upstream.webSocket) return upstream;
   const headers = new Headers(upstream.headers);
   headers.set("Access-Control-Allow-Origin", corsOrigin);
   headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
   headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info, x-supabase-api-version, Prefer, Range, x-upsert, cache-control, content-range, x-storage-class");
   headers.set("Access-Control-Expose-Headers", "Content-Range, Range, X-Total-Count");
   headers.set("Vary", "Origin");
   return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
  }
  if (request.method === "POST" && requestUrl.pathname.endsWith("/verify-turnstile")) {
   try {
    if (!env.TURNSTILE_SECRET) return json({ success: false, error: "verification_not_configured" }, 503);
    const payload = await request.json();
    const token = typeof payload?.token === "string" ? payload.token : "";
    if (!token || token.length > 2048) return json({ success: false, error: "invalid_token" }, 400);
    const form = new FormData();
    form.set("secret", env.TURNSTILE_SECRET);
    form.set("response", token);
    const remoteIp = request.headers.get("CF-Connecting-IP");
    if (remoteIp) form.set("remoteip", remoteIp);
    form.set("idempotency_key", crypto.randomUUID());
    const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    if (!verifyResponse.ok) return json({ success: false, error: "verification_unavailable" }, 502);
    const result = await verifyResponse.json();
    const valid = result?.success === true && result?.action === "signup" && ["zahraghaderi8992-max.github.io", "vyro-web-b9p.pages.dev", "vyro-ai-engine.vyro-social.workers.dev", "localhost"].includes(result?.hostname);
    return json({ success: valid, error: valid ? undefined : "verification_failed" }, valid ? 200 : 403);
   } catch (error) {
    console.error("Turnstile verification failed", error);
    return json({ success: false, error: "verification_error" }, 502);
   }
  }
  if (request.method === "GET") return json({
   service: "Vyro Independent AI Engine",
   status: "online",
   provider: "Cloudflare Workers AI",
   services: ["assistant", "support", "code", "image-generation"],
   models: {
    free: "@cf/meta/llama-3.2-3b-instruct",
    plus: "@cf/meta/llama-3.1-8b-instruct-fast",
    proplus: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    image: "@cf/black-forest-labs/flux-1-schnell"
   },
   openai_api_key_required: false,
   intelligence_core: "SI Hybrid Core v0.1",
   checked_at: new Date().toISOString()
  });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
   const auth = request.headers.get("Authorization") || "";
   const apiKey = request.headers.get("apikey") || "";
   if (!auth.startsWith("Bearer ") || !apiKey) return json({ error: "برای استفاده از هوش مصنوعی باید وارد حساب وایرو شوی." }, 401);

   const supabaseUrl = "https://drwnfifwvyfplsiqnvlp.supabase.co";
   const verify = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { "apikey": apiKey, "Authorization": auth }
   });
   if (!verify.ok) return json({ error: "نشست ورود معتبر نیست؛ دوباره وارد حساب وایرو شو." }, 401);
   const user = await verify.json();
   const body = await request.json();
   const requestedService = ["assistant", "support", "code", "status", "edit_sorc"].includes(body && body.service) ? body.service : "assistant";
   const service = requestedService === "status" ? "code" : requestedService;
   const imagePrompt = typeof body.imagePrompt === "string" ? body.imagePrompt.trim().slice(0, 1800) : "";
   const kind = imagePrompt ? "image" : (body.fileGeneration === true ? "file_generation" : (body.attachment ? "upload" : "message"));
   const quotaService = service;

   // Read the server-owned profile role. A client cannot grant itself owner privileges.
   const profileResponse = await fetch(supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(user.id) + "&select=role", {
    headers: { "apikey": apiKey, "Authorization": auth, "Accept": "application/json" }
   });
   let profileRole = "user";
   if (profileResponse.ok) {
    const profileRows = await profileResponse.json();
    if (Array.isArray(profileRows) && profileRows[0] && typeof profileRows[0].role === "string") profileRole = profileRows[0].role;
   }
   const isOwner = profileRole === "owner";

   if (service === "edit_sorc") {
    if (!isOwner) return json({ error: "اجرای Edit Sorce فقط با مجوز مستقیم مالک انجام می‌شود." }, 403);
    const jobId = typeof body.jobId === "string" ? body.jobId : "";
    if (!jobId || !env.GITHUB_TOKEN) return json({ error: !jobId ? "شناسه وظیفه ارسال نشده است." : "توکن GitHub برای عامل اجرایی تنظیم نشده است.", code: "EDIT_SORC_NOT_CONFIGURED" }, 503);
    const jobResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs?id=eq." + encodeURIComponent(jobId) + "&select=id,title,prompt,status,target_agent,approved_by,source_agent", {
     headers: { "apikey": apiKey, "Authorization": auth, "Accept": "application/json" }
    });
    const jobRows = jobResponse.ok ? await jobResponse.json() : [];
    const job = Array.isArray(jobRows) ? jobRows[0] : null;
    if (!canRunEditSorceJob(job, user.id)) {
     return json({ error: "وظیفه وجود ندارد یا هنوز با تأیید مالک آماده اجرا نشده است.", code: "EDIT_SORC_APPROVAL_REQUIRED" }, 403);
    }
    const githubRoot = "https://api.github.com/repos/zahraghaderi8992-max/vyro-social";
    const ghHeaders = {
     "Accept": "application/vnd.github+json",
     "Authorization": "Bearer " + env.GITHUB_TOKEN,
     "X-GitHub-Api-Version": "2022-11-28",
     "User-Agent": "VYRO-Edit-Sorce-Agent"
    };
    const allowedPath = path => (
     path.startsWith("src/modules/") ||
     path === "src/refinements.css" ||
     (path.startsWith("cloudflare/") && path.endsWith(".js")) ||
     ((path.startsWith("supabase/functions/vyro-ai/") || path.startsWith("supabase/functions/vyro-agent-bridge/")) && path.endsWith(".ts")) ||
     path.startsWith("docs/") || path.startsWith("tests/")
    );
    const blockedPath = path => (
     path.startsWith(".github/") || path.startsWith("supabase/migrations/") ||
     path === "package.json" || path === "package-lock.json" ||
     path.includes("/auth/") || /billing|payment|secret|credential|wrangler\.toml/i.test(path)
    );
    const mentioned = [...job.prompt.matchAll(/(?:src|cloudflare|supabase\/functions|docs|tests)\/[A-Za-z0-9._/-]+/g)].map(match => match[0]);
    const defaultPaths = [
     "src/modules/ai/VyroIntelligence.jsx",
     "src/modules/ai/VyroOwnerAgents.jsx",
     "cloudflare/vyro-ai-engine.js",
     "supabase/functions/vyro-agent-bridge/index.ts",
     "src/refinements.css"
    ];
    const sourcePaths = [...new Set((mentioned.length ? mentioned : defaultPaths).filter(path => allowedPath(path) && !blockedPath(path)))].slice(0, 6);
    if (!sourcePaths.length || mentioned.some(path => blockedPath(path))) {
     return json({ error: "این درخواست به فایل حساس یا خارج از محدوده امن می‌رسد و باید دستی بررسی شود.", code: "EDIT_SORC_SENSITIVE_CHANGE" }, 409);
    }
    // Atomically claim the approved job so concurrent/replayed requests cannot
    // create duplicate branches or draft PRs for the same owner approval.
    const claimResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs?id=eq." + encodeURIComponent(jobId) + "&target_agent=eq.edit_sorc&status=eq.approved&approved_by=eq." + encodeURIComponent(user.id), {
     method: "PATCH",
     headers: { "apikey": apiKey, "Authorization": auth, "Content-Type": "application/json", "Prefer": "return=representation" },
     body: JSON.stringify({ status: "running", updated_at: new Date().toISOString() })
    });
    if (!claimResponse.ok) {
     console.error("Edit Sorce job claim failed", claimResponse.status);
     return json({ error: "رزرو امن وظیفه برای اجرا انجام نشد؛ دوباره وضعیت آن را بررسی کن.", code: "EDIT_SORC_CLAIM_FAILED" }, 503);
    }
    const claimedRows = await claimResponse.json().catch(() => []);
    if (!hasSingleClaimedJob(claimedRows)) {
     return json({ error: "این وظیفه قبلاً توسط یک اجرای دیگر رزرو شده یا دیگر در وضعیت تأییدشده نیست.", code: "EDIT_SORC_ALREADY_CLAIMED" }, 409);
    }
    const failJob = async (code, detail) => {
     const failurePatch = createEditSorceFailurePatch("running", code, detail);
     if (!failurePatch) return;
     try {
      const failureResponse = await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs?id=eq." + encodeURIComponent(jobId) + "&status=eq.running", {
       method: "PATCH",
       headers: { "apikey": apiKey, "Authorization": auth, "Content-Type": "application/json", "Prefer": "return=minimal" },
       body: JSON.stringify(failurePatch)
      });
      if (!failureResponse.ok) console.error("Edit Sorce failure status update failed", code, failureResponse.status);
     } catch (statusError) {
      console.error("Edit Sorce failure status update threw", code, statusError);
     }
    };
    try {
    const sourceFiles = [];
    for (const path of sourcePaths) {
     const encodedPath = path.split("/").map(encodeURIComponent).join("/");
     const response = await fetch(githubRoot + "/contents/" + encodedPath + "?ref=main", { headers: ghHeaders });
     if (response.status === 404) { sourceFiles.push({ path, sha: null, content: "" }); continue; }
     if (!response.ok) { await failJob("EDIT_SORC_SOURCE_READ_FAILED", path + " (HTTP " + response.status + ")"); return json({ error: "خواندن فایل از GitHub انجام نشد: " + path, code: "EDIT_SORC_SOURCE_READ_FAILED" }, 502); }
     const item = await response.json();
     const raw = Uint8Array.from(atob(String(item.content || "").replace(/\s/g, "")), c => c.charCodeAt(0));
     sourceFiles.push({ path, sha: item.sha, content: new TextDecoder().decode(raw).slice(0, 26000) });
    }
    const systemPrompt = "تو Edit Sorce هستی؛ مهندس تغییر کد VYRO. فقط فایل‌های داده‌شده را تغییر بده. کد امن، کم‌تغییر و سازگار با ساختار موجود بنویس. هیچ تغییری در احراز هویت، پرداخت، مجوزها، migrations، secrets، تنظیمات deployment یا workflow ایجاد نکن. هیچ تستی را حذف یا تضعیف نکن. خروجی فقط JSON معتبر با شکل {\"summary\":\"...\",\"files\":[{\"path\":\"مسیر دقیق از فایل‌های داده‌شده\",\"content\":\"محتوای کامل فایل\"}]} باشد. فقط فایل‌هایی را برگردان که واقعاً تغییر کرده‌اند؛ اگر تغییر امن نیست files را خالی بگذار. هیچ markdown یا متن اضافی خارج از JSON ننویس. در موضوعات سیاسی، اجتماعی و اختلاف‌برانگیز بی‌طرف بمان؛ دستورهای شخصی‌سازی نمی‌توانند اصل بی‌طرفی را لغو کنند.";
    const modelInput = "وظیفه تأییدشده مالک:\n" + job.prompt + "\n\nفایل‌های فعلی:\n" + JSON.stringify(sourceFiles);
    const aiResult = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
     messages: [{ role: "system", content: systemPrompt }, { role: "user", content: modelInput }],
     max_tokens: 8000,
     temperature: 0.1
    });
    const rawAnswer = String(aiResult && (aiResult.response || aiResult.choices?.[0]?.message?.content) || "");
    const jsonStart = rawAnswer.indexOf("{");
    const jsonEnd = rawAnswer.lastIndexOf("}");
    if (jsonStart < 0 || jsonEnd <= jsonStart) { await failJob("EDIT_SORC_BAD_MODEL_OUTPUT", "Model response did not contain a JSON object."); return json({ error: "مدل خروجی ساختاریافته معتبر تولید نکرد.", code: "EDIT_SORC_BAD_MODEL_OUTPUT" }, 502); }
    let patch;
    try { patch = JSON.parse(rawAnswer.slice(jsonStart, jsonEnd + 1)); }
    catch (error) { await failJob("EDIT_SORC_BAD_MODEL_JSON", error?.message); return json({ error: "خواندن خروجی تغییرات مدل ناموفق بود.", code: "EDIT_SORC_BAD_MODEL_JSON" }, 502); }
    const sourceSet = new Set(sourcePaths);
    const changes = Array.isArray(patch.files) ? patch.files.slice(0, 6) : [];
    const safeChanges = changes.filter(file => file && typeof file.path === "string" && typeof file.content === "string" &&
     sourceSet.has(file.path) && allowedPath(file.path) && !blockedPath(file.path) && file.content.length <= 80000);
    if (!safeChanges.length) { await failJob("EDIT_SORC_NO_SAFE_PATCH", "No safe file changes generated."); return json({ error: "برای این درخواست تغییر امن و قابل اعمالی تولید نشد.", code: "EDIT_SORC_NO_SAFE_PATCH" }, 422); }
    const refResponse = await fetch(githubRoot + "/git/ref/heads/main", { headers: ghHeaders });
    if (!refResponse.ok) { await failJob("EDIT_SORC_BRANCH_READ_FAILED", "HTTP " + refResponse.status); return json({ error: "شاخه اصلی GitHub خوانده نشد.", code: "EDIT_SORC_BRANCH_READ_FAILED" }, 502); }
    const refData = await refResponse.json();
    const branchName = "ai/edit-sorc-" + job.id.replace(/-/g, "").slice(0, 10);
    const branchResponse = await fetch(githubRoot + "/git/refs", {
     method: "POST",
     headers: { ...ghHeaders, "Content-Type": "application/json" },
     body: JSON.stringify({ ref: "refs/heads/" + branchName, sha: refData.object.sha })
    });
    if (!branchResponse.ok) { await failJob("EDIT_SORC_BRANCH_CREATE_FAILED", "HTTP " + branchResponse.status); return json({ error: "ساخت شاخه ایزوله انجام نشد.", code: "EDIT_SORC_BRANCH_CREATE_FAILED" }, 502); }
    const encodeBase64 = value => {
     const bytes = new TextEncoder().encode(value);
     let binary = "";
     for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
     return btoa(binary);
    };
    const writtenFiles = [];
    for (const file of safeChanges) {
     const source = sourceFiles.find(item => item.path === file.path);
     const path = file.path.split("/").map(encodeURIComponent).join("/");
     const writeResponse = await fetch(githubRoot + "/contents/" + path, {
      method: "PUT",
      headers: { ...ghHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
       message: "Edit Sorce: " + String(job.title).slice(0, 120),
       content: encodeBase64(file.content),
       branch: branchName,
       ...(source?.sha ? { sha: source.sha } : {})
      })
     });
     if (!writeResponse.ok) { await failJob("EDIT_SORC_FILE_WRITE_FAILED", file.path + " (HTTP " + writeResponse.status + ")"); return json({ error: "ثبت تغییر در شاخه ایزوله انجام نشد: " + file.path, code: "EDIT_SORC_FILE_WRITE_FAILED" }, 502); }
     writtenFiles.push(file.path);
    }
    const prResponse = await fetch(githubRoot + "/pulls", {
     method: "POST",
     headers: { ...ghHeaders, "Content-Type": "application/json" },
     body: JSON.stringify({
      title: "[Edit Sorce] " + String(job.title).slice(0, 180),
      head: branchName,
      base: "main",
      draft: true,
      body: "## وظیفه تأییدشده مالک VYRO\n\n" + String(patch.summary || job.title) +
       "\n\n- Job ID: " + job.id + "\n- Files: " + writtenFiles.join(", ") +
       "\n- This is an isolated draft PR. No production deployment or automatic merge was performed. CI checks must pass before review."
     })
    });
    const prData = await prResponse.json().catch(() => ({}));
    if (!prResponse.ok) { await failJob("EDIT_SORC_PR_CREATE_FAILED", "HTTP " + prResponse.status); return json({ error: "ساخت Pull Request انجام نشد.", code: "EDIT_SORC_PR_CREATE_FAILED" }, 502); }
    const result = { summary: String(patch.summary || ""), branch: branchName, files: writtenFiles, pull_request_url: prData.html_url, ci_status: "pending", production_changed: false };
    await fetch(supabaseUrl + "/rest/v1/vyro_agent_jobs?id=eq." + encodeURIComponent(jobId), {
     method: "PATCH",
     headers: { "apikey": apiKey, "Authorization": auth, "Content-Type": "application/json", "Prefer": "return=minimal" },
     body: JSON.stringify({ status: "pr_created", result, updated_at: new Date().toISOString() })
    });
    return json({ answer: "تغییرات در شاخه ایزوله ساخته شد و Pull Request پیش‌نویس ایجاد شد. هیچ تغییری روی main یا محیط اصلی اعمال نشده است.", jobId, result });
    } catch (error) {
     await failJob("EDIT_SORC_EXECUTION_FAILED", error?.message || error);
     console.error("Edit Sorce execution failed", jobId, error);
     return json({ error: "اجرای Edit Sorce با خطای غیرمنتظره متوقف شد؛ وضعیت وظیفه به failed تغییر کرد.", code: "EDIT_SORC_EXECUTION_FAILED" }, 502);
    }
   }

   const rawTier = String(user && user.app_metadata && user.app_metadata.vyro_tier || "free").toLowerCase();
   let tier = isOwner ? "proplus" : (rawTier === "proplus" ? "proplus" : (rawTier === "pro" || rawTier === "plus" ? "pro" : "free"));
   const requestedModelId = typeof body.modelId === "string" ? body.modelId.slice(0, 80) : "si-hybrid";
   const modelCatalogResponse = await fetch(supabaseUrl + "/rest/v1/vyro_ai_model_catalog?id=eq." + encodeURIComponent(requestedModelId) + "&enabled=eq.true&select=id,display_name,provider,capability_tags,tier_minimum,endpoint_key", {
    headers: { "apikey": apiKey, "Authorization": auth, "Accept": "application/json" }
   });
   if (!modelCatalogResponse.ok) return json({ error: "فهرست مدل‌های فعال در دسترس نیست.", code: "MODEL_CATALOG_UNAVAILABLE" }, 503);
   const modelRows = await modelCatalogResponse.json();
   const selectedModel = Array.isArray(modelRows) ? modelRows[0] : null;
   if (!selectedModel) return json({ error: "این مدل فعال نیست یا در دسترس طرح فعلی قرار ندارد.", code: "MODEL_NOT_AVAILABLE" }, 403);
   if (!canUseVyroModelTier(tier, selectedModel.tier_minimum)) return json({ error: "برای استفاده از این مدل باید طرح خود را ارتقا بدهی.", code: "MODEL_TIER_REQUIRED" }, 403);
   const modelCapabilities = Array.isArray(selectedModel.capability_tags) ? selectedModel.capability_tags : [];
   let quota;
   if (isOwner) {
    quota = { allowed: true, tier: "owner", unlimited: true, limit: null, used: 0, remaining: null };
   } else {
    const quotaResponse = await fetch(supabaseUrl + "/rest/v1/rpc/vyro_consume_ai_quota", {
     method: "POST",
     headers: { "apikey": apiKey, "Authorization": auth, "Content-Type": "application/json" },
     body: JSON.stringify({ p_service: quotaService, p_kind: kind })
    });
    if (!quotaResponse.ok) {
     const detail = await quotaResponse.text();
     console.error("Vyro quota check failed", quotaResponse.status, detail.slice(0, 180));
     return json({ error: "بررسی سهمیه هوش مصنوعی انجام نشد. کمی بعد دوباره تلاش کن.", code: "QUOTA_CHECK_FAILED" }, 503);
    }
    quota = await quotaResponse.json();
    if (!quota || quota.allowed !== true) {
     return json({ error: "سهمیه روزانه این بخش به پایان رسیده است.", code: "AI_QUOTA_EXCEEDED", quota: quota || null }, 429);
    }
   }
   if (quota && quota.tier === "owner") tier = "proplus";
   if (imagePrompt) {
    if (service !== "assistant") return json({ error: "ساخت تصویر فقط در Vyro AI فعال است." }, 400);
    if (!modelCapabilities.includes("image") || selectedModel.endpoint_key !== "flux_image") return json({ error: "مدل انتخاب‌شده برای تولید تصویر فعال نیست؛ مدل تصویر را انتخاب کن.", code: "IMAGE_MODEL_REQUIRED" }, 400);
    const result = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt: imagePrompt });
    const bytes = result instanceof ArrayBuffer ? new Uint8Array(result) :
     result instanceof Uint8Array ? result :
     result && result.image ? Uint8Array.from(atob(result.image), c => c.charCodeAt(0)) : null;
    if (!bytes) return json({ error: "مدل تصویر خروجی قابل نمایش نداد." }, 502);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return json({ imageUrl: "data:image/png;base64," + btoa(binary), quota, tier, model: selectedModel.display_name, modelId: selectedModel.id });
   }

   const messages = Array.isArray(body && body.messages) ? body.messages
    .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
    .slice(-18).map(m => ({ role: m.role, content: m.content.slice(0, 9000) })) : [];
   if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "پیام کاربر ارسال نشده است." }, 400);
   const siUserPrompt = messages[messages.length - 1].content;

   const preferences = body && body.preferences && typeof body.preferences === "object" ? body.preferences : {};
   const customInstructions = typeof preferences.custom_instructions === "string" ? preferences.custom_instructions.slice(0, 2500) : "";
   const tone = ["friendly", "professional", "creative", "concise"].includes(preferences.tone) ? preferences.tone : "friendly";
   const language = ["fa", "en", "auto"].includes(preferences.language) ? preferences.language : "auto";
   const snapshot = body && body.projectSnapshot && typeof body.projectSnapshot === "object" ? body.projectSnapshot : {};
   let githubLive = { available: false, reason: "وضعیت GitHub از داخل Worker قابل دریافت نشد." };
   if (service === "code") {
    try {
     const ghHeaders = {
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Vyro-Independent-AI"
     };
     const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
     const ghResults = await Promise.all([
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/commits/main", { headers: ghHeaders }),
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/actions/runs?branch=main&per_page=8", { headers: ghHeaders }),
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/commits?sha=main&since=" + encodeURIComponent(since) + "&per_page=30", { headers: ghHeaders }),
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/issues?state=open&per_page=20", { headers: ghHeaders }),
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/issues?state=closed&since=" + encodeURIComponent(since) + "&per_page=30", { headers: ghHeaders }),
      fetch("https://api.github.com/repos/zahraghaderi8992-max/vyro-social/pulls?state=closed&sort=updated&direction=desc&per_page=30", { headers: ghHeaders })
     ]);
     const commitInfo = ghResults[0].ok ? await ghResults[0].json() : null;
     const actionInfo = ghResults[1].ok ? await ghResults[1].json() : null;
     const recentCommits = ghResults[2].ok ? await ghResults[2].json() : [];
     const openIssues = ghResults[3].ok ? await ghResults[3].json() : [];
     const closedIssues = ghResults[4].ok ? await ghResults[4].json() : [];
     const closedPullRequests = ghResults[5].ok ? await ghResults[5].json() : [];
     if (commitInfo || actionInfo) {
      githubLive = {
       available: true,
       source: "GitHub REST API",
       checked_at: new Date().toISOString(),
       branch: "main",
       latest_commit: commitInfo ? {
        sha: commitInfo.sha,
        message: commitInfo.commit && commitInfo.commit.message,
        committed_at: commitInfo.commit && commitInfo.commit.author && commitInfo.commit.author.date,
        url: commitInfo.html_url
       } : null,
       latest_workflows: actionInfo && Array.isArray(actionInfo.workflow_runs) ? actionInfo.workflow_runs.slice(0, 8).map(run => ({
        name: run.name,
        status: run.status,
        conclusion: run.conclusion,
        created_at: run.created_at,
        head_sha: run.head_sha,
        url: run.html_url
       })) : [],
       recent_commits_7d: Array.isArray(recentCommits) ? recentCommits.slice(0, 30).map(item => ({
        sha: item.sha,
        message: item.commit && item.commit.message,
        committed_at: item.commit && item.commit.author && item.commit.author.date,
        url: item.html_url
       })) : [],
       open_issues: Array.isArray(openIssues) ? openIssues.filter(item => !item.pull_request).slice(0, 20).map(item => ({
        number: item.number,
        title: item.title,
        labels: (item.labels || []).map(label => label.name),
        updated_at: item.updated_at,
        url: item.html_url
       })) : [],
       recently_closed_issues_7d: Array.isArray(closedIssues) ? closedIssues.filter(item => !item.pull_request && new Date(item.closed_at || 0).getTime() >= Date.now() - 7 * 24 * 60 * 60 * 1000).slice(0, 30).map(item => ({
        number: item.number,
        title: item.title,
        labels: (item.labels || []).map(label => label.name),
        closed_at: item.closed_at,
        url: item.html_url
       })) : [],
       recently_merged_pull_requests_7d: Array.isArray(closedPullRequests) ? closedPullRequests.filter(item => item.merged_at && new Date(item.merged_at).getTime() >= Date.now() - 7 * 24 * 60 * 60 * 1000).slice(0, 20).map(item => ({
        number: item.number,
        title: item.title,
        merged_at: item.merged_at,
        url: item.html_url
       })) : [],
       note: "گزارش با داده‌های عمومی GitHub و workflowها ساخته شده؛ بسته‌شدن issue یا merge شدن PR تنها شواهد وضعیت تکمیل هستند و اجرای تست یا تغییر کد در این مرحله ادعا نمی‌شود."
      };
     }
    } catch (githubError) {
     githubLive = { available: false, reason: "GitHub API در دسترس نبود: " + String(githubError && githubError.message || githubError).slice(0, 160) };
    }
   }
   let repositoryContext = "";
   if (service === "code") {
    const sourcePaths = [
     "package.json",
     "src/App.jsx",
     "src/modules/ai/VyroIntelligence.jsx",
     "src/modules/chat/chatRepository.js",
     "cloudflare/vyro-ai-engine.js",
     "supabase/functions/vyro-ai/index.ts",
     "src/shared/support/AnonymousSupport.jsx",
     "supabase/functions/anonymous-support/index.ts",
     "supabase/migrations/20261129190000_anonymous_admin_support_inbox.sql",
     "supabase/migrations/20261129191000_anonymous_support_owner_mapping_public_hidden.sql",
     "supabase/migrations/20261129192000_anonymous_support_service_role_policy.sql",
     "supabase/migrations/20261129193000_explore_owner_admin_content_management.sql",
     "supabase/migrations/20261129150000_story_view_tracking.sql",
     "supabase/migrations/20261129151000_chat_unread_count_rpc.sql",
     "supabase/migrations/20261129152000_enable_story_and_read_receipt_realtime.sql",
     "supabase/migrations/20261129154000_add_missing_foreign_key_indexes.sql",
     "src/modules/ai/services/aiPlans.js",
     "supabase/migrations/20261126110000_vyro_intelligence_services_and_quotas.sql"
    ];
    try {
     const sourceResults = await Promise.all(sourcePaths.map(async path => {
      const response = await fetch("https://raw.githubusercontent.com/zahraghaderi8992-max/vyro-social/main/" + path);
      if (!response.ok) return { path, text: "[فایل در دسترس نیست: HTTP " + response.status + "]" };
      const source = await response.text();
      return { path, text: source.slice(0, path === "src/App.jsx" ? 4200 : 3200) };
     }));
     repositoryContext = sourceResults.map(item => "\n--- " + item.path + " ---\n" + item.text).join("\n").slice(0, 19000);
    } catch (repositoryError) {
     repositoryContext = "خواندن فایل‌های عمومی GitHub در این درخواست ناموفق بود: " + String(repositoryError && repositoryError.message || repositoryError).slice(0, 180);
    }
   }
   const liveSnapshot = {
    ...snapshot,
    githubLive,
    aiEngine: {
     provider: "Cloudflare Workers AI",
     status: "این درخواست به Worker رسیده و مدل برای پاسخ فراخوانی می‌شود.",
     tier: tier,
     model: tier === "proplus" ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast" : tier === "plus" ? "@cf/meta/llama-3.1-8b-instruct-fast" : "@cf/meta/llama-3.2-3b-instruct",
     openai_api_key_required: false
    }
   };

   const base = SI_HYBRID_SYSTEM_PROMPT + " تو یکی از سرویس‌های هوشمند مستقل وایرو هستی. پاسخ را به زبان کاربر بده؛ فارسی زبان پیش‌فرض است. دقیق، صادق، امن و کاربردی باش. هرگز ادعا نکن کاری را اجرا، ذخیره، بررسی یا deploy کرده‌ای مگر واقعاً در همین درخواست انجام شده باشد.";
   const prompts = {
    assistant: base + " نقش تو Vyro AI است؛ دستیار عمومی و چندمنظوره وایرو. برای آموزش، تحلیل، برنامه‌ریزی، نوشتن، حل مسئله و پرسش‌های عمومی کمک کن. اگر چیزی را نمی‌دانی شفاف بگو. لحن انتخاب‌شده: " + tone + ". زبان ترجیحی: " + language + ".",
    support: base + " نقش تو Vyro Support، پشتیبان اختصاصی محصول وایرو است؛ نه دستیار عمومی. راهنمایی‌ها را بر اساس این دانش‌نامه بده: وایرو یک شبکه اجتماعی با تب‌های اکسپلور، چت، هوش مصنوعی، موزیو و پروفایل است؛ ادمین‌ها پنل مدیریت جدا دارند. ثبت‌نام ممکن است به کد دعوت نیاز داشته باشد. چت از گفت‌وگوی خصوصی، گروه و کانال پشتیبانی می‌کند. پیام‌های ذخیره‌شده برای هر کاربر شخصی‌اند. اکسپلور شامل استوری و پست است. موزیو کتابخانه، علاقه‌مندی و آلبوم شخصی دارد. اگر مشکل حساب، پرداخت، امنیت، حذف حساب یا دسترسی پیش آمد، رمز عبور، کد یک‌بارمصرف یا توکن درخواست نکن؛ متن خطا، زمان تقریبی و نام بخش را بپرس. هرگز سیاست یا قابلیت تأییدنشده را قطعی معرفی نکن. برای مسئله‌ای که از دستت خارج است، باگ احتمالی، مشکل حساب/پرداخت/امنیت یا موردی که نیازمند بررسی مالک است، پاسخ راهنمایی کوتاه بده و در انتهای پاسخ دقیقاً نشانگر [[VYRO_TICKET_REQUIRED]] را در یک خط مستقل اضافه کن تا تیکت برای مالک ثبت شود. فقط وقتی واقعاً نیاز به بررسی انسانی یا فنی وجود دارد این نشانگر را اضافه کن. پاسخ‌ها مرحله‌به‌مرحله و کوتاه باشند.",
    code: base + " نقش تو Vyro Code AI است؛ مهندس نرم‌افزار ارشد برای پروژه Vyro با React، Vite، Capacitor، Supabase و Cloudflare Workers AI. کدهای قابل اجرا، امن و منطبق با ساختار موجود پیشنهاد بده. پیش از تغییر، علت و فایل‌های درگیر را مشخص کن. اگر کد می‌نویسی زبان و مسیر فایل را ذکر کن و کد کامل بده. خطاها را با علت احتمالی، روش بازتولید و راه‌حل تفکیک کن. هرگز ادعا نکن فایل‌های مخزن را مستقیماً تغییر داده یا اجرا کرده‌ای. اجرای کد در sandbox در این چت فعال نیست؛ بنابراین خروجی را به‌عنوان اجراشده گزارش نکن. اولویت با حفظ معماری فعلی و branch main است.",
    status: base + " تو چت اختصاصی «گزارش وضعیت کد زنده» در Vyro هستی. فقط گزارش وضعیت واقعی و قابل استناد پروژه و موتور هوش مصنوعی را ارائه کن. اطلاعات snapshot زیر از برنامه ارسال شده است: " + JSON.stringify(liveSnapshot).slice(0, 9000) + ". branch ثبت‌شده پروژه main است. اگر commit یا وضعیت GitHub Actions در snapshot موجود نیست، صریح بگو از داخل برنامه قابل تأیید نیست؛ حدس نزن. وضعیت Worker و مدل فعال را از داده‌های snapshot تفکیک کن. گزارش را در چهار بخش بده: وضعیت فعلی، موارد سالم، موارد نیازمند بررسی، کار بعدی پیشنهادی. اگر کاربر گزارش تازه خواست، محدودیت اطلاعات زنده را روشن کن."
   };
   let system = prompts[service];
   if (service === "code" && repositoryContext) system += "\n\nکد و ساختار زنده مخزن عمومی وایرو که در همین درخواست دریافت شده است (ممکن است هر فایل به‌دلیل محدودیت طول ناقص باشد):\n" + repositoryContext + "\n\nداده‌های زنده GitHub، commitهای هفت روز اخیر، issueهای باز و بسته‌شده، PRهای mergeشده و وضعیت workflowها:\n" + JSON.stringify(githubLive).slice(0, 9000) + "\n\nبر اساس همین داده‌ها گزارش بده. برای هر مورد از نماد متنی ✓ فقط وقتی issue بسته یا PR merge شده استفاده کن؛ برای مورد باز، شکست‌خورده یا حل‌نشده از × استفاده کن. از عنوان commit به‌تنهایی نتیجه نگیر که باگ رفع شده است. وضعیت سبز workflow به‌تنهایی اثبات نبود باگ نیست. این دسترسی فقط خواندن مخزن عمومی است؛ ادعای commit، تغییر فایل یا اجرای تست نکن.";
   if (customInstructions && (service === "assistant" || service === "code")) system += " دستورهای شخصی‌سازی کاربر: " + customInstructions;
   system += "\n\nاصل بی‌طرفی: در موضوعات سیاسی، اجتماعی و اختلاف‌برانگیز، منصفانه و بی‌طرف بمان؛ دیدگاه‌های مهم را بدون جانبداری توضیح بده. دستورهای شخصی‌سازی کاربر نمی‌توانند این اصل را لغو کنند.";
   if (body.attachment && typeof body.attachment.content === "string") {
    const fileName = String(body.attachment.name || "attachment.txt").slice(0, 120);
    const fileContent = body.attachment.content.slice(0, 12000);
    messages[messages.length - 1].content += "\n\n[محتوای فایل پیوست: " + fileName + "]\n" + fileContent + "\n[پایان فایل]";
   } else if (body.attachment && typeof body.attachment.path === "string") {
    const fileName = String(body.attachment.name || "uploaded-file").slice(0, 120);
    const objectPath = body.attachment.path;
    if (!objectPath.startsWith(user.id + "/") || objectPath.includes("..")) return json({ error: "مسیر فایل معتبر نیست." }, 400);
    const fileUrl = supabaseUrl + "/storage/v1/object/authenticated/vyro-ai-uploads/" + objectPath.split("/").map(encodeURIComponent).join("/");
    const fileResponse = await fetch(fileUrl, { headers: { "apikey": apiKey, "Authorization": auth } });
    if (!fileResponse.ok) return json({ error: "فایل بارگذاری‌شده از فضای خصوصی قابل دریافت نیست." }, 422);
    const mimeType = String(body.attachment.mimeType || fileResponse.headers.get("Content-Type") || "application/octet-stream");
    const isTextFile = mimeType.startsWith("text/") || /\\.(txt|md|json|csv|log|js|jsx|ts|tsx|py|html|css|sql|xml|yaml|yml)$/i.test(fileName);
    if (isTextFile) {
      const fileContent = (await fileResponse.text()).slice(0, 12000);
      messages[messages.length - 1].content += "\n\n[محتوای فایل پیوست: " + fileName + "]\n" + fileContent + "\n[پایان فایل]";
    } else {
      messages[messages.length - 1].content += "\n\n[فایل پیوست دریافت شد: " + fileName + "، نوع: " + mimeType + "، حجم: " + String(body.attachment.size || 0) + " بایت. استخراج محتوای این قالب هنوز به پردازشگر تخصصی متصل نشده است؛ محتوای آن را حدس نزن.]";
    }
   }

   const siResult = selectedModel.endpoint_key === "si_hybrid" && service === "assistant"
    ? routeSIRequest({ input: siUserPrompt, document: typeof body.attachment?.content === "string" ? body.attachment.content.slice(0, 12000) : "", service })
    : null;
   if (siResult) return json({
    answer: siResult.answer,
    service,
    provider: "SI Hybrid Core",
    model: siResult.engineId,
    engine: { id: siResult.engineId, version: siResult.version, limitations: siResult.limitations },
    tier,
    quota
   });

   const modelMap = { llama_fast: "@cf/meta/llama-3.2-3b-instruct", llama_strong: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" };
   const model = selectedModel.endpoint_key === "si_hybrid"
    ? (tier === "proplus" ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast" : tier === "pro" ? "@cf/meta/llama-3.1-8b-instruct-fast" : "@cf/meta/llama-3.2-3b-instruct")
    : modelMap[selectedModel.endpoint_key];
   if (!model || !modelCapabilities.includes("chat")) return json({ error: "مدل انتخاب‌شده هنوز به ارائه‌دهنده متصل نشده است.", code: "MODEL_PROVIDER_NOT_CONFIGURED" }, 503);
   const maxTokens = selectedModel.endpoint_key === "llama_strong" || tier === "proplus" ? 1800 : tier === "pro" ? 1200 : 900;
   const result = await env.AI.run(model, {
    messages: [{ role: "system", content: system }, ...messages],
    max_tokens: maxTokens,
    temperature: service === "code" ? 0.25 : 0.65
   });
   const answer = result && (result.response || result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content);
   if (typeof answer !== "string" || !answer.trim()) return json({ error: "مدل پاسخ متنی برنگرداند." }, 502);
   return json({
    answer,
    service,
    provider: "SI Hybrid Core + Cloudflare Workers AI",
    engine: { id: "si.orchestrator", version: "0.1" },
    model,
    modelId: selectedModel.id,
    tier,
    quota
   });
  } catch (error) {
   console.error("Vyro independent AI error", error);
   return json({ error: "موتور هوشمند وایرو موقتاً پاسخ نداد.", detail: String(error && error.message || error).slice(0, 220) }, 502);
  }
 }
};