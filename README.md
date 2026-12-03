# IPL Auction Simulator — Franchise Arena 3D

A real-time multiplayer, 3D browser-based IPL Franchise Auction Simulator built without Firebase.

## Architecture & Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Zustand
- **3D Engine**: Three.js, React Three Fiber, Drei, Postprocessing (Bloom & Vignette)
- **Multiplayer Backend**: Node.js, Express, Socket.IO, Zod validation
- **Database**: SQLite via Prisma ORM (`engineType = "client"` + built-in `node:sqlite` driver adapter for native `win32 arm64` and `x64` compatibility)
- **Authentication**: Local server-side `scrypt` password hashing + HMAC-SHA256 hashed HTTP-only session cookies + SQLite `Session` persistence
- **Audio & Voice**: Event-queued Web Speech API Auctioneer (English / Hindi), procedural Web Audio SFX/ambience, and modular WebRTC peer-to-peer voice signaling

## Quick Start (Local Development)
1. Install dependencies (one-time, already installed if cloned locally):
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
2. Push Prisma SQLite schema & seed verified IPL players:
   ```bash
   npm run prisma:push
   npm run prisma:seed
   ```
3. Start both backend (`http://localhost:4000`) and frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173` in two separate browsers or incognito windows to play multiplayer!

## Production Build & Tests
- **Full Typecheck & Production Build**: `npm run build`
- **Rules & AI Unit Tests**: `npm run test:engine`
- **2-Client Multiplayer E2E Test** (with server running on port 4000):
  `npm --prefix server exec tsx src/tests/multiplayerE2E.ts`

## Verified Documentation
- [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md)
- [ASSETS_AND_LICENSES.md](./ASSETS_AND_LICENSES.md)
