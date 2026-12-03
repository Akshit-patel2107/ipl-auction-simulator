import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import type { AuctionSnapshot, FranchiseId } from '../../../shared/types.js';

const BASE_URL = process.env.TEST_SERVER_URL || 'http://127.0.0.1:4000';

async function apiJson(
  path: string,
  method: string,
  body?: unknown,
  cookie?: string
): Promise<{ status: number; data: Record<string, unknown>; cookie: string }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie || '';
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data, cookie: nextCookie };
}

function connectSocket(cookie: string): ReturnType<typeof io> {
  return io(BASE_URL, {
    extraHeaders: { Cookie: cookie },
    transports: ['websocket'],
    reconnection: true,
  });
}

function emitAck<T>(socket: ReturnType<typeof io>, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: T) => resolve(res));
  });
}

async function waitFor<T>(
  socket: ReturnType<typeof io>,
  event: string,
  predicate: (data: T) => boolean,
  timeoutMs = 15000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);

    const handler = (data: T) => {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(data);
      }
    };

    socket.on(event, handler);
  });
}

async function run(): Promise<void> {
  const suffix = Date.now().toString().slice(-6);
  const userA = await apiJson('/api/auth/register', 'POST', {
    username: `host_${suffix}`,
    email: `host_${suffix}@test.local`,
    password: 'password123',
    displayName: 'Host Manager',
  });
  assert.equal(userA.status, 201);
  assert.ok(userA.cookie.includes('ipl_auction_session='));

  const userB = await apiJson('/api/auth/register', 'POST', {
    username: `guest_${suffix}`,
    email: `guest_${suffix}@test.local`,
    password: 'password123',
    displayName: 'Guest Manager',
  });
  assert.equal(userB.status, 201);
  assert.ok(userB.cookie.includes('ipl_auction_session='));

  // 1. User A creates room (IPL 2026 Mini Auction, FAST speed + 8s timer, human-only to verify deterministic SOLD)
  const createRes = await apiJson(
    '/api/rooms',
    'POST',
    {
      name: `E2E Test Arena ${suffix}`,
      isPrivate: false,
      seasonMode: 'IPL_2026_MINI',
      simulationMode: 'CUSTOM_SIMULATION',
      maxHumans: 10,
      aiFill: false,
      aiDifficulty: 'COMPETITIVE',
      auctionSpeed: 'FAST',
      timerDurationSec: 8,
    },
    userA.cookie
  );
  assert.equal(createRes.status, 201);
  const createdRoom = createRes.data.room as AuctionSnapshot;
  assert.ok(createdRoom.roomCode);
  // Verify 2026 initial retained squads & purses loaded in room immediately
  assert.equal(createdRoom.franchises.CSK.retainedCount, 16);
  assert.equal(createdRoom.franchises.CSK.remainingPurseLakhs, 4340);
  assert.equal(createdRoom.franchises.MI.retainedCount, 20);
  assert.equal(createdRoom.franchises.MI.remainingPurseLakhs, 275);
  assert.equal(createdRoom.franchises.KKR.retainedCount, 12);
  assert.equal(createdRoom.franchises.KKR.remainingPurseLakhs, 6430);

  // 2. User B joins via room code
  const joinRes = await apiJson(
    '/api/rooms/join',
    'POST',
    { code: createdRoom.roomCode },
    userB.cookie
  );
  assert.equal(joinRes.status, 200);

  // 3. Connect both Socket.IO clients
  const sockA = connectSocket(userA.cookie);
  const sockB = connectSocket(userB.cookie);

  await Promise.all([
    new Promise<void>((res) => sockA.on('connect', () => res())),
    new Promise<void>((res) => sockB.on('connect', () => res())),
  ]);

  const joinA = await emitAck<{ ok: boolean }>(sockA, 'ROOM_JOIN', { roomId: createdRoom.roomId });
  const joinB = await emitAck<{ ok: boolean }>(sockB, 'ROOM_JOIN', { roomId: createdRoom.roomId });
  assert.equal(joinA.ok, true);
  assert.equal(joinB.ok, true);

  // 4. Franchise selection & duplicate prevention
  const pickA = await emitAck<{ ok: boolean }>(sockA, 'FRANCHISE_SELECT', {
    roomId: createdRoom.roomId,
    franchiseId: 'CSK',
  });
  assert.equal(pickA.ok, true);

  const dupPickB = await emitAck<{ ok: boolean; error?: string }>(sockB, 'FRANCHISE_SELECT', {
    roomId: createdRoom.roomId,
    franchiseId: 'CSK',
  });
  assert.equal(dupPickB.ok, false);

  const pickB = await emitAck<{ ok: boolean }>(sockB, 'FRANCHISE_SELECT', {
    roomId: createdRoom.roomId,
    franchiseId: 'MI',
  });
  assert.equal(pickB.ok, true);

  // 5. Ready & Start
  const readyB = await emitAck<{ ok: boolean }>(sockB, 'PLAYER_READY', {
    roomId: createdRoom.roomId,
    isReady: true,
  });
  assert.equal(readyB.ok, true);

  const startPromiseA = waitFor<AuctionSnapshot>(
    sockA,
    'ROOM_STATE',
    (s) => s.phase === 'BIDDING'
  );
  const startPromiseB = waitFor<AuctionSnapshot>(
    sockB,
    'ROOM_STATE',
    (s) => s.phase === 'BIDDING'
  );

  const startRes = await emitAck<{ ok: boolean }>(sockA, 'AUCTION_START', {
    roomId: createdRoom.roomId,
  });
  assert.equal(startRes.ok, true);

  const [stateA, stateB] = await Promise.all([startPromiseA, startPromiseB]);
  assert.equal(stateA.currentPlayer?.id, stateB.currentPlayer?.id);
  assert.ok(stateA.currentPlayer);

  // 6. Concurrent bidding race protection test at exact same amount
  const openingBid = stateA.nextLegalBidLakhs;
  const [raceA, raceB] = await Promise.all([
    emitAck<{ ok: boolean; error?: string }>(sockA, 'BID_SUBMITTED', {
      roomId: createdRoom.roomId,
      franchiseId: 'CSK',
      amountLakhs: openingBid,
      clientBidId: `race-a-${suffix}`,
    }),
    emitAck<{ ok: boolean; error?: string }>(sockB, 'BID_SUBMITTED', {
      roomId: createdRoom.roomId,
      franchiseId: 'MI',
      amountLakhs: openingBid,
      clientBidId: `race-b-${suffix}`,
    }),
  ]);

  // Exactly one succeeds at openingBid; the other is cleanly rejected for bidding below new nextLegalBid
  assert.notEqual(raceA.ok, raceB.ok, 'Concurrent identical bids must resolve to exactly 1 winner');

  // 7. Invalid franchise spoof attempt must be rejected
  const spoofBid = await emitAck<{ ok: boolean; error?: string }>(sockB, 'BID_SUBMITTED', {
    roomId: createdRoom.roomId,
    franchiseId: 'RCB', // User B owns MI, not RCB
    amountLakhs: openingBid + 100,
    clientBidId: `spoof-${suffix}`,
  });
  assert.equal(spoofBid.ok, false);

  // 8. Chat test
  const chatWait = waitFor<{ content: string }>(
    sockB,
    'CHAT_MESSAGE',
    (m) => m.content === `Hello E2E ${suffix}`
  );
  const chatRes = await emitAck<{ ok: boolean }>(sockA, 'CHAT_MESSAGE', {
    roomId: createdRoom.roomId,
    content: `Hello E2E ${suffix}`,
  });
  assert.equal(chatRes.ok, true);
  await chatWait;

  // 9. Wait for PLAYER_SOLD (either human or AI wins lot #1) and verify purse & squad sync
  const soldA = waitFor<{ player: { id: string }; winningFranchiseId: string; soldPriceLakhs: number }>(
    sockA,
    'PLAYER_SOLD',
    () => true,
    25000
  );
  const soldB = waitFor<{ player: { id: string }; winningFranchiseId: string; soldPriceLakhs: number }>(
    sockB,
    'PLAYER_SOLD',
    () => true,
    25000
  );

  // User B places a counter-bid if not currently leading
  const latestA = await emitAck<{ ok: boolean; room?: AuctionSnapshot }>(sockA, 'ROOM_JOIN', {
    roomId: createdRoom.roomId,
  });
  if (latestA.room && latestA.room.highestBidderFranchiseId !== 'MI') {
    await emitAck(sockB, 'BID_SUBMITTED', {
      roomId: createdRoom.roomId,
      franchiseId: 'MI',
      amountLakhs: latestA.room.nextLegalBidLakhs,
      clientBidId: `counter-b-${suffix}`,
    });
  }

  const [resSoldA, resSoldB] = await Promise.all([soldA, soldB]);
  assert.equal(resSoldA.winningFranchiseId, resSoldB.winningFranchiseId);
  assert.equal(resSoldA.soldPriceLakhs, resSoldB.soldPriceLakhs);

  // Wait for next lot introduction
  await waitFor<AuctionSnapshot>(
    sockA,
    'ROOM_STATE',
    (s) => s.currentLotIndex >= 1,
    10000
  );

  // 10. Reconnection test for User B
  sockB.disconnect();
  sockB.connect();
  await new Promise<void>((res) => sockB.on('connect', () => res()));
  const rejoinB = await emitAck<{ ok: boolean; room?: AuctionSnapshot }>(sockB, 'ROOM_JOIN', {
    roomId: createdRoom.roomId,
  });
  assert.equal(rejoinB.ok, true);
  assert.equal(rejoinB.room?.roomId, createdRoom.roomId);
  const winnerState = rejoinB.room!.franchises[resSoldA.winningFranchiseId as FranchiseId];
  assert.equal(winnerState.squadCount, winnerState.retainedCount + 1);
  assert.ok(winnerState.spentLakhs >= resSoldA.soldPriceLakhs);

  // 11. Verify AI-filled room receives an AI bid automatically and search API covers all 369 2026 players
  const playersSearch = await apiJson('/api/players?season=IPL_2026_MINI&limit=50&page=1', 'GET');
  assert.equal(playersSearch.status, 200);
  assert.equal(playersSearch.data.total, 369);

  const aiRoomRes = await apiJson(
    '/api/rooms',
    'POST',
    {
      name: `E2E AI Arena ${suffix}`,
      isPrivate: true,
      seasonMode: 'IPL_2026_MINI',
      simulationMode: 'CUSTOM_SIMULATION',
      maxHumans: 10,
      aiFill: true,
      aiDifficulty: 'COMPETITIVE',
      auctionSpeed: 'FAST',
      timerDurationSec: 8,
    },
    userA.cookie
  );
  assert.equal(aiRoomRes.status, 201);
  const aiRoom = aiRoomRes.data.room as AuctionSnapshot;
  await emitAck(sockA, 'ROOM_JOIN', { roomId: aiRoom.roomId });
  await emitAck(sockA, 'FRANCHISE_SELECT', { roomId: aiRoom.roomId, franchiseId: 'RCB' });
  const aiBidSeen = waitFor<{ isAI: boolean; franchiseId: string }>(
    sockA,
    'BID_ACCEPTED',
    (b) => b.isAI === true,
    12000
  );
  await emitAck(sockA, 'AUCTION_START', { roomId: aiRoom.roomId });
  const aiBid = await aiBidSeen;
  assert.equal(aiBid.isAI, true);

  // Clean up test sockets
  sockA.disconnect();
  sockB.disconnect();
  console.log('E2E_MULTIPLAYER_PASSED', {
    roomId: createdRoom.roomId,
    soldPlayer: resSoldA.player.id,
    winner: resSoldA.winningFranchiseId,
    priceLakhs: resSoldA.soldPriceLakhs,
    aiBidFranchise: aiBid.franchiseId,
  });
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('E2E_MULTIPLAYER_FAILED:', err);
    process.exit(1);
  });
