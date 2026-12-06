import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, Phone, PhoneOff, Video, X } from 'lucide-react';
import './chat-calls.css';

const DEFAULT_ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export function getVyroIceServers(env = import.meta.env) {
  const servers = [...DEFAULT_ICE_SERVERS];
  const urls = String(env?.VITE_TURN_URL || '').split(',').map(value => value.trim()).filter(Boolean);
  if (urls.length) {
    servers.push({
      urls,
      username: String(env?.VITE_TURN_USERNAME || ''),
      credential: String(env?.VITE_TURN_CREDENTIAL || '')
    });
  }
  return servers;
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 3 | 8)).toString(16);
  });
}

function mediaError(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') return 'اجازهٔ دسترسی به میکروفون یا دوربین داده نشد.';
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') return 'میکروفون یا دوربین مناسبی روی دستگاه پیدا نشد.';
  if (error?.name === 'NotReadableError') return 'میکروفون یا دوربین در برنامهٔ دیگری در حال استفاده است.';
  if (error?.name === 'NotSupportedError') return 'تماس فقط در مرورگر امن (HTTPS) یا localhost پشتیبانی می‌شود.';
  return error?.message || 'برقراری تماس انجام نشد؛ مجوزها و اتصال اینترنت را بررسی کن.';
}

export function useChatCalls({ supabase, userId, enabled = true }) {
  const [call, setCall] = useState(null);
  const [error, setError] = useState('');
  const callRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const incomingChannelRef = useRef(null);
  const outboundChannelsRef = useRef(new Map());
  const pendingIceRef = useRef([]);
  const localIceQueueRef = useRef([]);
  const timeoutRef = useRef(null);
  const signalHandlerRef = useRef(null);

  const updateCall = useCallback(patch => {
    const current = callRef.current;
    if (!current) return;
    const next = { ...current, ...patch };
    callRef.current = next;
    setCall(next);
  }, []);

  const clearCall = useCallback((showError = '') => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    try { peerRef.current?.close(); } catch {}
    peerRef.current = null;
    localStreamRef.current?.getTracks?.().forEach(track => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    localIceQueueRef.current = [];
    callRef.current = null;
    setCall(null);
    if (showError) setError(showError);
  }, []);

  const getOutboundChannel = useCallback(async targetId => {
    const existing = outboundChannelsRef.current.get(targetId);
    if (existing) return existing.ready;
    const channel = supabase.channel('vyro-calls:' + targetId, { config: { private: true } });
    const entry = { channel, ready: null };
    entry.ready = new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('اتصال امن برای ارسال سیگنال تماس برقرار نشد.'));
      }, 12000);
      channel.subscribe(status => {
        if (settled) return;
        if (status === 'SUBSCRIBED') {
          settled = true;
          clearTimeout(timer);
          resolve(channel);
        } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('کانال امن تماس در دسترس نیست؛ تنظیمات Realtime را بررسی کن.'));
        }
      });
    });
    outboundChannelsRef.current.set(targetId, entry);
    try { return await entry.ready; }
    catch (err) {
      outboundChannelsRef.current.delete(targetId);
      try { await supabase.removeChannel(channel); } catch {}
      throw err;
    }
  }, [supabase]);

  const sendSignal = useCallback(async (targetId, payload) => {
    if (!targetId || !userId) throw new Error('شناسهٔ مخاطب تماس مشخص نیست.');
    const channel = await getOutboundChannel(targetId);
    const status = await channel.send({
      type: 'broadcast',
      event: 'signal',
      payload: { ...payload, from: userId, to: targetId }
    });
    if (status !== 'ok') throw new Error('ارسال پیام کنترلی تماس ناموفق بود: ' + String(status));
  }, [getOutboundChannel, userId]);

  const flushPendingIce = useCallback(async () => {
    const peer = peerRef.current;
    if (!peer?.remoteDescription) return;
    const queued = pendingIceRef.current.splice(0);
    for (const candidate of queued) {
      try { await peer.addIceCandidate(candidate); } catch (err) { console.warn('Vyro call ICE candidate rejected:', err); }
    }
  }, []);

  const flushLocalIce = useCallback(async () => {
    const queued = localIceQueueRef.current.splice(0);
    for (const item of queued) {
      try { await sendSignal(item.peerId, item.payload); }
      catch (err) { console.warn('Vyro call ICE send failed:', err); }
    }
  }, [sendSignal]);

  const createPeer = useCallback(callInfo => {
    const peer = new RTCPeerConnection({ iceServers: getVyroIceServers() });
    peerRef.current = peer;
    remoteStreamRef.current = new MediaStream();
    peer.onicecandidate = event => {
      if (!event.candidate) return;
      const payload = {
        signalType: 'candidate',
        conversationId: callInfo.conversationId,
        callId: callInfo.callId,
        candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate
      };
      const current = callRef.current;
      if (current?.callId !== callInfo.callId || (!current.offerSent && !current.answerSent)) {
        localIceQueueRef.current.push({ peerId: callInfo.peerId, payload });
      } else {
        sendSignal(callInfo.peerId, payload).catch(err => console.warn('Vyro call ICE send failed:', err));
      }
    };
    peer.ontrack = event => {
      const stream = remoteStreamRef.current || new MediaStream();
      if (event.streams?.[0]) {
        remoteStreamRef.current = event.streams[0];
      } else if (!stream.getTracks().some(track => track.id === event.track.id)) {
        stream.addTrack(event.track);
        remoteStreamRef.current = stream;
      }
      updateCall({ remoteStream: remoteStreamRef.current });
    };
    peer.onconnectionstatechange = () => {
      if (peerRef.current !== peer) return;
      if (peer.connectionState === 'connected') {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
        updateCall({ status: 'active' });
      } else if (peer.connectionState === 'disconnected') {
        updateCall({ status: 'reconnecting' });
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          if (peerRef.current === peer && peer.connectionState !== 'connected') clearCall('اتصال تماس قطع شد. دوباره تلاش کن.');
        }, 15000);
      } else if (peer.connectionState === 'failed') {
        clearCall('اتصال مستقیم برقرار نشد. اگر شبکه محدودیت NAT دارد، تنظیم TURN لازم است.');
      }
    };
    return peer;
  }, [clearCall, sendSignal, updateCall]);

  const startCall = useCallback(async (conversationId, peerName, kind = 'audio') => {
    setError('');
    if (!enabled || !supabase || !userId) { setError('برای تماس باید وارد حساب آنلاین وایرو شوی.'); return; }
    if (callRef.current) { setError('در حال حاضر یک تماس فعال یا در انتظار پاسخ داری.'); return; }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setError('تماس در این مرورگر در دسترس نیست؛ از نسخهٔ HTTPS و مرورگر به‌روز استفاده کن.');
      return;
    }
    try {
      const { data: members, error: membersError } = await supabase.from('conversation_members')
        .select('user_id').eq('conversation_id', conversationId);
      if (membersError) throw membersError;
      const peerId = (members || []).map(row => row.user_id).find(id => id !== userId);
      if (!peerId) throw new Error('مخاطب این گفت‌وگوی خصوصی پیدا نشد.');
      const callId = makeId();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
      localStreamRef.current = stream;
      const info = { callId, conversationId, peerId, peerName: peerName || 'مخاطب', kind, status: 'calling', localStream: stream, remoteStream: null, muted: false, cameraOff: false, incoming: false };
      callRef.current = info;
      setCall(info);
      const peer = createPeer(info);
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendSignal(peerId, { signalType: 'offer', conversationId, callId, kind, sdp: peer.localDescription });
      updateCall({ offerSent: true });
      await flushLocalIce();
      timeoutRef.current = setTimeout(() => {
        if (callRef.current?.callId === callId && callRef.current.status !== 'active') {
          sendSignal(peerId, { signalType: 'cancel', conversationId, callId }).catch(() => {});
          clearCall('پاسخی دریافت نشد؛ تماس پایان یافت.');
        }
      }, 45000);
    } catch (err) {
      clearCall(mediaError(err));
    }
  }, [clearCall, createPeer, enabled, flushLocalIce, sendSignal, supabase, updateCall, userId]);

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    if (!current?.incoming || !current.offer) return;
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: current.kind === 'video' });
      localStreamRef.current = stream;
      updateCall({ status: 'connecting', localStream: stream });
      const peer = createPeer(current);
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      await peer.setRemoteDescription(current.offer);
      await flushPendingIce();
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal(current.peerId, {
        signalType: 'answer', conversationId: current.conversationId,
        callId: current.callId, sdp: peer.localDescription
      });
      updateCall({ answerSent: true });
      await flushLocalIce();
      timeoutRef.current = setTimeout(() => {
        if (peerRef.current && peerRef.current.connectionState !== 'connected') clearCall('اتصال رسانه برقرار نشد؛ شبکه یا تنظیم TURN را بررسی کن.');
      }, 25000);
    } catch (err) {
      sendSignal(current.peerId, { signalType: 'reject', conversationId: current.conversationId, callId: current.callId }).catch(() => {});
      clearCall(mediaError(err));
    }
  }, [clearCall, createPeer, flushLocalIce, flushPendingIce, sendSignal, updateCall]);

  const declineCall = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      await sendSignal(current.peerId, { signalType: 'reject', conversationId: current.conversationId, callId: current.callId });
    } catch {}
    clearCall();
  }, [clearCall, sendSignal]);

  const hangup = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      await sendSignal(current.peerId, { signalType: 'hangup', conversationId: current.conversationId, callId: current.callId });
    } catch {}
    clearCall();
  }, [clearCall, sendSignal]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !callRef.current?.muted;
    stream.getAudioTracks().forEach(track => { track.enabled = !next; });
    updateCall({ muted: next });
  }, [updateCall]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !callRef.current?.cameraOff;
    stream.getVideoTracks().forEach(track => { track.enabled = !next; });
    updateCall({ cameraOff: next });
  }, [updateCall]);

  signalHandlerRef.current = async payload => {
    if (!payload || payload.to !== userId || payload.from === userId || !payload.callId) return;
    if (payload.signalType === 'offer') {
      if (callRef.current) {
        sendSignal(payload.from, { signalType: 'busy', conversationId: payload.conversationId, callId: payload.callId }).catch(() => {});
        return;
      }
      const info = {
        callId: payload.callId, conversationId: payload.conversationId, peerId: payload.from,
        peerName: 'مخاطب',
        kind: payload.kind === 'video' ? 'video' : 'audio', status: 'incoming',
        localStream: null, remoteStream: null, muted: false, cameraOff: false,
        incoming: true, offer: payload.sdp
      };
      callRef.current = info;
      setCall(info);
      supabase.from('profiles').select('username,display_name,avatar_url')
        .eq('id', payload.from).maybeSingle()
        .then(({ data: profile }) => {
          if (callRef.current?.callId === payload.callId) updateCall({ peerName: profile?.display_name || profile?.username || 'مخاطب' });
        }).catch(() => {});
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        if (callRef.current?.callId === payload.callId && callRef.current.incoming) clearCall();
      }, 45000);
      return;
    }
    const current = callRef.current;
    if (!current || current.callId !== payload.callId || current.peerId !== payload.from) return;
    if (payload.signalType === 'answer') {
      if (!peerRef.current) return;
      try {
        await peerRef.current.setRemoteDescription(payload.sdp);
        await flushPendingIce();
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
        updateCall({ status: 'connecting' });
        timeoutRef.current = setTimeout(() => {
          if (peerRef.current && peerRef.current.connectionState !== 'connected') clearCall('اتصال رسانه برقرار نشد؛ شبکه یا تنظیم TURN را بررسی کن.');
        }, 25000);
      } catch (err) { clearCall('پاسخ تماس معتبر نبود: ' + (err?.message || 'خطای اتصال')); }
    } else if (payload.signalType === 'candidate' && payload.candidate) {
      const candidate = new RTCIceCandidate(payload.candidate);
      if (peerRef.current?.remoteDescription) {
        try { await peerRef.current.addIceCandidate(candidate); } catch (err) { console.warn('Vyro call ICE candidate rejected:', err); }
      } else pendingIceRef.current.push(candidate);
    } else if (payload.signalType === 'reject') {
      clearCall('مخاطب تماس را رد کرد.');
    } else if (payload.signalType === 'busy') {
      clearCall('مخاطب در تماس دیگری است.');
    } else if (payload.signalType === 'cancel' || payload.signalType === 'hangup') {
      clearCall(payload.signalType === 'cancel' ? 'تماس لغو شد.' : '');
    }
  };

  useEffect(() => {
    if (!enabled || !supabase || !userId) return undefined;
    let active = true;
    const channel = supabase.channel('vyro-calls:' + userId, { config: { private: true } })
      .on('broadcast', { event: 'signal' }, ({ payload }) => {
        if (active) signalHandlerRef.current?.(payload);
      })
      .subscribe(status => {
        if (active && ['CHANNEL_ERROR', 'TIMED_OUT'].includes(status)) {
          setError('دریافت تماس‌ها وصل نیست؛ تنظیمات کانال امن Realtime را بررسی کن.');
        }
      });
    incomingChannelRef.current = channel;
    return () => {
      active = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      try { peerRef.current?.close(); } catch {}
      localStreamRef.current?.getTracks?.().forEach(track => track.stop());
      peerRef.current = null;
      localStreamRef.current = null;
      remoteStreamRef.current = null;
      callRef.current = null;
      setCall(null);
      if (incomingChannelRef.current) supabase.removeChannel(incomingChannelRef.current);
      incomingChannelRef.current = null;
      outboundChannelsRef.current.forEach(entry => supabase.removeChannel(entry.channel));
      outboundChannelsRef.current.clear();
    };
  }, [enabled, supabase, userId]);

  return { call, error, clearError: () => setError(''), startCall, acceptCall, declineCall, hangup, toggleMute, toggleCamera };
}

export function ChatCallOverlay({ call, error, onClearError, onAccept, onDecline, onHangup, onToggleMute, onToggleCamera }) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = call?.localStream || null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = call?.remoteStream || null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = call?.remoteStream || null;
  }, [call?.localStream, call?.remoteStream, call?.kind]);

  if (!call && !error) return null;
  const statusText = {
    incoming: 'تماس ورودی',
    calling: 'در حال تماس…',
    connecting: 'در حال برقراری اتصال امن…',
    active: 'تماس برقرار است',
    reconnecting: 'اتصال ناپایدار؛ تلاش برای اتصال دوباره…'
  }[call?.status] || '';
  return <div className="vyro-call-layer" role="dialog" aria-modal="true" aria-label="تماس وایرو">
    {error && !call && <div className="vyro-call-error"><span>{error}</span><button type="button" onClick={onClearError} aria-label="بستن"><X size={17}/></button></div>}
    {call && <section className={'vyro-call-panel '+(call.kind === 'video' ? 'vyro-video-call' : 'vyro-audio-call')}>
      <header className="vyro-call-header"><span className="vyro-call-live-dot"/><span>{call.kind === 'video' ? 'تماس تصویری وایرو' : 'تماس صوتی وایرو'}</span><button type="button" onClick={onHangup} aria-label="پایان تماس"><X size={18}/></button></header>
      {call.kind === 'video' ? <div className="vyro-call-video-stage">
        {call.remoteStream ? <video ref={remoteVideoRef} autoPlay playsInline className="vyro-call-remote-video"/> : <div className="vyro-call-placeholder"><span>{(call.peerName || 'V').slice(0,1).toUpperCase()}</span><b>{call.peerName}</b><small>{statusText}</small></div>}
        {call.localStream && <video ref={localVideoRef} autoPlay muted playsInline className="vyro-call-local-video"/>}
      </div> : <div className="vyro-call-audio-stage"><span className="vyro-call-avatar">{(call.peerName || 'V').slice(0,1).toUpperCase()}</span><h2>{call.peerName}</h2><p>{statusText}</p><audio ref={remoteAudioRef} autoPlay playsInline/></div>}
      {call.status === 'incoming' ? <div className="vyro-call-actions"><button type="button" className="vyro-call-decline" onClick={onDecline}><PhoneOff size={19}/> رد تماس</button><button type="button" className="vyro-call-accept" onClick={onAccept}><Phone size={19}/> پاسخ</button></div> :
        <div className="vyro-call-actions">
          <button type="button" className={call.muted ? 'is-toggled' : ''} onClick={onToggleMute} aria-label={call.muted ? 'فعال‌کردن میکروفون' : 'بی‌صدا کردن میکروفون'}>{call.muted ? <MicOff size={19}/> : <Mic size={19}/>}</button>
          {call.kind === 'video' && <button type="button" className={call.cameraOff ? 'is-toggled' : ''} onClick={onToggleCamera} aria-label={call.cameraOff ? 'فعال‌کردن دوربین' : 'خاموش‌کردن دوربین'}>{call.cameraOff ? <CameraOff size={19}/> : <Camera size={19}/>}</button>}
          <button type="button" className="vyro-call-decline" onClick={onHangup} aria-label="پایان تماس"><PhoneOff size={20}/></button>
        </div>}
    </section>}
  </div>;
}
