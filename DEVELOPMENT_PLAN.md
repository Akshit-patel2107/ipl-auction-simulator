# IPL Auction Simulator — Development Plan

## Project Overview
A full-stack, real-time multiplayer, AAA-styled 3D IPL Franchise Auction Simulator running locally with Node.js, Express, Socket.IO, SQLite + Prisma, React, TypeScript, Tailwind CSS, Zustand, Framer Motion, Three.js / React Three Fiber / Drei, Web Audio + SpeechSynthesis, and WebRTC signaling.

**Strict Constraint**: Zero Firebase dependencies. 100% local, self-hosted architecture.

---

## Development Phases

### Phase 1 — Foundation & Documentation (In Progress)
- Create monorepo structure (`client/`, `server/`, `shared/`)
- Author `DEVELOPMENT_PLAN.md`, `ARCHITECTURE.md`, `DEVELOPMENT_STATUS.md`
- Install dependencies for backend and frontend
- Initialize SQLite + Prisma schema and verify build/run loop

### Phase 2 — Accounts & Session Security
- Server-side registration & login with `crypto.scrypt` password hashing
- HTTP-only session cookies + persistent `Session` table in SQLite
- Authentication middleware for HTTP & Socket.IO handshakes
- Profile endpoint, logout, and automatic session restoration

### Phase 3 — Multiplayer Lobby & Rooms
- Create public/private rooms with optional password, configurable rules, AI-fill, difficulty, season mode, speed, timer, voice language
- 6-character alphanumeric room codes + public room browser
- Join/leave room, franchise selection (10 IPL franchises, duplicate prevention)
- Ready/unready toggle, host controls, real-time connection status (`Waiting`, `Ready`, `In Progress`, `Reconnecting`, `Disconnected`)
- Real-time Socket.IO room chat with rate limiting

### Phase 4 — Authoritative Auction Engine & Rules
- Configurable rules engine supporting Official IPL 2025 Mega Auction Rules, IPL 2024 Mini Auction Rules, Historical 2018 Mode, and Custom Mode
- Verified real IPL player dataset (with explicit `null` for unavailable stats — never fabricated)
- Lot progression state machine: `INTRODUCING` -> `BIDDING` -> `GOING_ONCE` -> `GOING_TWICE` -> `SOLD`/`UNSOLD` -> `BREAK` -> `COMPLETED`
- Serialized per-room bid queue, server timestamps, bid sequence numbers, idempotency keys (`clientBidId`), full rule validation

### Phase 5 — AI Franchise Bidders
- 10 distinct franchise AI personalities (CSK, MI, RCB, KKR, RR, SRH, DC, PBKS, GT, LSG)
- Role-aware, budget-aware, overseas-aware, and competition-aware valuation engine
- All AI bids pass through the exact same server validation pipeline as human bids

### Phase 6 — AAA 3D Auction Venue & Characters
- High-detail 3D indoor luxury auction arena (main stage, auctioneer podium, curved giant LED walls, 10 curved franchise seating zones with conference tables, microphones, glowing bid tablets, brass/wood/leather PBR textures, acoustic ceiling trusses, spot/rim lighting)
- 10 distinct fictional franchise representatives + auctioneer with procedural PBR detailing or verified free CC0/MIT GLTF/GLB assets (documented in `ASSETS_AND_LICENSES.md`)
- Event-driven animations (idle breathing, tablet glance, raising paddle/leaning forward on bid, celebratory standing/applause on win, subtle disappointment on outbid)
- 8-camera cinematic direction system (`VENUE_ESTABLISHING`, `AUCTIONEER`, `PLAYER_SCREEN`, `FRANCHISE_ROW`, `BIDDING_FRANCHISE`, `WINNER`, `WIDE_EVENT`, `SOLD_MOMENT`) with smooth damped interpolation
- Graphics quality tiers (`LOW`, `MEDIUM`, `HIGH`, `ULTRA`) with real shadow, DPR, post-processing, and geometry switches

### Phase 7 — Broadcast UI, Audio, Scouting & Squad Dashboard
- Broadcast-grade HUD with restrained gold & deep navy palette, zero clutter
- Player Introduction & SOLD/UNSOLD cinematic overlays
- Event-queued Web Speech API Auctioneer (English / Hindi) + procedural Web Audio sound effects (gavel, bid chime, room ambience, victory sting)
- Scouting modal/panel with verified stats, recent form, game-generated estimated value (clearly labeled), watchlist
- Live Squad Management dashboard with role counts, overseas tracker, and rule-based warnings
- Modular WebRTC voice chat signaling & mute/PTT UI (explicitly verified/documented)

### Phase 8 — Multi-Client QA & Verification
- Test 2+ concurrent browser sessions creating, joining, selecting franchises, bidding, race-condition handling, SOLD/UNSOLD, purse/squad sync, reconnection, AI bidders, and server restart persistence
- Fix all discovered bugs and document final status
