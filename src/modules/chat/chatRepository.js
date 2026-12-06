/**
 * VYRO Chat data adapter.
 * Inbox previews are fetched in one RLS-aware query to avoid per-chat requests.
 */
const MESSAGE_SELECT = 'id,conversation_id,sender_id,content,file_url,message_type,created_at,client_message_id';
const SAVED_SELECT = 'id,content,file_url,message_type,source_conversation_id,source_message_id,source_title,metadata,created_at';

export function createChatRepository(client) {
  if (!client) {
    const unavailable = () => { throw new Error('اتصال پایگاه داده در دسترس نیست.'); };
    return { listConversations: unavailable, sendMessage: unavailable, searchMessages: unavailable, saveSelfMessage: unavailable, listSavedItems: unavailable };
  }

  async function signFileUrls(rows, field = 'file_url') {
    const paths = [...new Set((rows || []).map(row => row[field] || '').filter(path => path && !/^https?:\/\//i.test(path)))];
    if (!paths.length) return new Map();
    try {
      const { data, error } = await client.storage.from('chat-files').createSignedUrls(paths, 3600);
      if (error || !data) return new Map();
      return new Map(data.map(item => [item.path, item.signedUrl]).filter(item => item[1]));
    } catch { return new Map(); }
  }

  async function listConversations(userId, currentUsername = '') {
    if (!userId) return [];
    const [{ data: memberRows, error: memberError }, { data: ownedRows, error: ownedError }] = await Promise.all([
      client.from('conversation_members').select('conversation_id').eq('user_id', userId),
      client.from('conversations').select('id,type,title,created_at,created_by').eq('created_by', userId).order('created_at', { ascending: false })
    ]);
    if (memberError) throw new Error('فهرست عضویت چت‌ها بارگذاری نشد: ' + memberError.message);
    if (ownedError) throw new Error('گفت‌وگوهای ساخته‌شده توسط حساب تو بارگذاری نشدند: ' + ownedError.message);

    const memberIds = [...new Set((memberRows || []).map(row => row.conversation_id).filter(Boolean))];
    const owned = ownedRows || [];
    const memberSet = new Set(memberIds);
    const missingOwned = owned.filter(row => !memberSet.has(row.id));
    if (missingOwned.length) {
      const { error } = await client.from('conversation_members').insert(
        missingOwned.map(row => ({ conversation_id: row.id, user_id: userId }))
      );
      if (error) console.warn('Could not restore creator membership:', error.message);
    }

    const ids = [...new Set([...memberIds, ...owned.map(row => row.id)])];
    if (!ids.length) return [];
    const [{ data: conversations, error: conversationsError }, { data: memberDetails, error: membersError }] = await Promise.all([
      client.from('conversations').select('id,type,title,created_at,created_by').in('id', ids),
      client.from('conversation_members').select('conversation_id,user_id').in('conversation_id', ids)
    ]);
    if (conversationsError) throw new Error('گفت‌وگوهای قبلی دریافت نشدند: ' + conversationsError.message);
    if (membersError) throw new Error('اعضای گفتگو دریافت نشدند: ' + membersError.message);

    // A single RLS-aware RPC returns only the newest message in each chat.
    // This avoids both a global message LIMIT and one network request per chat.
    const { data: latestRows, error: latestError } = await client.rpc('vyro_chat_latest_messages');
    if (latestError) console.warn('Latest chat previews are temporarily unavailable:', latestError.message);
    const rows = latestError ? [] : (latestRows || []);
    const latestByConversation = new Map(rows.map(message => [message.conversation_id, message]));
    const participants = memberDetails || [];
    const otherMemberByConversation = new Map();
    for (const member of participants) {
      if (member.user_id !== userId && !otherMemberByConversation.has(member.conversation_id)) {
        otherMemberByConversation.set(member.conversation_id, member);
      }
    }
    const profileIds = [...new Set(participants.map(row => row.user_id).filter(Boolean))];
    let profilesById = new Map();
    if (profileIds.length) {
      const { data: profileRows, error: profilesError } = await client.from('profiles')
        .select('id,username,display_name,avatar_url,role,is_verified')
        .in('id', profileIds);
      if (!profilesError) profilesById = new Map((profileRows || []).map(profile => [profile.id, profile]));
      else console.warn('Chat participant profiles are temporarily unavailable:', profilesError.message);
    }

    let unreadRows = [];
    try {
      const { data, error } = await client.rpc('vyro_chat_unread_counts');
      if (!error) unreadRows = data || [];
      else console.warn('Unread counts are temporarily unavailable:', error.message);
    } catch {}
    const unreadCounts = new Map(unreadRows.map(row => [row.conversation_id, Number(row.unread_count) || 0]));
    const signedByPath = await signFileUrls(rows);

    const mapped = (conversations || []).map(conversation => {
      const latest = latestByConversation.get(conversation.id) || null;
      const rawUrl = latest?.file_url || '';
      const type = latest?.message_type || 'text';
      const lastMessage = latest ? {
        id: latest.id,
        sender_id: latest.sender_id,
        client_message_id: latest.client_message_id || null,
        from: latest.sender_id === userId ? 'me' : 'them',
        text: latest.content || '',
        file_url: rawUrl && !/^https?:\/\//i.test(rawUrl) ? (signedByPath.get(rawUrl) || '') : rawUrl,
        file_path: rawUrl,
        message_type: type,
        created_at: latest.created_at,
        time: new Date(latest.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
      } : null;
      const otherRow = otherMemberByConversation.get(conversation.id) || null;
      const other = otherRow ? profilesById.get(otherRow.user_id) : null;
      const titleParts = (conversation.title || '').split('|');
      const fallbackName = conversation.type === 'private' && titleParts.length > 1
        ? (titleParts.find(part => part.toLowerCase() !== String(currentUsername).toLowerCase()) || titleParts[0])
        : (conversation.title || 'گفت‌وگو');
      const displayName = conversation.type === 'private'
        ? (other?.username || other?.display_name || fallbackName)
        : (conversation.title || 'گفت‌وگو');
      const lastPreview = lastMessage?.text || (type === 'image' ? '📷 تصویر' : type === 'video' || type === 'video_note' ? '🎬 ویدئو' : type === 'audio' || type === 'voice' ? '🎙 پیام صوتی' : type === 'file' ? '📎 فایل' : type === 'sticker' ? '✨ استیکر' : 'گفت‌وگوی تازه');
      return {
        id: conversation.id,
        createdAt: conversation.created_at,
        lastMessageAt: latest?.created_at || conversation.created_at,
        type: conversation.type === 'private' ? 'direct' : conversation.type,
        createdBy: conversation.created_by,
        name: displayName,
        handle: conversation.type === 'private' ? '@' + displayName : '',
        avatar_url: other?.avatar_url || '',
        avatar: (displayName || 'V').slice(0, 1).toUpperCase(),
        role: other?.role || 'user',
        is_verified: other?.is_verified === true,
        last: lastPreview,
        time: lastMessage?.time || '',
        unread: unreadCounts.get(conversation.id) || 0,
        messages: lastMessage ? [lastMessage] : []
      };
    });
    return mapped.sort((a,b)=>(new Date(b.lastMessageAt||b.createdAt||0).getTime()||0)-(new Date(a.lastMessageAt||a.createdAt||0).getTime()||0));
  }

  async function sendMessage({ conversationId, senderId, content = '', fileUrl = null, messageType = 'text', clientMessageId = null }) {
    if (!conversationId || !senderId) throw new Error('گفت‌وگو یا فرستنده مشخص نیست.');
    const payload = { conversation_id: conversationId, sender_id: senderId, content: content || null, file_url: fileUrl, message_type: messageType };
    if (clientMessageId) payload.client_message_id = clientMessageId;
    const { data, error } = await client.from('messages').insert(payload)
      .select('id,created_at,client_message_id').single();
    if (!error) return data;
    // A timed-out request may have reached Postgres. Resolve retries by their
    // stable client id instead of creating a duplicate message.
    if (clientMessageId && error.code === '23505') {
      const { data: existing, error: lookupError } = await client.from('messages')
        .select('id,created_at,client_message_id')
        .eq('sender_id', senderId).eq('client_message_id', clientMessageId).maybeSingle();
      if (!lookupError && existing) return existing;
    }
    throw error;
  }

  async function searchMessages({ conversationId, query, limit = 100 }) {
    const term = String(query || '').trim();
    if (!conversationId || !term) return [];
    const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 100));
    const { data, error } = await client.from('messages')
      .select(MESSAGE_SELECT)
      .eq('conversation_id', conversationId)
      .ilike('content', '%' + term + '%')
      .order('created_at', { ascending: false })
      .limit(safeLimit);
    if (error) throw error;
    return data || [];
  }

  async function saveSelfMessage({ userId, content }) {
    if (!userId || !String(content || '').trim()) throw new Error('متن پیام خالی است.');
    const { data, error } = await client.from('saved_message_items')
      .insert({ user_id: userId, content: String(content).trim(), message_type: 'text', metadata: { origin: 'self-chat' } })
      .select(SAVED_SELECT).single();
    if (error) throw error;
    return data;
  }

  async function listSavedItems(userId, limit = 300) {
    if (!userId) return [];
    const { data, error } = await client.from('saved_message_items')
      .select(SAVED_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    const rows = data || [];
    const signedByPath = await signFileUrls(rows);
    return rows.map(item => {
      const rawUrl = item.file_url || '';
      return { ...item, file_path: rawUrl, file_url: rawUrl && !/^https?:\/\//i.test(rawUrl) ? (signedByPath.get(rawUrl) || '') : rawUrl };
    });
  }

  return { listConversations, sendMessage, searchMessages, saveSelfMessage, listSavedItems };
}

export default createChatRepository;
