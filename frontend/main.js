import './style.css';

const $ = selector => document.querySelector(selector);
const socketUrl = (location.protocol === 'https:' ? 'wss://' : 'ws://') +
  (location.port === '5174' ? location.hostname + ':4102' : location.host) + '/live';
let socket, user, retryTimer;
let attempts = 0, stopped = false, ready = false;
let sent = 0, received = 0, connections = 0;
let name = sessionStorage.getItem('relay-name') || 'Guest ' + Math.floor(1000 + Math.random() * 9000);

$('#app').innerHTML = `
<div class="workspace">
  <aside class="sidebar" aria-label="Room and members">
    <a class="brand" href="/" aria-label="Relay home"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>relay<span class="brand-period">.</span></a>
    <div class="workspace-label"><span class="workspace-icon">R</span><div>Personal workspace<small>Local chat session</small></div></div>
    <div class="nav-label">YOUR ROOM</div>
    <a href="#message" class="room-link" aria-current="page"><span class="hash">#</span>Common room<span class="room-live" title="Public room"></span></a>
    <div class="members-heading"><span class="nav-label">IN THE ROOM</span><span id="member-count">0</span></div>
    <ul id="members" class="members" aria-label="Connected members"></ul>
    <div class="sidebar-bottom">
      <div class="session-note"><span class="small-orbit" aria-hidden="true"></span><p>A little space to connect.<small>Messages are kept for this server session.</small></p></div>
      <button class="profile" id="edit-profile" aria-label="Edit your display name"><span class="avatar" id="profile-avatar"></span><span class="profile-copy"><strong id="profile-name"></strong><small>Your display name</small></span><span aria-hidden="true">&#9998;</span></button>
    </div>
  </aside>

  <main class="conversation">
    <header class="room-header">
      <div class="room-title"><span class="room-symbol" aria-hidden="true">#</span><div><h1>Common room</h1><p>A shared space for live conversation</p></div></div>
      <div class="header-actions"><button class="tool-button" id="toggle-inspector" aria-label="Live activity" aria-controls="inspector" aria-expanded="false"><span class="signal-icon" aria-hidden="true"><i></i><i></i><i></i></span><span>Live activity</span></button><a class="new-tab" href="/" target="_blank" rel="noopener" aria-label="Open second chat tab"><span>Open second tab</span><span aria-hidden="true">&#8599;</span></a></div>
    </header>
    <div class="room-status"><span class="connection-status"><span id="connection-dot" class="status-dot"></span><span id="connection">Connecting</span></span><span class="status-divider"></span><span id="presence">Joining the room</span><span class="protocol">WebSocket / live</span></div>
    <div class="chat-scroll" id="chat-scroll">
      <div class="conversation-start"><span class="room-emblem" aria-hidden="true">#</span><p>THE START OF SOMETHING</p><h2>Make yourself at home.</h2><div>This is the common room. Everyone connected<br class="desktop-break"> can join the conversation.</div></div>
      <div class="date-divider"><span id="today"></span></div>
      <div id="chat" class="chat" role="log" aria-label="Chat messages"></div>
    </div>
    <div class="composer-area">
      <p id="notice" role="status" hidden></p>
      <form id="compose" class="composer">
        <label for="message" class="sr-only">Message Common room</label>
        <textarea id="message" rows="2" placeholder="Message Common room..." maxlength="1000" required></textarea>
        <div class="composer-toolbar"><span class="composer-identity"><span class="tiny-avatar" id="composer-avatar"></span><span id="composer-name"></span></span><span id="character-count" hidden></span><button id="send" class="send-button" disabled>Send<span aria-hidden="true">&#8593;</span></button></div>
      </form>
      <div class="composer-footnote"><span><kbd>Enter</kbd> to send <span class="footnote-separator">&middot;</span> <kbd>Shift + Enter</kbd> for a new line</span><span class="broadcast-hint"><span class="mini-check">&#10003;</span> Server-confirmed messages</span></div>
    </div>
  </main>

  <aside id="inspector" class="inspector" aria-label="WebSocket activity" hidden>
    <div class="inspector-header"><div><span class="inspector-kicker">UNDER THE HOOD</span><h2>Live activity<span class="inspector-dot"></span></h2></div><button id="close-inspector" class="icon-button" aria-label="Close live activity">&times;</button></div>
    <div class="socket-address"><span>WEBSOCKET ENDPOINT</span><code id="endpoint"></code></div>
    <div class="metrics"><div><strong id="sent">0</strong><span>&#8593; Sent</span></div><div><strong id="received">0</strong><span>&#8595; Received</span></div><div><strong id="connections">0</strong><span>Connections</span></div></div>
    <div class="inspector-controls"><button id="ping" disabled>Ping server<span>&#8644;</span></button><button id="reconnect" disabled>Reconnect<span>&#8635;</span></button></div>
    <p id="socket-notice" class="socket-notice" role="status">Waiting for the connection.</p>
    <div class="frame-heading"><h3>Frame stream</h3><button id="clear">Clear</button></div>
    <div id="frames" class="frames" tabindex="0" aria-label="WebSocket frames"></div>
    <details class="flow-help"><summary>Follow a message<span aria-hidden="true">+</span></summary><div class="flow-route">This tab <span>&#8594;</span> Server <span>&#8594;</span> Every tab</div><p>Sending a message produces an outgoing chat frame. The server broadcasts it back to every connected tab.</p><p>Inspect the same frames in DevTools under Network, WS, live, Messages.</p></details>
  </aside>
</div>
<dialog id="profile-dialog" aria-labelledby="profile-title">
  <form id="identity"><div class="dialog-heading"><h2 id="profile-title">Make it your name.</h2><button type="button" id="cancel-profile" class="icon-button" aria-label="Close profile editor">&times;</button></div><p>Let everyone in the room know who you are.</p><label for="name">Display name</label><input id="name" maxlength="24" required autocomplete="nickname"><button class="save-button" id="rename" disabled>Save name <span>&#8594;</span></button></form>
</dialog>`;

$('#name').value = name;
$('#endpoint').textContent = socketUrl;
$('#today').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

function initials(value) {
  return value.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}
function avatarColor(value) {
  return [...value].reduce((total, char) => total + char.charCodeAt(0), 0) % 5;
}
function updateIdentity() {
  $('#profile-name').textContent = name;
  $('#profile-avatar').textContent = initials(name);
  $('#composer-avatar').textContent = initials(name);
  $('#composer-name').textContent = name;
}
function showNotice(text) {
  $('#notice').textContent = text;
  $('#notice').hidden = !text;
}
function log(direction, data) {
  $('#frames .no-frames')?.remove();
  const row = document.createElement('details');
  row.className = 'frame frame-' + direction.toLowerCase();
  const summary = document.createElement('summary');
  const badge = document.createElement('span');
  badge.className = 'frame-direction';
  badge.textContent = direction === 'OUT' ? '\u2191 OUT' : direction === 'IN' ? '\u2193 IN' : direction;
  const type = document.createElement('strong');
  type.textContent = data.type || (direction === 'OPEN' ? 'Connection opened' : data);
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString([], { hour12: false });
  summary.append(badge, type, time);
  const payload = document.createElement('pre');
  payload.textContent = typeof data === 'object' ? JSON.stringify(data, null, 2) : data;
  row.append(summary, payload);
  $('#frames').prepend(row);
  if ($('#frames').children.length > 100) $('#frames').lastChild.remove();
}
function send(frame) {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(frame));
  $('#sent').textContent = ++sent;
  log('OUT', frame);
  return true;
}
function updateComposer() {
  $('#send').disabled = !ready || !$('#message').value.trim();
  $('#character-count').textContent = $('#message').value.length + '/1000';
  $('#character-count').hidden = $('#message').value.length < 800;
}
function setReady(value) {
  ready = value;
  for (const id of ['rename', 'ping', 'reconnect']) $('#' + id).disabled = !ready;
  $('#connection-dot').classList.toggle('online', ready);
  updateComposer();
}
function renderMembers(users) {
  $('#members').replaceChildren();
  $('#member-count').textContent = users.length;
  $('#presence').textContent = users.length + (users.length === 1 ? ' person here' : ' people here');
  for (const person of users) {
    const item = document.createElement('li');
    const avatar = document.createElement('span');
    avatar.className = 'avatar tone-' + avatarColor(person.name);
    avatar.textContent = initials(person.name);
    const label = document.createElement('span');
    label.className = 'member-name';
    label.textContent = person.name;
    const suffix = document.createElement('small');
    suffix.textContent = person.id === user?.id ? 'you' : '';
    item.append(avatar, label, suffix);
    $('#members').append(item);
  }
}
function renderMessage(message, scroll = true) {
  $('#chat .empty')?.remove();
  const viewport = $('#chat-scroll');
  const nearBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 100;
  const own = message.user.id === user?.id;
  const item = document.createElement('article');
  item.className = 'message' + (own ? ' own' : '');
  const avatar = document.createElement('span');
  avatar.className = 'avatar tone-' + avatarColor(message.user.name);
  avatar.textContent = initials(message.user.name);
  avatar.setAttribute('aria-hidden', 'true');
  const content = document.createElement('div');
  content.className = 'message-content';
  const meta = document.createElement('div');
  meta.className = 'message-meta';
  const author = document.createElement('strong');
  author.textContent = message.user.name;
  const time = document.createElement('time');
  time.dateTime = new Date(message.at).toISOString();
  time.title = new Date(message.at).toLocaleString();
  time.textContent = new Date(message.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  meta.append(author, time);
  const body = document.createElement('p');
  body.className = 'message-body';
  body.textContent = message.text;
  content.append(meta, body);
  if (own) {
    const receipt = document.createElement('small');
    receipt.className = 'message-receipt';
    receipt.textContent = '\u2713 Broadcast by server';
    content.append(receipt);
  }
  item.append(avatar, content);
  $('#chat').append(item);
  if ($('#chat').children.length > 100) $('#chat').firstChild.remove();
  if (scroll && (nearBottom || own)) viewport.scrollTop = viewport.scrollHeight;
}
function renderEmpty() {
  const empty = document.createElement('div');
  empty.className = 'empty';
  const heading = document.createElement('h3');
  heading.textContent = 'Be the first to say hello.';
  const copy = document.createElement('p');
  copy.textContent = 'Open another tab to try a conversation with yourself.';
  const link = document.createElement('a');
  link.href = '/';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'Open a second tab \u2197';
  empty.append(heading, copy, link);
  $('#chat').append(empty);
}
function connect() {
  setReady(false);
  $('#connection').textContent = attempts ? 'Reconnecting' : 'Connecting';
  socket = new WebSocket(socketUrl);
  socket.onopen = () => {
    $('#connections').textContent = ++connections;
    log('OPEN', socketUrl);
    send({ type: 'join', name });
  };
  socket.onmessage = event => {
    const frame = JSON.parse(event.data);
    $('#received').textContent = ++received;
    log('IN', frame);
    if (frame.type === 'welcome') {
      user = frame.user;
      name = user.name;
      sessionStorage.setItem('relay-name', name);
      updateIdentity();
      attempts = 0;
      setReady(true);
      $('#connection').textContent = 'Connected';
      $('#socket-notice').textContent = 'Socket open. Listening for frames.';
      showNotice('');
      $('#profile-dialog').close();
      $('#chat').replaceChildren();
      for (const message of frame.messages) renderMessage(message, false);
      if (!frame.messages.length) renderEmpty();
      $('#chat-scroll').scrollTop = $('#chat-scroll').scrollHeight;
    } else if (frame.type === 'chat') {
      renderMessage(frame.message);
    } else if (frame.type === 'presence') {
      renderMembers(frame.users);
    } else if (frame.type === 'pong') {
      $('#socket-notice').textContent = 'Pong received at ' + new Date().toLocaleTimeString() + '.';
    } else if (frame.type === 'error') {
      showNotice(frame.message);
    }
  };
  socket.onclose = event => {
    setReady(false);
    if (stopped) return;
    const delay = Math.min(1000 * 2 ** attempts++, 10000);
    $('#connection').textContent = 'Reconnecting';
    $('#presence').textContent = 'Waiting to rejoin';
    $('#members').replaceChildren();
    $('#member-count').textContent = '\u2014';
    showNotice('Connection lost. Rejoining in ' + delay / 1000 + ' seconds. Your draft is saved here.');
    $('#socket-notice').textContent = 'Socket closed. Reconnecting automatically.';
    log('CLOSE', String(event.code));
    retryTimer = setTimeout(connect, delay);
  };
  socket.onerror = () => log('ERROR', 'Connection failed');
}
function setInspector(open) {
  $('#inspector').hidden = !open;
  $('.workspace').classList.toggle('with-inspector', open);
  $('#toggle-inspector').setAttribute('aria-expanded', String(open));
}
$('#toggle-inspector').onclick = () => setInspector($('#inspector').hidden);
$('#close-inspector').onclick = () => { setInspector(false); $('#toggle-inspector').focus(); };
$('#edit-profile').onclick = () => {
  $('#name').value = name;
  $('#profile-dialog').showModal();
  $('#name').select();
};
$('#cancel-profile').onclick = () => $('#profile-dialog').close();
$('#identity').onsubmit = event => {
  event.preventDefault();
  const nextName = $('#name').value.trim();
  if (nextName) send({ type: 'join', name: nextName });
};
$('#message').oninput = updateComposer;
$('#message').onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    $('#compose').requestSubmit();
  }
};
$('#compose').onsubmit = event => {
  event.preventDefault();
  const text = $('#message').value.trim();
  if (text && ready && send({ type: 'chat', text })) {
    $('#message').value = '';
    updateComposer();
    $('#message').focus();
  }
};
$('#ping').onclick = () => send({ type: 'ping' });
$('#reconnect').onclick = () => { if (send({ type: 'disconnect' })) setReady(false); };
$('#clear').onclick = () => {
  $('#frames').replaceChildren();
  const empty = document.createElement('p');
  empty.className = 'no-frames';
  empty.textContent = 'Log cleared. New frames will appear here.';
  $('#frames').append(empty);
};
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#inspector').hidden) setInspector(false);
});
window.addEventListener('pagehide', () => { stopped = true; clearTimeout(retryTimer); socket?.close(); });
window.addEventListener('pageshow', event => { if (event.persisted) { stopped = false; connect(); } });
updateIdentity();
connect();
