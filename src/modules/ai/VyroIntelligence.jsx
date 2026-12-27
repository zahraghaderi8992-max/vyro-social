import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ShieldCheck, Code2, Send, Plus, Settings, History, X, Trash2, Archive, Paperclip, ImagePlus, Copy, Check, LoaderCircle, MessageSquare, Sparkles, ChevronDown, FileText } from 'lucide-react';
import { supabase, supabaseReady } from '../../lib/supabase';
import { normalizeVyroTier, getVyroTierLabel, getVyroTierLimits } from './services/aiPlans';

const SERVICE_LIST = [
  { id: 'assistant', title: 'Vyro AI', subtitle: 'دستیار هوشمند عمومی وایرو', icon: Bot, intro: 'سلام! من دستیار وایرو هستم. چطور میتونم کمکتون کنم؟' },
  { id: 'support', title: 'Vyro Support', subtitle: 'پشتیبانی هوشمند و راهنمای امکانات وایرو', icon: ShieldCheck, intro: 'سلام! من پشتیبان هوشمند وایرو هستم. مشکلت در کدام بخشه؟' },
];

const PROJECT_SNAPSHOT = {
  product: 'Vyro',
  repository: 'zahraghaderi8992-max/vyro-social',
  branch: 'main',
  frontend: 'React + Vite',
  platforms: ['Web', 'Android via Capacitor', 'Windows via Electron', 'iOS via Capacitor'],
  backend: 'Supabase',
  aiProvider: 'Cloudflare Workers AI',
  aiServices: ['Vyro AI', 'Vyro Support'],
  ownerAgents: ['AI Support', 'Live Kod', 'Edit Sorce'],
  codeWriteAccess: 'owner-approved isolated agent only',
  executionSandbox: 'not connected; generated code is not executed by the app',
  deploymentDetails: 'GitHub Actions and hosting status are not exposed to the in-app runtime and must not be guessed'
};

function displayDate(value) {
  try { return new Date(value).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
}

function normalizeMessage(row) {
  return { id: row.id, role: row.role, text: row.content, created_at: row.created_at, attachments: row.attachments || [] };
}

export default function VyroIntelligence({ session, onNotice, initialService = 'assistant', lockedService = false, embedded = false, initialPrompt = '', onInitialPromptConsumed }) {
  const userId = session?.user?.id;
  const verifiedTier = String(session?.user?.app_metadata?.vyro_tier || 'free').toLowerCase();
  const tier = normalizeVyroTier(verifiedTier);
  const [service, setService] = useState(initialService === 'support' ? 'support' : 'assistant');
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [notice, setLocalNotice] = useState('');
  const [quota, setQuota] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [model, setModel] = useState('');
  const [modelCatalog, setModelCatalog] = useState([]);
  const [attachment, setAttachment] = useState(null);
  const [imageMode, setImageMode] = useState(false);
  const [fileMode, setFileMode] = useState(false);
  const [preferences, setPreferences] = useState({ custom_instructions: '', tone: 'friendly', language: 'auto', memory_enabled: true, selected_model_id: 'si-hybrid', selected_media_model_id: 'cf-flux-image' });
  const [copiedId, setCopiedId] = useState(null);
  const fileRef = useRef(null);
  const bottomRef = useRef(null);
  const consumedInitialPromptRef = useRef('');

  const activeService = useMemo(() => SERVICE_LIST.find(item => item.id === service) || SERVICE_LIST[0], [service]);
  const serviceConversations = useMemo(() => conversations.filter(item => item.service === service && !item.archived), [conversations, service]);
  const filteredHistory = useMemo(() => conversations.filter(item => item.service === service && (item.title || '').toLowerCase().includes(historySearch.toLowerCase())), [conversations, service, historySearch]);
  const availableModels = useMemo(() => {
    const rank = { free: 0, pro: 1, proplus: 2, owner: 3 };
    const currentRank = rank[isOwner ? 'owner' : tier] ?? 0;
    return modelCatalog.filter(item => Array.isArray(item.capability_tags) && item.capability_tags.includes('chat') && (rank[item.tier_minimum] ?? 99) <= currentRank);
  }, [modelCatalog, tier, isOwner]);
  const availableMediaModels = useMemo(() => {
    const rank = { free: 0, pro: 1, proplus: 2, owner: 3 };
    const currentRank = rank[isOwner ? 'owner' : tier] ?? 0;
    return modelCatalog.filter(item => Array.isArray(item.capability_tags) && (item.capability_tags.includes('image') || item.capability_tags.includes('video')) && (rank[item.tier_minimum] ?? 99) <= currentRank);
  }, [modelCatalog, tier, isOwner]);

  const notify = useCallback((message) => {
    setLocalNotice(message);
    onNotice?.(message);
    window.setTimeout(() => setLocalNotice(''), 4200);
  }, [onNotice]);

  useEffect(() => { if (initialService) setService(initialService === 'support' ? 'support' : 'assistant'); }, [initialService]);

  useEffect(() => {
    if (!initialPrompt || consumedInitialPromptRef.current === initialPrompt) return;
    consumedInitialPromptRef.current = initialPrompt;
    setService('assistant');
    setActiveId(null);
    setMessages([{ role: 'assistant', text: SERVICE_LIST[0].intro }]);
    setDraft(initialPrompt);
    onInitialPromptConsumed?.();
  }, [initialPrompt]);

  useEffect(() => {
    if (!userId || !supabaseReady) { setIsOwner(false); return; }
    let active = true;
    supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
      .then(({ data }) => { if (active) setIsOwner(data?.role === 'owner'); })
      .catch(() => { if (active) setIsOwner(false); });
    return () => { active = false; };
  }, [userId]);


  useEffect(() => {
    if (!userId || !supabaseReady) {
      setConversations([]);
      setMessages([]);
      setActiveId(null);
      return;
    }
    let live = true;
    const load = async () => {
      setPageLoading(true);
      const [chatResult, prefResult, modelResult] = await Promise.all([
        supabase.from('vyro_ai_conversations').select('id,user_id,service,title,archived,created_at,updated_at').eq('user_id', userId).order('updated_at', { ascending: false }).limit(120),
        supabase.from('vyro_ai_preferences').select('custom_instructions,tone,language,memory_enabled,selected_model_id,selected_media_model_id').eq('user_id', userId).maybeSingle(),
        supabase.from('vyro_ai_model_catalog').select('id,display_name,provider,capability_tags,tier_minimum,enabled,is_default').order('is_default', { ascending: false })
      ]);
      if (!live) return;
      if (chatResult.error) notify('تاریخچه هوش مصنوعی بارگذاری نشد: ' + chatResult.error.message);
      setConversations(chatResult.data || []);
      if (prefResult.data) setPreferences({ custom_instructions: '', tone: 'friendly', language: 'auto', memory_enabled: true, selected_model_id: 'si-hybrid', selected_media_model_id: 'cf-flux-image', ...prefResult.data });
      else setPreferences(previous => ({ ...previous, selected_model_id: 'si-hybrid' }));
      if (!modelResult.error) setModelCatalog(modelResult.data || []);
      setPageLoading(false);
    };
    load();
    return () => { live = false; };
  }, [userId, notify]);

  useEffect(() => {
    if (!userId || !supabaseReady) return;
    const reloadSupportHistory = async () => {
      const { data, error } = await supabase.from('vyro_ai_conversations')
        .select('id,user_id,service,title,archived,created_at,updated_at')
        .eq('user_id', userId).eq('service', 'support').order('updated_at', { ascending: false }).limit(120);
      if (!error && data) setConversations(previous => {
        const other = previous.filter(item => item.service !== 'support');
        return [...other, ...data].sort((a,b) => new Date(b.updated_at||b.created_at)-new Date(a.updated_at||a.created_at));
      });
    };
    window.addEventListener('vyro-security-event', reloadSupportHistory);
    return () => window.removeEventListener('vyro-security-event', reloadSupportHistory);
  }, [userId]);

  useEffect(() => {
    if (lockedService && initialService && conversations.length) {
      const latest = conversations.find(item => item.service === initialService && !item.archived);
      if (latest && activeId !== latest.id) setActiveId(latest.id);
    }
  }, [lockedService, initialService, conversations]);

  useEffect(() => {
    if (loading) return;
    if (!activeId || !userId || !supabaseReady) {
      const descriptor = SERVICE_LIST.find(item => item.id === initialService) || SERVICE_LIST[0];
      setMessages([{ role: 'assistant', text: descriptor.intro }]);
      return;
    }
    let live = true;
    const loadMessages = async () => {
      const { data, error } = await supabase.from('vyro_ai_messages').select('id,role,content,attachments,created_at').eq('conversation_id', activeId).eq('user_id', userId).order('created_at', { ascending: true }).limit(100);
      if (!live) return;
      if (error) { notify('پیام‌های قبلی بارگذاری نشدند: ' + error.message); return; }
      setMessages((data || []).map(normalizeMessage));
    };
    loadMessages();
    return () => { live = false; };
  }, [activeId, userId, notify, loading]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const createConversation = useCallback(async (targetService) => {
    const descriptor = SERVICE_LIST.find(item => item.id === targetService) || SERVICE_LIST[0];
    const { data, error } = await supabase.from('vyro_ai_conversations').insert({
      user_id: userId, service: targetService, title: 'گفت‌وگوی جدید'
    }).select('id,user_id,service,title,archived,created_at,updated_at').single();
    if (error) throw error;
    setConversations(prev => [data, ...prev]);
    setActiveId(data.id);
    setMessages([{ role: 'assistant', text: descriptor.intro }]);
    return data;
  }, [userId]);

  const startNew = async () => {
    if (!userId || !supabaseReady) { notify('برای ذخیره گفت‌وگو ابتدا وارد حساب وایرو شو.'); return; }
    setHistoryOpen(false);
    setActiveId(null);
    setMessages([]);
    try { await createConversation(service); }
    catch (error) { notify('گفت‌وگوی جدید ساخته نشد: ' + error.message); }
  };

  const selectService = (next) => {
    next = next === 'status' ? 'code' : next;
    setService(next);
    setHistoryOpen(false);
    setSettingsOpen(false);
    setDraft('');
    setAttachment(null);
    setImageMode(false);
    const latest = conversations.find(item => item.service === next && !item.archived);
    setActiveId(latest?.id || null);
    setMessages(latest ? [] : [{ role: 'assistant', text: (SERVICE_LIST.find(item => item.id === next) || SERVICE_LIST[0]).intro }]);
  };

  const savePreferences = async () => {
    if (!userId || !supabaseReady) return;
    const { error } = await supabase.from('vyro_ai_preferences').upsert({
      user_id: userId,
      custom_instructions: preferences.custom_instructions.slice(0, 3000),
      tone: preferences.tone,
      language: preferences.language,
      memory_enabled: preferences.memory_enabled,
      selected_model_id: preferences.selected_model_id || 'si-hybrid',
      selected_media_model_id: preferences.selected_media_model_id || 'cf-flux-image',
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (error) notify('تنظیمات ذخیره نشد: ' + error.message);
    else { setSettingsOpen(false); notify('تنظیمات اختصاصی هوش مصنوعی ذخیره شد.'); }
  };

  const attachFile = async (file) => {
    if (!file || !userId) return;
    try {
      const safeName = String(file.name || 'upload.bin').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120);
      const randomId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      const path = userId + '/' + randomId + '-' + safeName;
      const { error } = await supabase.storage.from('vyro-ai-uploads').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' });
      if (error) throw error;
      let content = null;
      const isText = file.type.startsWith('text/') || /\.(txt|md|json|csv|log|js|jsx|ts|tsx|py|html|css|sql|xml|yaml|yml)$/i.test(file.name);
      if (isText && file.size <= 1024 * 1024) content = (await file.text()).slice(0, 12000);
      setAttachment({ name: file.name, content, size: file.size, mimeType: file.type || 'application/octet-stream', path });
      notify('فایل در فضای خصوصی حسابت بارگذاری شد و همراه پیام برای تحلیل ارسال می‌شود.');
    } catch (error) { notify('بارگذاری فایل انجام نشد: ' + (error.message || 'خطای نامشخص')); }
  };

  const send = async (event) => {
    event?.preventDefault?.();
    const value = draft.trim();
    if ((!value && !attachment && !imageMode && !fileMode) || loading) return;
    if (!userId || !supabaseReady) { notify('برای استفاده و ذخیره امن چت، ابتدا وارد حساب وایرو شو.'); return; }
    if ((imageMode || fileMode) && service !== 'assistant') { notify('تولید رسانه و فایل فقط در Vyro AI فعال است.'); return; }

    let conversation = conversations.find(item => item.id === activeId);
    try {
      setLoading(true);
      if (!conversation) conversation = await createConversation(service);
      const userText = imageMode ? value : (value || 'لطفاً فایل پیوست را بررسی کن.');
      const visibleText = attachment ? userText + ' · فایل: ' + attachment.name : userText;
      const userRow = { role: 'user', text: visibleText, attachments: attachment ? [{ name: attachment.name, size: attachment.size, mimeType: attachment.mimeType, path: attachment.path }] : [] };
      const nextVisible = [...messages.filter(item => item.role !== 'assistant' || item.text !== activeService.intro), userRow];
      setMessages(nextVisible);
      setDraft('');

      const { data: insertedUser, error: insertError } = await supabase.from('vyro_ai_messages').insert({
        conversation_id: conversation.id, user_id: userId, role: 'user', content: visibleText,
        attachments: userRow.attachments
      }).select('id,created_at').single();
      if (insertError) throw insertError;
      userRow.id = insertedUser.id;
      userRow.created_at = insertedUser.created_at;

      const priorMessages = conversation.id === activeId ? messages : [];
      const history = (preferences.memory_enabled ? priorMessages.slice(-16) : priorMessages.slice(-2))
        .filter(item => item.role === 'user' || item.role === 'assistant')
        .map(item => ({ role: item.role, content: item.text }));
      const payloadMessages = [...history, { role: 'user', content: imageMode ? value : (value || 'لطفاً فایل پیوست را بررسی کن.') }];
      const body = {
        service,
        modelId: imageMode ? (preferences.selected_media_model_id || 'cf-flux-image') : (preferences.selected_model_id || 'si-hybrid'),
        fileGeneration: fileMode,
        messages: payloadMessages,
        preferences,
        projectSnapshot: {
          ...PROJECT_SNAPSHOT,
          clientBuildCommit: import.meta.env.VITE_GIT_COMMIT || 'در برنامه تزریق نشده',
          clientBuildTime: import.meta.env.VITE_BUILD_TIME || 'در برنامه تزریق نشده',
          currentRuntime: 'درخواست از برنامه واردشده وایرو ارسال شده است',
          reportRequestedAt: new Date().toISOString()
        }
      };
      if (attachment) body.attachment = attachment;
      if (imageMode) body.imagePrompt = value;
      const { data, error } = await supabase.functions.invoke('vyro-ai', { body });
      if (error) {
        let message = error.message || 'موتور پاسخ نداد';
        try { const context = await error.context?.clone?.().json(); if (context?.error) message = context.error; if (context?.quota) setQuota(context.quota); } catch {}
        throw new Error(message);
      }
      if (data?.error) throw new Error(data.error);
      if (data?.quota) setQuota(data.quota);
      if (data?.modelId || data?.engine?.id || data?.model) setModel(data?.modelId || data?.engine?.id || data.model);
      let answer = data?.answer || (data?.imageUrl ? 'تصویر ساخته شد.' : '');
      if (!answer && !data?.imageUrl) throw new Error('پاسخی از موتور دریافت نشد.');
      const requiresSupportTicket = service === 'support' && answer.includes('[[VYRO_TICKET_REQUIRED]]');
      if (requiresSupportTicket) {
        answer = answer.replace('[[VYRO_TICKET_REQUIRED]]', '').trim();
        const { error: ticketError } = await supabase.from('vyro_support_tickets').insert({
          user_id: userId,
          conversation_id: conversation.id,
          category: 'general',
          subject: (value || 'درخواست پشتیبانی وایرو').slice(0, 180),
          description: ('پیام کاربر: ' + visibleText + '\\n\\nپاسخ اولیه AI Support: ' + answer).slice(0, 12000),
          status: 'received'
        });
        if (ticketError) notify('پاسخ آماده شد، اما ثبت تیکت نیازمند تلاش دوباره است: ' + ticketError.message);
        else notify('درخواستت ثبت شد و برای بررسی مالک ارسال شد.');
      }
      let generatedFile = null;
      if (fileMode && answer) {
        const extMatch = value.match(/\\.(txt|md|json|csv|html|css|js|ts|sql|xml|yaml|yml)\\b/i);
        const ext = extMatch?.[1]?.toLowerCase() || (/json/i.test(value) ? 'json' : /csv|excel|جدول/i.test(value) ? 'csv' : /html/i.test(value) ? 'html' : /کد|script/i.test(value) ? 'js' : 'md');
        const requestedName = value.match(/(?:نام|filename|فایل)\\s*[:=]?\\s*([^\\s/\\\\]+\\.[a-z0-9]{1,8})/i)?.[1];
        const fileName = (requestedName || ('vyro-output-' + Date.now() + '.' + ext)).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
        const mime = ({ json: 'application/json', csv: 'text/csv', html: 'text/html', css: 'text/css', js: 'text/javascript', ts: 'text/plain', sql: 'text/plain', xml: 'application/xml', yaml: 'text/yaml', yml: 'text/yaml', md: 'text/markdown', txt: 'text/plain' })[ext] || 'text/plain';
        const blob = new Blob([answer], { type: mime });
        const randomId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
        const path = userId + '/generated/' + randomId + '-' + fileName;
        const { error: fileError } = await supabase.storage.from('vyro-ai-uploads').upload(path, blob, { upsert: false, contentType: mime });
        if (fileError) notify('متن تولید شد، اما ذخیره فایل برای دانلود انجام نشد: ' + fileError.message);
        else generatedFile = { type: 'generated-file', name: fileName, path, size: blob.size };
      }
      const assistantRow = {
        role: 'assistant',
        text: answer,
        imageUrl: data?.imageUrl || null,
        attachments: generatedFile ? [generatedFile] : [],
        created_at: new Date().toISOString()
      };
      setMessages(prev => [...prev, assistantRow]);
      const { error: saveError } = await supabase.from('vyro_ai_messages').insert({
        conversation_id: conversation.id, user_id: userId, role: 'assistant',
        content: answer || 'تصویر با موفقیت تولید شد.',
        attachments: data?.imageUrl ? [{ type: 'generated-image', ephemeral: true }] : (generatedFile ? [generatedFile] : [])
      });
      if (saveError) notify('پاسخ نمایش داده شد، اما در تاریخچه ذخیره نشد: ' + saveError.message);
      const title = conversation.title === 'گفت‌وگوی جدید' ? visibleText.slice(0, 54) : conversation.title;
      await supabase.from('vyro_ai_conversations').update({ title, updated_at: new Date().toISOString() }).eq('id', conversation.id).eq('user_id', userId);
      setConversations(prev => prev.map(item => item.id === conversation.id ? { ...item, title, updated_at: new Date().toISOString() } : item));
      setAttachment(null);
      setImageMode(false);
      setFileMode(false);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'assistant', text: 'درخواست انجام نشد: ' + (error.message || 'خطای نامشخص') }]);
      notify(error.message || 'موتور هوش مصنوعی پاسخ نداد.');
    } finally {
      setLoading(false);
    }
  };

  const downloadGeneratedFile = async (file) => {
    if (!file?.path) return;
    const { data, error } = await supabase.storage.from('vyro-ai-uploads').createSignedUrl(file.path, 90);
    if (error || !data?.signedUrl) { notify('ساخت لینک دانلود انجام نشد: ' + (error?.message || 'خطای نامشخص')); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const deleteConversation = async (item) => {
    if (!userId) return;
    const { error } = await supabase.from('vyro_ai_conversations').delete().eq('id', item.id).eq('user_id', userId);
    if (error) { notify('حذف گفت‌وگو انجام نشد: ' + error.message); return; }
    setConversations(prev => prev.filter(chat => chat.id !== item.id));
    if (activeId === item.id) { setActiveId(null); setMessages([]); }
  };

  const archiveConversation = async (item) => {
    const { error } = await supabase.from('vyro_ai_conversations').update({ archived: !item.archived, updated_at: new Date().toISOString() }).eq('id', item.id).eq('user_id', userId);
    if (error) { notify('بایگانی انجام نشد: ' + error.message); return; }
    setConversations(prev => prev.map(chat => chat.id === item.id ? { ...chat, archived: !item.archived } : chat));
    if (activeId === item.id) { setActiveId(null); setMessages([]); }
  };

  const copyText = async (message, index) => {
    try { await navigator.clipboard.writeText(message.text || ''); setCopiedId(index); window.setTimeout(() => setCopiedId(null), 1500); }
    catch { notify('کپی متن ممکن نشد.'); }
  };

  const historyItems = filteredHistory.filter(item => historyOpen ? true : !item.archived);
  const planName = getVyroTierLabel(isOwner || quota?.tier === 'owner' ? 'owner' : tier);

  return <section className={'vyro-intel card '+(embedded?'vyro-intel-embedded':'')}>
    <div className="vyro-intel-head">
      <div className="vyro-intel-brand"><span className="feature-icon">{React.createElement(activeService.icon,{size:22})}</span><div><h2>{lockedService?activeService.title:'هوش مصنوعی وایرو'}</h2><small>{lockedService?activeService.subtitle:'هسته ترکیبی SI · موتور مستقل وایرو'}</small></div></div>
      <div className="vyro-intel-tools">
        <span className="vyro-tier-pill">{planName}</span>
        <button type="button" className="vyro-icon-btn" onClick={() => { setHistoryOpen(v => !v); setSettingsOpen(false); }} title="تاریخچه"><History size={18}/></button>
        <button type="button" className="vyro-icon-btn" onClick={() => { setSettingsOpen(v => !v); setHistoryOpen(false); }} title="تنظیمات"><Settings size={18}/></button>
        <button type="button" className="vyro-icon-btn" onClick={startNew} title="گفت‌وگوی جدید"><Plus size={18}/></button>
      </div>
    </div>

    {settingsOpen && <div className="vyro-intel-settings">
      <div className="vyro-intel-subhead"><div><b>تنظیمات هوش مصنوعی</b><small>شخصی‌سازی پاسخ‌های Vyro AI</small></div><button type="button" onClick={() => setSettingsOpen(false)}><X size={17}/></button></div>
      <label>مدل پاسخ‌گو<select value={preferences.selected_model_id || 'si-hybrid'} onChange={e => setPreferences(v => ({ ...v, selected_model_id: e.target.value }))}>{availableModels.map(item => <option key={item.id} value={item.id} disabled={!item.enabled}>{item.display_name} · {item.provider}{item.enabled ? '' : ' · نیازمند اتصال'}</option>)}</select></label>
      <label>مدل تولید تصویر/ویدیو<select value={preferences.selected_media_model_id || 'cf-flux-image'} onChange={e => setPreferences(v => ({ ...v, selected_media_model_id: e.target.value }))}>{availableMediaModels.map(item => <option key={item.id} value={item.id} disabled={!item.enabled}>{item.display_name} · {item.provider}{item.enabled ? '' : ' · نیازمند اتصال'}</option>)}</select></label>
      <label>لحن پاسخ‌ها<select value={preferences.tone} onChange={e => setPreferences(v => ({ ...v, tone: e.target.value }))}><option value="friendly">دوستانه</option><option value="professional">حرفه‌ای</option><option value="creative">خلاقانه</option><option value="concise">کوتاه و مستقیم</option></select></label>
      <label>زبان پاسخ<select value={preferences.language} onChange={e => setPreferences(v => ({ ...v, language: e.target.value }))}><option value="auto">مطابق زبان پیام</option><option value="fa">فارسی</option><option value="en">انگلیسی</option></select></label>
      <label>دستورهای شخصی‌سازی<textarea rows="3" maxLength={3000} value={preferences.custom_instructions} onChange={e => setPreferences(v => ({ ...v, custom_instructions: e.target.value }))} placeholder="مثلاً پاسخ‌ها را با مثال و مرحله‌به‌مرحله بنویس…"/></label>
      <label className="vyro-memory-toggle"><input type="checkbox" checked={preferences.memory_enabled} onChange={e => setPreferences(v => ({ ...v, memory_enabled: e.target.checked }))}/> استفاده از تاریخچه همین گفت‌وگو برای حفظ پیوستگی پاسخ‌ها</label>
      <button type="button" className="vyro-intel-primary" onClick={savePreferences}>ذخیره تنظیمات</button>
    </div>}

    {historyOpen && <div className="vyro-intel-history">
      <div className="vyro-intel-subhead"><div><b>تاریخچه {activeService.title}</b><small>گفت‌وگوهای ذخیره‌شده در حساب تو</small></div><button type="button" onClick={() => setHistoryOpen(false)}><X size={17}/></button></div>
      <input value={historySearch} onChange={e => setHistorySearch(e.target.value)} placeholder="جست‌وجو در عنوان گفت‌وگوها…"/>
      {historyItems.length ? historyItems.map(item => <div className="vyro-history-row" key={item.id}>
        <button type="button" className="vyro-history-open" onClick={() => { setActiveId(item.id); setHistoryOpen(false); }}>
          <MessageSquare size={16}/><span><b>{item.title}</b><small>{displayDate(item.updated_at)}{item.archived ? ' · بایگانی‌شده' : ''}</small></span>
        </button>
        <button type="button" title={item.archived ? 'بازگردانی' : 'بایگانی'} onClick={() => archiveConversation(item)}><Archive size={15}/></button>
        <button type="button" title="حذف" onClick={() => deleteConversation(item)}><Trash2 size={15}/></button>
      </div>) : <div className="vyro-intel-empty">گفت‌وگویی در این بخش پیدا نشد.</div>}
    </div>}

    <div className="vyro-intel-service-title"><div><b>{activeService.title}</b><small>{activeService.subtitle}</small></div><span className="vyro-engine-status"><i/> موتور مستقل</span></div>
    {!userId && <div className="vyro-intel-empty">برای استفاده از سرویس‌های هوشمند و ذخیره تاریخچه، ابتدا وارد حساب وایرو شو.</div>}
    {pageLoading && <div className="vyro-intel-empty">در حال بارگذاری تاریخچه…</div>}
    <div className="vyro-intel-messages">
      {messages.length ? messages.map((item, index) => <article className={'vyro-intel-message ' + item.role} key={item.id || index}>
        <div className="vyro-intel-message-meta"><b>{item.role === 'assistant' ? activeService.title : 'تو'}</b><small>{item.created_at ? displayDate(item.created_at) : ''}</small></div>
        {item.text && <p>{item.text}</p>}
        {item.imageUrl && <img className="vyro-intel-generated-image" src={item.imageUrl} alt="تصویر تولیدشده توسط Vyro AI"/>}
        {item.attachments?.length > 0 && <div className="vyro-intel-attachment"><FileText size={13}/>{item.attachments[0].name || 'فایل پیوست'}{item.attachments[0].type === 'generated-file' && <button type="button" className="vyro-copy-answer" onClick={() => downloadGeneratedFile(item.attachments[0])}>دانلود فایل</button>}</div>}
        {item.role === 'assistant' && item.text && <button type="button" className="vyro-copy-answer" onClick={() => copyText(item, index)}>{copiedId === index ? <Check size={14}/> : <Copy size={14}/>} {copiedId === index ? 'کپی شد' : 'کپی پاسخ'}</button>}
      </article>) : <div className="vyro-intel-welcome"><span className="feature-icon"><activeService.icon size={24}/></span><b>{activeService.intro}</b><small>{activeService.subtitle}</small></div>}
      {loading && <div className="vyro-intel-thinking"><LoaderCircle size={17}/> در حال پردازش درخواست…</div>}
      <div ref={bottomRef}/>
    </div>
    {quota && <div className="vyro-quota-note">{quota.unlimited || quota.limit == null ? 'پیام نامحدود' : 'مصرف این بازه: ' + Number(quota.used || 0).toLocaleString('fa-IR') + ' از ' + Number(quota.limit || 0).toLocaleString('fa-IR') + ' · باقی‌مانده ' + Number(quota.remaining || 0).toLocaleString('fa-IR')}{quota.window_hours ? ' · بازه ' + Number(quota.window_hours).toLocaleString('fa-IR') + ' ساعته' : ''}{quota.reset_at ? ' · تمدید: ' + displayDate(quota.reset_at) : ''}</div>}
    {model && <div className="vyro-model-note">موتور فعال: {model} · {model.startsWith('si.') ? 'پردازش توسط هسته تخصصی SI' : 'پردازش روی Workers AI'}</div>}
    {notice && <div className="vyro-intel-notice">{notice}</div>}
    <form className="vyro-intel-compose" onSubmit={send}>
      {attachment && <div className="vyro-file-chip"><FileText size={14}/>{attachment.name}<button type="button" onClick={() => setAttachment(null)}><X size={14}/></button></div>}
      <div className="vyro-compose-row">
        <button type="button" className={'vyro-compose-tool ' + (imageMode ? 'active' : '')} title="ساخت تصویر" disabled={service !== 'assistant'} onClick={() => { setImageMode(v => !v); setFileMode(false); }}><ImagePlus size={18}/></button>
        <button type="button" className={'vyro-compose-tool ' + (fileMode ? 'active' : '')} title="ساخت فایل" disabled={service !== 'assistant'} onClick={() => { setFileMode(v => !v); setImageMode(false); }}><FileText size={18}/></button>
        <button type="button" className="vyro-compose-tool" title="پیوست فایل" onClick={() => fileRef.current?.click()}><Paperclip size={18}/></button>
        <input ref={fileRef} type="file" hidden accept="*/*" onChange={e => attachFile(e.target.files?.[0])}/>
        <textarea value={draft} rows={1} onChange={e => setDraft(e.target.value)} placeholder={imageMode ? 'توصیف تصویری که می‌خواهی بسازم…' : fileMode ? 'توضیح بده چه فایلی با چه محتوایی بسازم…' : 'پیامت را بنویس…'} disabled={loading}/>
        <button className="vyro-intel-send" type="submit" disabled={loading || (!draft.trim() && !attachment && !imageMode && !fileMode)}><Send size={17}/></button>
      </div>
      <small>{imageMode ? 'تولید تصویر با مدل انتخاب‌شده انجام می‌شود.' : fileMode ? 'ساخت و ذخیره فایل‌های متنی مانند TXT، MD، JSON، CSV و کد.' : 'گفت‌وگو، فایل‌ها و تاریخچه در حساب وایرو ذخیره می‌شوند.'}</small>
    </form>
  </section>;
}
