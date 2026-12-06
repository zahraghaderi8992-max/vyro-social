import test from 'node:test';
import assert from 'node:assert/strict';
import { getVyroIceServers, resolveVyroIceServers } from '../src/modules/chat/chatCallConfig.js';

test('call ICE configuration includes public STUN servers by default', () => {
  const servers = getVyroIceServers();
  assert.equal(servers.length, 1);
  assert.deepEqual(servers[0].urls, ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']);
});

test('TURN credentials returned by the authenticated function are added to ICE configuration', async () => {
  const supabase = { functions: { invoke: async name => ({
    data: { urls: ['turn:turn.example.com:3478'], username: 'expiry:user', credential: 'ephemeral-password' },
    error: null
  }) } };
  const servers = await resolveVyroIceServers(supabase);
  assert.equal(servers.length, 2);
  assert.deepEqual(servers[1], {
    urls: ['turn:turn.example.com:3478'],
    username: 'expiry:user',
    credential: 'ephemeral-password'
  });
});

test('call configuration safely falls back to STUN if TURN credentials are not configured', async () => {
  const supabase = { functions: { invoke: async () => ({ data: null, error: { message: 'not configured' } }) } };
  const servers = await resolveVyroIceServers(supabase);
  assert.equal(servers.length, 1);
});

test('call configuration works without a Supabase functions client', async () => {
  assert.equal((await resolveVyroIceServers(null)).length, 1);
});
