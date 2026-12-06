import test from 'node:test';
import assert from 'node:assert/strict';
import { getVyroIceServers } from '../src/modules/chat/chatCallConfig.js';

test('call ICE configuration includes public STUN servers by default', () => {
  const servers = getVyroIceServers({});
  assert.equal(servers.length, 1);
  assert.deepEqual(servers[0].urls, ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']);
});

test('call ICE configuration adds configured TURN endpoints and credentials', () => {
  const servers = getVyroIceServers({
    VITE_TURN_URL: 'turn:turn.example.com:3478, turns:turn.example.com:5349 ',
    VITE_TURN_USERNAME: 'vyro-user',
    VITE_TURN_CREDENTIAL: 'test-secret'
  });
  assert.equal(servers.length, 2);
  assert.deepEqual(servers[1], {
    urls: ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'],
    username: 'vyro-user',
    credential: 'test-secret'
  });
});

test('empty TURN configuration never adds an incomplete TURN entry', () => {
  assert.equal(getVyroIceServers({ VITE_TURN_URL: ' , ' }).length, 1);
});
