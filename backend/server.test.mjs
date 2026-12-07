import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

test('standalone chat broadcasts real frames and restores history', { timeout: 15000 }, async t => {
  const server = spawn(process.execPath, ['backend/server.mjs'], {
    env: { ...process.env, PORT: '4412' }, stdio: 'pipe'
  });
  const sockets = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    const exited = new Promise(resolve => server.once('exit', resolve));
    server.kill();
    await exited;
  });
  async function waitFor(predicate) {
    for (let i = 0; i < 100; i++) {
      const result = predicate();
      if (result) return result;
      await sleep(30);
    }
    throw Error('Expected event did not arrive');
  }
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch('http://127.0.0.1:4412/health')).ok) break; } catch {}
    await sleep(30);
  }
  async function connect(name) {
    const socket = new WebSocket('ws://127.0.0.1:4412/live');
    sockets.push(socket);
    const frames = [];
    let upgrade;
    socket.on('upgrade', response => { upgrade = response.statusCode; });
    socket.on('message', raw => frames.push(JSON.parse(raw)));
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    assert.equal(upgrade, 101);
    socket.send(JSON.stringify({ type: 'join', name }));
    await waitFor(() => frames.find(frame => frame.type === 'welcome'));
    return { socket, frames };
  }
  const alice = await connect('Alice');
  const bob = await connect('Bob');
  await waitFor(() => alice.frames.find(frame => frame.type === 'presence' && frame.users.length === 2));
  alice.socket.send(JSON.stringify({ type: 'chat', text: 'Hello from Alice' }));
  const pushed = await waitFor(() => bob.frames.find(frame => frame.type === 'chat'));
  const echoed = await waitFor(() => alice.frames.find(frame => frame.type === 'chat'));
  assert.equal(pushed.message.text, 'Hello from Alice');
  assert.equal(pushed.message.user.name, 'Alice');
  assert.equal(pushed.message.id, echoed.message.id);
  bob.socket.send(JSON.stringify({ type: 'ping' }));
  await waitFor(() => bob.frames.find(frame => frame.type === 'pong'));
  bob.socket.send('null');
  await waitFor(() => bob.frames.find(frame => frame.type === 'error'));
  const closed = new Promise(resolve => bob.socket.once('close', resolve));
  bob.socket.send(JSON.stringify({ type: 'disconnect' }));
  assert.equal(await closed, 4000);
  await waitFor(() => alice.frames.find(frame => frame.type === 'presence' && frame.users.length === 1));
  const restored = await connect('Bob');
  const welcome = restored.frames.find(frame => frame.type === 'welcome');
  assert.equal(welcome.messages[0].id, pushed.message.id);
  const count = restored.frames.length;
  await sleep(300);
  assert.equal(restored.frames.length, count, 'Idle room has no polling messages');
  const response = await fetch('http://127.0.0.1:4412/');
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Relay/);
});
