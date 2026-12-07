import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const root = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
const clients = new Map();
const history = [];
function send(socket, frame) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(frame));
}
function broadcast(frame) {
  for (const socket of clients.keys()) send(socket, frame);
}
function presence() { broadcast({ type: 'presence', users: [...clients.values()] }); }
function receive(socket, raw) {
  let frame;
  try { frame = JSON.parse(raw); }
  catch { return send(socket, { type: 'error', message: 'Send valid JSON.' }); }
  if (!frame || typeof frame !== 'object') return send(socket, { type: 'error', message: 'Expected a message object.' });
  if (frame.type === 'join') {
    const name = typeof frame.name === 'string' ? frame.name.trim() : '';
    if (!name || name.length > 24) return send(socket, { type: 'error', message: 'Use a name between 1 and 24 characters.' });
    const user = { id: clients.get(socket)?.id || randomUUID(), name };
    clients.set(socket, user);
    send(socket, { type: 'welcome', user, messages: history });
    presence();
    return;
  }
  if (!clients.has(socket)) return send(socket, { type: 'error', message: 'Join the room first.' });
  if (frame.type === 'chat') {
    const text = typeof frame.text === 'string' ? frame.text.trim() : '';
    if (!text || text.length > 1000) return send(socket, { type: 'error', message: 'Messages must contain 1 to 1000 characters.' });
    const message = { id: randomUUID(), user: clients.get(socket), text, at: Date.now() };
    history.push(message);
    if (history.length > 100) history.shift();
    broadcast({ type: 'chat', message });
  } else if (frame.type === 'ping') {
    send(socket, { type: 'pong', at: Date.now() });
  } else if (frame.type === 'disconnect') {
    socket.close(4000, 'Reconnect demonstration');
  } else {
    send(socket, { type: 'error', message: 'Unknown message type.' });
  }
}
const server = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, transport: 'websocket', clients: clients.size }));
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(path.resolve(root) + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
    const data = await readFile(file);
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Not found. Run npm run build before npm start.'); }
});
const wss = new WebSocketServer({ server, path: '/live', maxPayload: 8192 });
wss.on('connection', socket => {
  socket.on('message', raw => receive(socket, raw.toString()));
  socket.on('error', () => {});
  socket.on('close', () => { if (clients.delete(socket)) presence(); });
});
const port = Number(process.env.PORT || 4102);
server.listen(port, '127.0.0.1', () => console.log('Relay chat on http://127.0.0.1:' + port));
