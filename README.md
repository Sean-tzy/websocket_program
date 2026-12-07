# Relay WebSocket live chat

A standalone chat program with its own Node.js server.

## Run

Run `npm install`, then `npm run dev`. Open http://127.0.0.1:5174 and click **Open second chat tab**. Give each tab a name, then send a message. Both tabs receive it immediately.

The backend listens on 127.0.0.1:4102. The application has no dependency on another project.

## Verify WebSocket traffic

Open **Live activity** to see actual outgoing and incoming JSON frames. Expand any frame to inspect its payload. A chat message appears only after the server broadcasts it back.

1. Open DevTools, select Network, filter by WS, and reload.
2. Select live. The handshake returns HTTP 101.
3. Open Messages and send a chat message. Both tabs receive the broadcast over their existing sockets.
4. Ping server produces an application-level ping/pong exchange.
5. Reconnect requests server closure with code 4000. The browser reconnects and rejoins with the latest room history.

## Flow

Browser opens /live -> sends join -> server returns welcome and history -> server broadcasts presence.

Browser sends chat -> server validates it and assigns an ID and timestamp -> server broadcasts to every joined client -> browsers render the received message.

Chat messages and presence use WebSocket frames. Reconnection uses exponential backoff. The room retains its latest 100 messages in server memory until restart. This is a local public room without authentication.

## Build and test

Run `npm run build` and `npm test`. Run `npm start` to serve the production app at http://127.0.0.1:4102. PORT overrides the backend port.

Tests launch an isolated chat server and check HTTP 101, two-client broadcasts, validation, presence, ping/pong, and history recovery.
