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
  const [jobDecisions, setJobDecisions] = useState({});
  const [tickets, setTickets] = useState([]);
  const [operators, setOperators] = useState([]);
  const [operatorUsername, setOperatorUsername] = useState('');
  const [operatorPermissions, setOperatorPermissions] = useState({ support: true, live_kod: false, edit_sorc: false });
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setLocalNotice] = useState('');

  const notify = useCallback((message) => {
    setLocalNotice(message);
    onNotice?.(message);
  }, [onNotice]);

  const loadOperators = useCallback(async () => {
    if (!isOwner || agentKey !== 'ai_support') return;
    const { data, error } = await supabase.from('vyro_agent_operators').select('user_id,permissions,created_at').order('created_at', { ascending: false });
    if (error || !data?.length) { setOperators([]); return; }
    const ids = data.map(row => row.user_id);
    const { data: profiles } = await supabase.from('profiles').select('id,username,display_name').in('id', ids);
    const names = new Map((profiles || []).map(row => [row.id, row]));
    setOperators(data.map(row => ({ ...row, profile: names.get(row.user_id) || null })));
  }, [isOwner, agentKey]);

  const grantOperator = async () => {
    if (!isOwner || !userId || !operatorUsername.trim()) return;
    const { data: profile, error: profileError } = await supabase.from('profiles').select('id,username').eq('username', operatorUsername.trim().replace(/^@/, '')).maybeSingle();
    if (profileError || !profile) { notify('کاربری با این نام کاربری پیدا نشد.'); return; }
    const { error } = await supabase.from('vyro_agent_operators').upsert({ user_id: profile.id, granted_by: userId, permissions: operatorPermissions });
    if (error) notify('ثبت مجوز انجام نشد: ' + error.message);
    else { setOperatorUsername(''); await loadOperators(); notify('دسترسی کاربر تأیید شد.'); }
  };

  const revokeOperator = async (operatorId) => {
    if (!isOwner) return;
    const { error } = await supabase.from('vyro_agent_operators').delete().eq('user_id', operatorId);
    if (error) notify('لغو دسترسی انجام نشد: ' + error.message);
    else { await loadOperators(); notify('دسترسی کاربر لغو شد.'); }
  };

  const loadTickets = useCallback(async () => {
    if (!userId || agentKey !== 'ai_support') return;
    const { data, error } = await supabase.from('vyro_support_tickets')
      .select('id,user_id,conversation_id,category,subject,description,status,routed_to,owner_note,created_at,updated_at')
      .order('created_at', { ascending: false }).limit(50);
    if (!error) setTickets(data || []);
  }, [userId, agentKey]);

  const loadJobs = useCallback(async () => {
    if (!userId || !['live_kod', 'edit_sorc'].includes(agentKey)) return;
    const { data, error } = await supabase.from('vyro_agent_jobs')
      .select('id,source_agent,target_agent,job_type,title,prompt,status,approved_by,approved_at,result,created_at,updated_at')
      .in('target_agent', ['live_kod', 'edit_sorc'])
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
    loadTickets();
    loadOperators();
    return () => { live = false; };
  }, [authorized, userId, agentKey, agent.title, loadJobs, loadTickets, loadOperators, notify]);

  useEffect(() => {
    if (!authorized || agentKey !== 'ai_support') return;
    const channel = supabase.channel('vyro-owner-support-tickets-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vyro_support_tickets' }, loadTickets)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [authorized, agentKey, userId, loadTickets]);

  const pendingJobs = useMemo(() => jobs.filter(job => job.status === 'awaiting_owner_approval'), [jobs]);
  const visibleJobs = useMemo(() => agentKey === 'live_kod' ? pendingJobs : jobs, [agentKey, pendingJobs, jobs]);
  const pendingTickets = useMemo(() => tickets.filter(ticket => ['received','under_review','waiting_owner'].includes(ticket.status)), [tickets]);

  const executeEditJob = async (jobId, targetConversationId) => {
    const { data, error } = await supabase.functions.invoke('vyro-agent-runner', { body: { jobId } });
    const detail = error ? await error.context?.clone?.().json().catch(() => null) : null;
    const content = error
      ? 'اجرای خودکار متوقف شد: ' + (detail?.error || error.message || 'خطای نامشخص')
      : (data?.answer || 'وظیفه به عامل اجرایی ارسال شد.');
    const { data: resultMessage, error: saveError } = await supabase.from('vyro_agent_messages').insert({
      conversation_id: targetConversationId,
      agent_key: 'edit_sorc',
      sender_type: 'agent',
      content: content + (data?.result?.pull_request_url ? '\\n\\nPull Request: ' + data.result.pull_request_url : ''),
      metadata: { job_id: jobId, job_status: data?.result ? 'pr_created' : (error ? 'failed' : 'running'), pr_url: data?.result?.pull_request_url || null },
    }).select('id,conversation_id,agent_key,sender_type,content,metadata,created_at').single();
    if (!saveError && conversation?.id === targetConversationId) setMessages(previous => [...previous, resultMessage]);
    await loadJobs();
    if (error) notify(detail?.error || error.message || 'اجرای Edit Sorce انجام نشد.');
    else notify(data?.result?.pull_request_url ? 'Pull Request پیش‌نویس ساخته شد؛ منتظر CI و بررسی مالک است.' : (data?.answer || 'وظیفه ارسال شد.'));
    return data;
  };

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
      if (agentKey === 'edit_sorc' && data?.job?.status === 'approved' && data?.job?.id) {
        await executeEditJob(data.job.id, conversation.id);
      } else {
        const { data: agentMessage, error: agentSaveError } = await supabase.from('vyro_agent_messages').insert({
          conversation_id: conversation.id,
          agent_key: agentKey,
          sender_type: 'agent',
          content: data?.answer || 'درخواست دریافت شد.',
          metadata: { model: data?.model || null, job_id: data?.job?.id || null, job_status: data?.job?.status || null },
        }).select('id,conversation_id,agent_key,sender_type,content,metadata,created_at').single();
        if (agentSaveError) throw agentSaveError;
        setMessages(previous => [...previous, agentMessage]);
      }
      await supabase.from('vyro_agent_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversation.id);
      await loadJobs();
    } catch (error) {
      setDraft(message);
      notify(error.message || 'ارسال پیام انجام نشد.');
    } finally {
      setLoading(false);
    }
  };

  const routeTicket = async (ticket, targetAgent) => {
    if (!isOwner || !userId) return;
    const now = new Date().toISOString();
    const prompt = 'تیکت کاربر وایرو برای بررسی تأیید شده است.\nموضوع: ' + ticket.subject + '\nشرح: ' + ticket.description + '\n\nاین درخواست را بررسی کن و فقط طبق وظیفه تخصصی خودت اقدام کن. هیچ تغییری در سورس انجام نده مگر آنکه درخواست به Edit Sorce منتقل شده باشد.';
    const { data: job, error: jobError } = await supabase.from('vyro_agent_jobs').insert({
      source_agent: 'ai_support', target_agent: targetAgent,
      job_type: targetAgent === 'live_kod' ? 'bug_fix' : 'feature_change',
      title: ticket.subject.slice(0, 180), prompt, status: 'approved',
      requested_by: userId, approved_by: userId, approved_at: now,
    }).select('id,target_agent,title,prompt').single();
    if (jobError) { notify('ساخت وظیفه برای عامل مقصد انجام نشد: ' + jobError.message); return; }
    const { error: ticketError } = await supabase.from('vyro_support_tickets').update({
      status: 'approved', routed_to: targetAgent, owner_note: 'تأیید مالک در ' + now, updated_at: now,
    }).eq('id', ticket.id);
    if (ticketError) { notify('وظیفه ساخته شد اما وضعیت تیکت به‌روزرسانی نشد: ' + ticketError.message); }
    const { data: rows } = await supabase.from('vyro_agent_conversations').select('id')
      .eq('agent_key', targetAgent).order('updated_at', { ascending: false }).limit(1);
    let target = rows?.[0];
    if (!target) {
      const { data: created } = await supabase.from('vyro_agent_conversations').insert({
        agent_key: targetAgent, created_by: userId, title: targetAgent === 'live_kod' ? 'Live Kod' : 'Edit Sorce',
      }).select('id').single();
      target = created;
    }
    if (target?.id) {
      await supabase.from('vyro_agent_messages').insert({
        conversation_id: target.id, agent_key: targetAgent, sender_type: 'system',
        content: 'تیکت شماره ' + ticket.id + ' با تأیید صریح مالک به این بخش منتقل شد.\n\n' + prompt,
        metadata: { job_id: job.id, ticket_id: ticket.id, owner_approved: true },
      });
      await supabase.from('vyro_agent_conversations').update({ updated_at: now }).eq('id', target.id);
      if (targetAgent === 'live_kod') {
        const { data: response } = await supabase.functions.invoke('vyro-agent-bridge', {
          body: { agentKey: 'live_kod', conversationId: target.id, message: prompt },
        });
        if (response?.answer) await supabase.from('vyro_agent_messages').insert({
          conversation_id: target.id, agent_key: 'live_kod', sender_type: 'agent', content: response.answer,
          metadata: { job_id: job.id, ticket_id: ticket.id },
        });
      } else if (targetAgent === 'edit_sorc') {
        await executeEditJob(job.id, target.id);
      }
    }
    await loadTickets();
    await loadJobs();
    notify(targetAgent === 'live_kod' ? 'تیکت تأیید و برای تحلیل به Live Kod منتقل شد.' : 'تیکت تأیید و به صف Edit Sorce منتقل شد.');
  };

  const rejectTicket = async (ticket) => {
    if (!isOwner) return;
    const { error } = await supabase.from('vyro_support_tickets').update({ status: 'rejected', owner_note: 'ردشده توسط مالک', updated_at: new Date().toISOString() }).eq('id', ticket.id);
    if (error) notify('رد تیکت ثبت نشد: ' + error.message);
    else { await loadTickets(); notify('تیکت رد شد.'); }
  };

  const decideJob = async (job, approved, quiet = false) => {
    if (!isOwner || !userId) return false;
    const nextStatus = approved ? 'approved' : 'rejected';
    const { data, error } = await supabase.from('vyro_agent_jobs').update({
      status: nextStatus,
      approved_by: approved ? userId : null,
      approved_at: approved ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq('id', job.id).eq('status', 'awaiting_owner_approval')
      .select('id,status,title,prompt,target_agent').maybeSingle();
    if (error || !data) {
      if (!quiet) notify('ثبت تصمیم مالک انجام نشد: ' + (error?.message || 'درخواست دیگر در انتظار تأیید نیست.'));
      return false;
    }
    setJobs(previous => previous.map(item => item.id === job.id ? { ...item, status: nextStatus, approved_by: approved ? userId : null, approved_at: approved ? new Date().toISOString() : null } : item));
    if (approved) {
      const targetAgent = job.target_agent || 'edit_sorc';
      const { data: targetRows } = await supabase.from('vyro_agent_conversations').select('id')
        .eq('agent_key', targetAgent).order('updated_at', { ascending: false }).limit(1);
      let target = targetRows?.[0];
      if (!target) {
        const { data: created, error: createError } = await supabase.from('vyro_agent_conversations').insert({
          agent_key: targetAgent, created_by: userId, title: targetAgent === 'live_kod' ? 'Live Kod' : 'Edit Sorce'
        }).select('id').single();
        if (createError) {
          if (!quiet) notify('تصمیم ثبت شد، اما ساخت گفت‌وگوی مقصد انجام نشد: ' + createError.message);
          return false;
        }
        target = created;
      }
      if (!target?.id) {
        if (!quiet) notify('تصمیم ثبت شد، اما گفت‌وگوی مقصد پیدا نشد.');
        return false;
      }
      await supabase.from('vyro_agent_messages').insert({
        conversation_id: target.id,
        agent_key: targetAgent,
        sender_type: 'system',
        content: 'درخواست زیر با تأیید صریح مالک به این بخش منتقل شد. هنوز هیچ تغییری روی مخزن انجام نشده است؛ عامل اجرایی باید درخواست را دریافت و اجرا کند.\n\n' + job.prompt,
        metadata: { job_id: job.id, approved: true },
      });
      await supabase.from('vyro_agent_conversations').update({ updated_at: new Date().toISOString() }).eq('id', target.id);
      if (targetAgent === 'live_kod') {
        const { data: response } = await supabase.functions.invoke('vyro-agent-bridge', { body: { agentKey: 'live_kod', conversationId: target.id, message: job.prompt } });
        if (response?.answer) await supabase.from('vyro_agent_messages').insert({ conversation_id: target.id, agent_key: 'live_kod', sender_type: 'agent', content: response.answer, metadata: { job_id: job.id } });
      } else {
        await executeEditJob(job.id, target.id);
      }
    }
    if (!quiet) notify(approved ? 'تأیید ثبت شد و درخواست به بخش مقصد منتقل شد.' : 'درخواست رد شد و به Edit Sorce منتقل نشد.');
    return true;
  };

  const submitJobDecisions = async () => {
    if (!isOwner || agentKey !== 'live_kod' || loading) return;
    const selected = pendingJobs.filter(job => jobDecisions[job.id]);
    if (!selected.length) return;
    setLoading(true);
    const outcomes = [];
    for (const job of selected) {
      const approved = jobDecisions[job.id] === 'approved';
      const success = await decideJob(job, approved, true);
      if (success) outcomes.push({ job, approved });
    }
    if (outcomes.length && conversation?.id) {
      const summary = outcomes.map((item, index) =>
        (index + 1) + '. ' + item.job.title + ' — ' + (item.approved ? 'تأیید شد' : 'تأیید نشد')
      ).join('\n');
      const { data: summaryMessage, error: summaryError } = await supabase.from('vyro_agent_messages').insert({
        conversation_id: conversation.id,
        agent_key: 'live_kod',
        sender_type: 'owner',
        content: 'تصمیم مالک درباره گزارش Live Kod:\n' + summary,
        metadata: { type: 'owner-report-decisions', decisions: outcomes.map(item => ({ job_id: item.job.id, decision: item.approved ? 'approved' : 'rejected' })) },
      }).select('id,conversation_id,agent_key,sender_type,content,metadata,created_at').single();
      if (!summaryError && summaryMessage) setMessages(previous => [...previous, summaryMessage]);
    }
    setJobDecisions({});
    await loadJobs();
    setLoading(false);
    notify(outcomes.length ? 'تصمیم‌ها ثبت شدند؛ موارد تأییدشده به‌صورت خودکار منتقل شدند.' : 'هیچ تصمیمی ثبت نشد. دوباره وضعیت را بررسی کن.');
  };

  if (checking) return <div className="vyro-intel-empty">در حال بررسی مجوز دسترسی…</div>;
  if (!authorized) return <div className="vyro-intel-empty">این گفت‌وگوی اختصاصی فقط برای مالک و افراد تأییدشده قابل مشاهده است.</div>;

  return <section className="vyro-intel card vyro-owner-agent">
    <div className="vyro-intel-head">
      <div className="vyro-intel-brand"><span className="feature-icon"><Icon size={22}/></span><div><h2>{agent.title}</h2><small>{agent.subtitle}</small></div></div>
      <span className="vyro-engine-status"><i/> کانال خصوصی مالک</span>
    </div>

    {agentKey === 'ai_support' && isOwner && <div className="vyro-agent-jobs vyro-agent-operator-panel">
      <div className="vyro-intel-subhead"><div><b>مدیریت دسترسی خصوصی</b><small>فقط مالک می‌تواند افراد مجاز را اضافه یا حذف کند.</small></div><button type="button" onClick={loadOperators}>به‌روزرسانی</button></div>
      <input value={operatorUsername} onChange={event => setOperatorUsername(event.target.value)} placeholder="نام کاربری وایرو (بدون @)"/>
      <div className="vyro-agent-operator-checks">
        {['support','live_kod','edit_sorc'].map(key => <label key={key}><input type="checkbox" checked={!!operatorPermissions[key]} onChange={event => setOperatorPermissions(previous => ({ ...previous, [key]: event.target.checked }))}/>{key === 'support' ? 'AI Support' : key === 'live_kod' ? 'Live Kod' : 'Edit Sorce'}</label>)}
      </div>
      <button type="button" className="vyro-intel-primary" onClick={grantOperator}>تأیید دسترسی</button>
      {operators.map(operator => <div className="vyro-agent-operator-row" key={operator.user_id}><span><b>@{operator.profile?.username || operator.user_id.slice(0, 8)}</b><small>{['support','live_kod','edit_sorc'].filter(key => operator.permissions?.[key]).join(' · ')}</small></span><button type="button" onClick={() => revokeOperator(operator.user_id)}>لغو دسترسی</button></div>)}
    </div>}

    {agentKey === 'ai_support' && <div className="vyro-agent-jobs">
      <div className="vyro-intel-subhead"><div><b>تیکت‌های کاربران</b><small>مواردی که AI Support برای بررسی مالک ثبت کرده است.</small></div><button type="button" onClick={loadTickets}>به‌روزرسانی</button></div>
      {pendingTickets.length ? pendingTickets.map((ticket, index) => <article className="vyro-agent-job" key={ticket.id}>
        <b>{index + 1}. {ticket.subject}</b><small>{dateLabel(ticket.created_at)} · {ticket.category} · {ticket.status}</small><p>{ticket.description}</p>
        {isOwner ? <div className="vyro-agent-job-actions"><button type="button" onClick={() => routeTicket(ticket, 'live_kod')}><Check size={15}/> تأیید و ارسال به Live Kod</button><button type="button" onClick={() => routeTicket(ticket, 'edit_sorc')}><FileCode2 size={15}/> تأیید و ارسال به Edit Sorce</button><button type="button" onClick={() => rejectTicket(ticket)}><X size={15}/> رد</button></div> : <small>در انتظار تصمیم مالک</small>}
      </article>) : <div className="vyro-intel-empty">تیکت منتظر بررسی وجود ندارد.</div>}
    </div>}

    {['live_kod','edit_sorc'].includes(agentKey) && <div className="vyro-agent-jobs">
      <div className="vyro-intel-subhead"><div><b>{agentKey === 'live_kod' ? 'گزارش‌ها و تصمیم‌های مالک' : 'وظایف و Pull Requestها'}</b><small>{agentKey === 'live_kod' ? 'برای هر مورد تیک یا ضربدر را انتخاب کن؛ با ارسال تصمیم‌ها، موارد تأییدشده خودکار به Edit Sorce منتقل می‌شوند.' : 'درخواست‌های تأییدشده و وضعیت اجرای آن‌ها.'}</small></div><button type="button" onClick={loadJobs}>به‌روزرسانی</button></div>
      {visibleJobs.length ? visibleJobs.map((job, index) => <article className="vyro-agent-job" key={job.id}>
        <b>{index + 1}. {job.title}</b><small>{dateLabel(job.created_at)} · {job.job_type} · {job.status}</small><p>{job.prompt}</p>
        {job.status === 'pr_created' && job.result?.pull_request_url && <a href={job.result.pull_request_url} target="_blank" rel="noreferrer">بازکردن Pull Request پیش‌نویس</a>}
        {job.status === 'awaiting_owner_approval' ? (isOwner ? <div className="vyro-agent-job-actions">
          <button type="button" className={jobDecisions[job.id] === 'approved' ? 'selected' : ''} aria-pressed={jobDecisions[job.id] === 'approved'} onClick={() => setJobDecisions(previous => ({ ...previous, [job.id]: previous[job.id] === 'approved' ? undefined : 'approved' }))}><Check size={15}/> تأیید</button>
          <button type="button" className={jobDecisions[job.id] === 'rejected' ? 'selected' : ''} aria-pressed={jobDecisions[job.id] === 'rejected'} onClick={() => setJobDecisions(previous => ({ ...previous, [job.id]: previous[job.id] === 'rejected' ? undefined : 'rejected' }))}><X size={15}/> رد</button>
        </div> : <small>در انتظار تصمیم مالک</small>) : null}
      </article>) : <div className="vyro-intel-empty">در حال حاضر وظیفه‌ای برای نمایش وجود ندارد.</div>}
      {agentKey === 'live_kod' && isOwner && pendingJobs.length > 0 && <div className="vyro-agent-job-submit">
        <small>{Object.keys(jobDecisions).filter(id => jobDecisions[id]).length.toLocaleString('fa-IR')} تصمیم انتخاب شده</small>
        <button type="button" onClick={submitJobDecisions} disabled={loading || !pendingJobs.some(job => jobDecisions[job.id])}>ارسال تصمیم‌ها</button>
      </div>}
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
