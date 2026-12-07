# Dispatch / WebSocket

A complete, independent Node.js + Vite delivery-tracking application. Node.js 20.19+ or 22.12+ and npm are required. No API keys, database, or sibling app required.

## Install and run

From this folder:

```sh
npm install
npm run dev
```

Open **http://127.0.0.1:5174**. The backend listens at **http://127.0.0.1:4102**. Use 127.0.0.1 rather than localhost for the development URL. Run the other app in another terminal to compare side by side. Ctrl+C stops both processes.

## Production build

```sh
npm run build
npm start
```

Open **http://127.0.0.1:4102**. The backend serves the built frontend and transport on the same origin. `PORT` can override the production port. Both servers bind to loopback for local demos.

## What is real

The frontend opens one persistent native WebSocket to /live. A subscribe command creates an order and returns a snapshot. The Node ws server sends status messages only when its order state changes. There is no fetch, HTTP polling, or client-side simulated status progression. Messages received counts inbound application frames, including snapshots; it excludes the WebSocket handshake, outbound commands, and lifecycle log entries. Simulate disconnect sends a labeled command that makes the server actually close the socket (code 4000). The client reconnects with exponential backoff from 1 to 15 seconds plus 0–250 ms jitter, resubscribes using the previous order ID, and receives the current snapshot. The backend keeps advancing while disconnected. Successful connection resets the backoff. Replay is a command on the existing socket.

The server advances each order every **10 seconds**, through Order Placed → Preparing → Out for Delivery → Arriving Soon → Delivered (40 seconds total). The browser countdown derives from the server-provided ETA timestamp; it is an estimate and never changes delivery status. The route is explicitly illustrative and follows stages, not GPS. Order details, courier identity, rating, address, and price are demo fixtures. Every tab starts its own order; replay affects only that tab. Server memory resets on restart and orders expire after one hour. The activity drawer retains its last 150 entries, while counters remain cumulative. Google Fonts is optional; local font fallbacks work offline.

## Verify the mechanism

Open DevTools → Network → WS → /live → Messages. Watch one socket, an outbound subscribe and inbound snapshot, then only stage pushes during idle time. Open Live activity and press Simulate disconnect: the old socket closes and a new connection restores the order. Stop the backend to observe escalating retry delays, then restart it; a fresh order is created if the old one no longer exists.

```sh
npm test
```

Tests start an isolated backend on port 4202, exercise real transport traffic over a complete 40-second lifecycle, and stop it afterward. They also test reconnection, snapshot recovery, and idle socket silence. `npm run build` checks the frontend production bundle.

## Where this pattern fits

WebSockets are used in chat, live trading, multiplayer games, and delivery tracking where low-latency server events matter. One persistent connection avoids repeated status requests, while production systems must handle connection limits, reconnects, authentication, shared state, and horizontal fan-out.

## Layout

- `backend/server.mjs`: HTTP/static server and WebSocket event transport.
- `backend/order.mjs`: in-memory server-side simulator.
- `backend/server.test.mjs`: real transport integration tests.
- `frontend/`: standalone Vite app, styles, and transport client.
- `dev.mjs`: runs both development processes.

This local demonstration intentionally has no user authentication, payment integration, persistent database, or actual courier location service.
