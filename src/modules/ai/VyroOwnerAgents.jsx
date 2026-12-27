import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X, Send, LoaderCircle, ShieldCheck, Code2, Bot, FileCode2, Clock3 } from 'lucide-react';
import { supabase, supabaseReady } from '../../lib/supabase';

const AGENTS = {
  ai_support: { title: 'AI Support', subtitle: 'گفت‌وگوی اختصاصی مالک با پشتیبان وایرو', intro: 'سلام. گزارش‌ها، تیکت‌ها و وضعیت پشتیبانی وایرو را از من بخواه.', icon: ShieldCheck },
  live_kod: { title: 'Live Kod', subtitle: 'پایش مخزن، گزارش باگ‌ها و وضعیت CI', intro: 'سلام. می‌توانی گزارش هفتگی، وضعیت تست‌ها و موارد نیازمند بررسی را از من بخواهی.', icon: Code2 },
  edit_sorc: { title: 'Edit Sorce', subtitle: 'مهندس تغییر کد با کنترل تأیید مالک', intro: 'سلام. درخواست‌های تغییر سورس را فقط طبق مجوز ثبت‌شده بررسی می‌کنم.', icon: FileCode2 },
};

const dateLabel = value => {
  try { return new Date(value).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' }); }
  catch { return ''; }
};

export default function VyroOwnerAgents({ session, agentKey, onNotice }) {
  const userId = session?.user?.id;
  const agent = AGENTS[agentKey] || AGENTS.ai_support;
  const Icon = agent.icon;
  const [authorized, setAuthorized] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [checking, setChecking] = useState(true);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setLocalNotice] = useState('');

  const notify = useCallback((message) => {
    setLocalNotice(message);
    onNotice?.(message);
  }, [onNotice]);

  const loadJobs = useCallback(async () => {
    if (!userId || !['live_kod', 'edit_sorc'].includes(agentKey)) return;
    const { data, error } = await supabase.from('vyro_agent_jobs')
      .select('id,source_agent,target_agent,job_type,title,prompt,status,approved_by,approved_at,result,created_at,updated_at')
      .eq('target_agent', 'edit_sorc')
      .order('created_at', { ascending: false }).limit(30);
    if (!error) setJobs(data || []);
  }, [userId, agentKey]);

  useEffect(() => {
    let live = true;
    const check = async () => {
      if (!userId || !supabaseReady) { setChecking(false); setAuthorized(false); return; }
      setChecking(true);
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
      const owner = profile?.role === 'owner';
      let allowed = owner;
      if (!owner) {
        const { data } = await supabase.from('vyro_agent_operators').select('permissions').eq('user_id', userId).maybeSingle();
        const key = agentKey === 'ai_support' ? 'support' : agentKey;
        allowed = data?.permissions?.[key] === true;
      }
      if (!live) return;
      setIsOwner(owner);
      setAuthorized(allowed);
      setChecking(false);
    };
    check();
    return () => { live = false; };
  }, [userId, agentKey]);

  useEffect(() => {
    if (!authorized || !userId) return;
    let live = true;
    const load = async () => {
      const { data: rows, error } = await supabase.from('vyro_agent_conversations')
        .select('id,agent_key,title,created_by,created_at,updated_at')
        .eq('agent_key', agentKey).order('updated_at', { ascending: false }).limit(1);
      if (error) { notify('گفت‌وگوی اختصاصی بارگذاری نشد: ' + error.message); return; }
      let current = rows?.[0] || null;
      if (!current) {
        const { data, error: createError } = await supabase.from('vyro_agent_conversations')
          .insert({ agent_key: agentKey, created_by: userId, title: agent.title })
          .select('id,agent_key,title,created_by,created_at,updated_at').single();
        if (createError) { notify('ساخت گفت‌وگوی اختصاصی ممکن نشد: ' + createError.message); return; }
        current = data;
      }
      if (!live) return;
      setConversation(current);
      const { data: messageRows, error: messageError } = await supabase.from('vyro_agent_messages')
        .select('id,conversation_id,agent_key,sender_type,content,metadata,created_at')
        .eq('conversation_id', current.id).order('created_at', { ascending: true }).limit(250);
      if (messageError) notify('پیام‌های قبلی بارگذاری نشدند: ' + messageError.message);
      if (live) setMessages(messageRows || []);
    };
    load();
    loadJobs();
    return () => { live = false; };
  }, [authorized, userId, agentKey, agent.title, loadJobs, notify]);

  const pendingJobs = useMemo(() => jobs.filter(job => job.status === 'awaiting_owner_approval'), [jobs]);

  const send = async (event) => {
    event?.preventDefault?.();
    const message = draft.trim();
    if (!message || loading || !conversation || !authorized) return;
    setLoading(true);
    setDraft('');
    try {
      const { data: ownerMessage, error: saveError } = await supabase.from('vyro_agent_messages').insert({
        conversation_id: conversation.id,
        agent_key: agentKey,
        sender_type: isOwner ? 'owner' : 'operator',
        content: message,
        metadata: { origin: 'owner-private-chat' },
      }).select('id,conversation_id,agent_key,sender_type,content,metadata,created_at').single();
      if (saveError) throw saveError;
      setMessages(previous => [...previous, ownerMessage]);

      const { data, error } = await supabase.functions.invoke('vyro-agent-bridge', {
        body: { agentKey, conversationId: conversation.id, message },
      });
      if (error) {
        const detail = await error.context?.clone?.().json().catch(() => null);
        throw new Error(detail?.error || error.message || 'عامل پاسخ نداد');
      }
      if (data?.error) throw new Error(data.error);
      const { data: agentMessage, error: agentSaveError } = await supabase.from('vyro_agent_messages').insert({
        conversation_id: conversation.id,
        agent_key: agentKey,
        sender_type: 'agent',
        content: data?.answer || 'درخواست دریافت شد.',
        metadata: { model: data?.model || null, job_id: data?.job?.id || null, job_status: data?.job?.status || null },
      }).select('id,conversation_id,agent_key,sender_type,content,metadata,created_at').single();
      if (agentSaveError) throw agentSaveError;
      setMessages(previous => [...previous, agentMessage]);
      await supabase.from('vyro_agent_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversation.id);
      await loadJobs();
    } catch (error) {
      setDraft(message);
      notify(error.message || 'ارسال پیام انجام نشد.');
    } finally {
      setLoading(false);
    }
  };

  const decideJob = async (job, approved) => {
    if (!isOwner || !userId) return;
    const nextStatus = approved ? 'approved' : 'rejected';
    const { data, error } = await supabase.from('vyro_agent_jobs').update({
      status: nextStatus,
      approved_by: approved ? userId : null,
      approved_at: approved ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq('id', job.id).eq('status', 'awaiting_owner_approval')
      .select('id,status,title,prompt,target_agent').maybeSingle();
    if (error || !data) { notify('ثبت تصمیم مالک انجام نشد: ' + (error?.message || 'درخواست دیگر در انتظار تأیید نیست.')); return; }
    setJobs(previous => previous.map(item => item.id === job.id ? { ...item, status: nextStatus, approved_by: approved ? userId : null, approved_at: approved ? new Date().toISOString() : null } : item));
    if (approved) {
      const { data: targetRows } = await supabase.from('vyro_agent_conversations').select('id')
        .eq('agent_key', 'edit_sorc').order('updated_at', { ascending: false }).limit(1);
      let target = targetRows?.[0];
      if (!target) {
        const { data: created } = await supabase.from('vyro_agent_conversations').insert({
          agent_key: 'edit_sorc', created_by: userId, title: 'Edit Sorce'
        }).select('id').single();
        target = created;
      }
      if (target?.id) {
        await supabase.from('vyro_agent_messages').insert({
          conversation_id: target.id,
          agent_key: 'edit_sorc',
          sender_type: 'system',
          content: 'درخواست زیر با تأیید صریح مالک به این بخش منتقل شد. هنوز هیچ تغییری روی مخزن انجام نشده است؛ عامل اجرایی باید درخواست را دریافت و اجرا کند.\n\n' + job.prompt,
          metadata: { job_id: job.id, approved: true },
        });
        await supabase.from('vyro_agent_conversations').update({ updated_at: new Date().toISOString() }).eq('id', target.id);
      }
      notify('تأیید ثبت شد و درخواست به گفت‌وگوی Edit Sorce منتقل شد.');
    } else notify('درخواست رد شد و به Edit Sorce منتقل نشد.');
  };

  if (checking) return <div className="vyro-intel-empty">در حال بررسی مجوز دسترسی…</div>;
  if (!authorized) return <div className="vyro-intel-empty">این گفت‌وگوی اختصاصی فقط برای مالک و افراد تأییدشده قابل مشاهده است.</div>;

  return <section className="vyro-intel card vyro-owner-agent">
    <div className="vyro-intel-head">
      <div className="vyro-intel-brand"><span className="feature-icon"><Icon size={22}/></span><div><h2>{agent.title}</h2><small>{agent.subtitle}</small></div></div>
      <span className="vyro-engine-status"><i/> کانال خصوصی مالک</span>
    </div>

    {agentKey === 'live_kod' && <div className="vyro-agent-jobs">
      <div className="vyro-intel-subhead"><div><b>درخواست‌های منتظر تصمیم مالک</b><small>فقط مالک می‌تواند تأیید یا رد کند.</small></div><button type="button" onClick={loadJobs}>به‌روزرسانی</button></div>
      {pendingJobs.length ? pendingJobs.map((job, index) => <article className="vyro-agent-job" key={job.id}>
        <b>{index + 1}. {job.title}</b><small>{dateLabel(job.created_at)} · {job.job_type}</small><p>{job.prompt}</p>
        {isOwner ? <div className="vyro-agent-job-actions"><button type="button" onClick={() => decideJob(job, true)}><Check size={15}/> تأیید و انتقال</button><button type="button" onClick={() => decideJob(job, false)}><X size={15}/> رد درخواست</button></div> : <small>در انتظار تصمیم مالک</small>}
      </article>) : <div className="vyro-intel-empty">در حال حاضر درخواست منتظر تأییدی وجود ندارد.</div>}
    </div>}

    <div className="vyro-intel-messages">
      {messages.length ? messages.map((item, index) => <article className={'vyro-intel-message ' + (item.sender_type === 'agent' ? 'assistant' : item.sender_type === 'system' ? 'system' : 'user')} key={item.id || index}>
        <div className="vyro-intel-message-meta"><b>{item.sender_type === 'agent' ? agent.title : item.sender_type === 'system' ? 'سامانه' : item.sender_type === 'operator' ? 'اپراتور تأییدشده' : 'mohammad0900'}</b><small>{dateLabel(item.created_at)}</small></div>
        <p>{item.content}</p>
        {item.metadata?.job_status && <small>وضعیت درخواست: {item.metadata.job_status}</small>}
      </article>) : <div className="vyro-intel-welcome"><span className="feature-icon"><Icon size={24}/></span><b>{agent.intro}</b><small>پیام‌ها در این کانال اختصاصی ذخیره می‌شوند.</small></div>}
      {loading && <div className="vyro-intel-thinking"><LoaderCircle size={17}/> در حال پردازش درخواست…</div>}
    </div>

    {notice && <div className="vyro-intel-notice">{notice}</div>}
    <form className="vyro-intel-compose" onSubmit={send}>
      <div className="vyro-compose-row">
        <textarea value={draft} rows={1} onChange={event => setDraft(event.target.value)} placeholder={'پیام به ' + agent.title + '…'} disabled={loading}/>
        <button className="vyro-intel-send" type="submit" disabled={loading || !draft.trim()}><Send size={17}/></button>
      </div>
      <small>{agentKey === 'edit_sorc' ? 'درخواست‌های مستقیم مالک ثبت می‌شوند؛ اپراتورهای مجاز برای تغییر کد نیازمند تأیید مالک‌اند.' : 'این کانال فقط برای مالک و افراد دارای مجوز است.'}</small>
    </form>
  </section>;
}
