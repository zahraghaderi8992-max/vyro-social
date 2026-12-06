const DEFAULT_ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export function getVyroIceServers() {
  return DEFAULT_ICE_SERVERS.map(server => ({ ...server, urls: [...server.urls] }));
}

export async function resolveVyroIceServers(supabase) {
  const servers = getVyroIceServers();
  if (!supabase?.functions?.invoke) return servers;
  try {
    const { data, error } = await supabase.functions.invoke('vyro-turn-credentials');
    if (!error && Array.isArray(data?.urls) && data.urls.length && data.username && data.credential) {
      servers.push({ urls: data.urls, username: data.username, credential: data.credential });
    }
  } catch (error) {
    console.warn('Vyro TURN credentials unavailable; using STUN fallback:', error);
  }
  return servers;
}

export default getVyroIceServers;
