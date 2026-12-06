const DEFAULT_ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export function getVyroIceServers(env = {}) {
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

export default getVyroIceServers;
