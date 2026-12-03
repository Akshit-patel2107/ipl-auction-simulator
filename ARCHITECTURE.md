# IPL Auction Simulator — System Architecture

## 1. Directory Structure
```
ipl-auction-game/
├── client/                  # React + Vite + TypeScript + R3F + Tailwind + Zustand
│   ├── src/
│   │   ├── components/      # Auth, Lobby, HUD, Scouting, Squad, Chat, Settings
│   │   ├── three/           # 3D Venue, Stage, LED Screens, Tables, Characters, Cameras
│   │   ├── audio/           # Auctioneer TTS queue + Web Audio synthesizer/ambience
│   │   ├── store/           # Zustand stores (auth, room, auction, ui, audio, graphics)
│   │   ├── network/         # REST API client + Socket.IO typed client
│   │   └── data/            # Franchise identities & visual assets metadata
├── server/                  # Node.js + Express + Socket.IO + Prisma + SQLite
│   ├── prisma/
│   │   └── schema.prisma    # Users, Sessions, Rooms, Participants, Players, Bids, Squads
│   ├── src/
│   │   ├── auth/            # scrypt hashing, HTTP-only cookie sessions, middleware
│   │   ├── auction/         # Authoritative StateMachine, RulesEngine, BidProcessor, AI
│   │   ├── socket/          # Socket.IO handlers, rate limiting, WebRTC signaling
│   │   ├── data/            # Verified IPL franchise & player datasets
│   │   └── routes/          # REST API routes (auth, rooms, players, auctions)
├── shared/                  # Shared TypeScript types, events, and franchise constants
├── DEVELOPMENT_PLAN.md
├── ARCHITECTURE.md
├── DEVELOPMENT_STATUS.md
└── ASSETS_AND_LICENSES.md
```

## 2. Authoritative Server & Concurrency Model
- **Single Source of Truth**: Server holds canonical room and auction state in memory backed by SQLite/Prisma persistence on every state transition (room creation, join, franchise pick, start, bid accepted, player sold/unsold, auction complete).
- **Serialized Bid Queue**: Each active room has a FIFO promise/lock queue (`roomBidQueues`). Incoming bids (`BID_SUBMITTED`) from humans or AI are stamped with `serverTime` and `clientBidId` and processed sequentially one at a time, eliminating double-sales and race conditions.
- **Idempotency**: Duplicate `clientBidId` within a lot returns the cached result without re-applying.
- **Server-Authoritative Timer**: Server ticks at 250ms intervals using monotonic `Date.now()` deadlines, emitting `TIMER_UPDATED` and transitioning cleanly into `GOING_ONCE` -> `GOING_TWICE` -> `SOLD`/`UNSOLD`.

## 3. Database Schema (SQLite + Prisma)
- `User`: id, username, email, passwordHash, displayName, preferredFranchise, createdAt
- `Session`: id, tokenHash, userId, expiresAt, createdAt
- `Player`: id, externalSlug, fullName, nationality, isOverseas, ageAtAuction, role, battingStyle, bowlingStyle, category, season, basePriceLakhs, statsJson, recentStatsJson, auctionHistoryJson, previousTeamsJson, dataSource, imageUrl
- `Room`: id, code, name, hostUserId, isPrivate, passwordHash, status, configJson, createdAt, updatedAt
- `RoomParticipant`: id, roomId, userId, franchiseId, isReady, isAI, isConnected, isSpectator, socketId, joinedAt
- `AuctionState`: id, roomId, phase, currentLotIndex, currentPlayerId, currentBidLakhs, highestBidderFranchiseId, bidSequence, lotStartedAt, lotEndsAt, pausedRemainingMs, unsoldQueueJson
- `FranchiseState`: id, roomId, franchiseId, isAI, aiPersonality, startingPurseLakhs, remainingPurseLakhs, spentLakhs, squadCount, overseasCount
- `BidRecord`: id, roomId, playerId, franchiseId, userId, amountLakhs, sequenceNumber, clientBidId, serverTimestamp
- `PurchasedPlayer`: id, roomId, playerId, franchiseId, soldPriceLakhs, lotNumber, purchasedAt
- `ChatMessage`: id, roomId, userId, username, franchiseId, content, createdAt

## 4. Multiplayer Socket.IO Event Contract
- Client -> Server:
  - `ROOM_JOIN`, `ROOM_LEAVE`, `FRANCHISE_SELECT`, `PLAYER_READY`, `AUCTION_START`, `AUCTION_PAUSE`, `AUCTION_RESUME`, `BID_SUBMITTED`, `CHAT_MESSAGE`, `WEBRTC_SIGNAL`
- Server -> Client:
  - `ROOM_STATE`, `ROOM_JOINED`, `ROOM_LEFT`, `PLAYER_READY`, `FRANCHISE_SELECTED`, `AUCTION_STARTING`, `AUCTION_STARTED`, `PLAYER_INTRODUCED`, `BID_ACCEPTED`, `BID_REJECTED`, `BID_UPDATED`, `TIMER_UPDATED`, `PLAYER_SOLD`, `PLAYER_UNSOLD`, `PURSE_UPDATED`, `SQUAD_UPDATED`, `AUCTION_PAUSED`, `AUCTION_RESUMED`, `AUCTION_COMPLETED`, `PLAYER_RECONNECTED`, `PLAYER_DISCONNECTED`, `CHAT_MESSAGE`, `WEBRTC_SIGNAL`
