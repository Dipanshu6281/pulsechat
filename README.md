# PulseChat

A real-time, invite-only messaging portfolio demo built with React, Node.js, Express, MongoDB and Socket.IO.

## Features
- Username/password registration and login; bcrypt password hashing and expiring JWTs.
- Create private rooms or join via a random invite code.
- Real-time messages, persistent message history (latest 100 on opening a room), typing indicators and per-room online presence.
- Room membership checks on the server, basic HTTP rate limits and message throttling.
- Responsive dark/light interface.

## Local setup
Requires Node.js 20+ and MongoDB. Use fictional accounts and demo messages.

```sh
npm install
cp .env.example .env
```

Set a unique JWT_SECRET (32+ characters) in .env. On macOS, you can generate it with openssl rand -hex 32. Never commit .env. Default MongoDB database: pulsechat. Default server port: 3001.

```sh
npm run build
npm start
```

Open http://127.0.0.1:3001. For development, run npm start and npm run dev in separate terminals (Vite port 5174).

## Try the demo
Create two fictional accounts in separate browser profiles or a normal and private window. Create a room in one account, copy its invite code, join from the other account, and exchange messages. Reload to verify history. No public discovery or unsolicited direct messages.

## Architecture
React UI → Express REST endpoints (authentication and room management) → MongoDB. Socket.IO handles authenticated room joins, messages, typing and presence. Messages are saved before broadcasting. Each room's membership is checked before joining and sending.

REST: POST /api/auth/register, POST /api/auth/login, GET/POST /api/rooms, POST /api/rooms/join. Room routes require a bearer token.
Socket events: join, message, typing; server broadcasts message, presence and typing.

## Tests
npm test runs input-validation unit tests. GitHub Actions runs unit tests, server syntax checks and frontend build.

## Status and limitations
AI-assisted portfolio MVP, not a production messaging service. End-to-end messaging tests, deployment, moderation/reporting, membership removal, invite rotation, retention controls, HTTPS and production security review are pending. Messages are stored in MongoDB and are not end-to-end encrypted. Do not use for sensitive information. Localhost binding is the default.
