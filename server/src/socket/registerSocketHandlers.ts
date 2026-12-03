import cookie from 'node:querystring';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import { z } from 'zod';
import { resolveUserFromToken, SESSION_COOKIE_NAME } from '../auth/session.js';
import { auctionManager } from '../auction/AuctionRoomManager.js';
import { FRANCHISE_IDS } from '../../../shared/franchises.js';
import type { FranchiseId, UserProfile } from '../../../shared/types.js';

interface AuthedSocket extends Socket {
  data: {
    user?: UserProfile;
    activeRoomId?: string;
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

const bidSchema = z.object({
  roomId: z.string().min(1),
  franchiseId: z.enum(FRANCHISE_IDS as [string, ...string[]]),
  amountLakhs: z.number().int().positive(),
  clientBidId: z.string().min(4).max(80),
});

const chatSchema = z.object({
  roomId: z.string().min(1),
  content: z.string().min(1).max(360),
});

export function registerSocketHandlers(io: SocketIOServer): void {
  auctionManager.attachIO(io);

  // Per-socket rate limits
  const lastChatAt = new Map<string, number>();
  const lastBidAt = new Map<string, number>();

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[SESSION_COOKIE_NAME];
      const user = await resolveUserFromToken(token);
      if (!user) {
        next(new Error('UNAUTHORIZED'));
        return;
      }
      socket.data.user = user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const user = socket.data.user!;
    void cookie;

    socket.on('ROOM_JOIN', async (payload: { roomId?: string }, cb?: (res: unknown) => void) => {
      const roomId = payload?.roomId;
      if (!roomId) {
        cb?.({ ok: false, error: 'Missing roomId' });
        return;
      }
      const room = await auctionManager.loadRoom(roomId);
      if (!room) {
        cb?.({ ok: false, error: 'Room not found' });
        return;
      }
      const part = room.participants.find((p) => p.userId === user.id);
      if (!part) {
        cb?.({ ok: false, error: 'Not authorized for this room' });
        return;
      }

      if (socket.data.activeRoomId && socket.data.activeRoomId !== roomId) {
        await socket.leave(`room:${socket.data.activeRoomId}`);
      }

      socket.data.activeRoomId = roomId;
      await socket.join(`room:${roomId}`);
      await auctionManager.setUserConnection(roomId, user.id, true);

      const snapshot = auctionManager.getSnapshot(room);
      io.to(`room:${roomId}`).emit('ROOM_JOINED', {
        userId: user.id,
        displayName: user.displayName,
      });
      io.to(`room:${roomId}`).emit('ROOM_STATE', snapshot);
      cb?.({ ok: true, room: snapshot });
    });

    socket.on('FRANCHISE_SELECT', async (payload: { roomId: string; franchiseId: FranchiseId | null }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      const result = await auctionManager.selectFranchise(payload.roomId, user.id, payload.franchiseId ?? null);
      cb?.(result);
    });

    socket.on('PLAYER_READY', async (payload: { roomId: string; isReady: boolean }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      const result = await auctionManager.toggleReady(payload.roomId, user.id, Boolean(payload.isReady));
      cb?.(result);
    });

    socket.on('AUCTION_START', async (payload: { roomId: string }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      const result = await auctionManager.startAuction(payload.roomId, user.id);
      cb?.(result);
    });

    socket.on('AUCTION_PAUSE', async (payload: { roomId: string }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      const result = await auctionManager.pauseAuction(payload.roomId, user.id);
      cb?.(result);
    });

    socket.on('AUCTION_RESUME', async (payload: { roomId: string }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      const result = await auctionManager.resumeAuction(payload.roomId, user.id);
      cb?.(result);
    });

    socket.on(
      'RTM_DECISION',
      async (
        payload: { roomId: string; accept: boolean; counterAmountLakhs?: number },
        cb?: (res: unknown) => void
      ) => {
        if (!payload?.roomId) return;
        const result = await auctionManager.submitRtmDecision({
          roomId: payload.roomId,
          userId: user.id,
          accept: Boolean(payload.accept),
          counterAmountLakhs: payload.counterAmountLakhs,
        });
        cb?.(result);
      }
    );

    socket.on('BID_SUBMITTED', async (payload: unknown, cb?: (res: unknown) => void) => {
      const now = Date.now();
      const prev = lastBidAt.get(user.id) ?? 0;
      if (now - prev < 150) {
        const err = { ok: false, error: 'Too many bids per second' };
        socket.emit('BID_REJECTED', err);
        cb?.(err);
        return;
      }
      lastBidAt.set(user.id, now);

      const parsed = bidSchema.safeParse(payload);
      if (!parsed.success) {
        const err = { ok: false, error: 'Invalid bid payload' };
        socket.emit('BID_REJECTED', err);
        cb?.(err);
        return;
      }

      const result = await auctionManager.submitBid({
        roomId: parsed.data.roomId,
        userId: user.id,
        franchiseId: parsed.data.franchiseId as FranchiseId,
        amountLakhs: parsed.data.amountLakhs,
        clientBidId: parsed.data.clientBidId,
        isAI: false,
      });

      if (!result.ok) {
        socket.emit('BID_REJECTED', { error: result.error, clientBidId: parsed.data.clientBidId });
      }
      cb?.(result);
    });

    socket.on('CHAT_MESSAGE', async (payload: unknown, cb?: (res: unknown) => void) => {
      const now = Date.now();
      const prev = lastChatAt.get(user.id) ?? 0;
      if (now - prev < 600) {
        cb?.({ ok: false, error: 'Slow down chat messages' });
        return;
      }
      lastChatAt.set(user.id, now);

      const parsed = chatSchema.safeParse(payload);
      if (!parsed.success) {
        cb?.({ ok: false, error: 'Invalid chat message' });
        return;
      }

      const result = await auctionManager.addChatMessage({
        roomId: parsed.data.roomId,
        userId: user.id,
        content: parsed.data.content,
      });
      cb?.(result);
    });

    socket.on('ROOM_LEAVE', async (payload: { roomId: string }, cb?: (res: unknown) => void) => {
      if (!payload?.roomId) return;
      await auctionManager.leaveRoom(payload.roomId, user.id);
      await socket.leave(`room:${payload.roomId}`);
      if (socket.data.activeRoomId === payload.roomId) {
        socket.data.activeRoomId = undefined;
      }
      cb?.({ ok: true });
    });

    // Modular WebRTC signaling relay (offer / answer / ice-candidate) within room
    socket.on(
      'WEBRTC_SIGNAL',
      (payload: { roomId: string; targetUserId?: string; signal: unknown }) => {
        if (!payload?.roomId || socket.data.activeRoomId !== payload.roomId) return;
        socket.to(`room:${payload.roomId}`).emit('WEBRTC_SIGNAL', {
          fromUserId: user.id,
          fromDisplayName: user.displayName,
          targetUserId: payload.targetUserId,
          signal: payload.signal,
        });
      }
    );

    socket.on('disconnect', async () => {
      const roomId = socket.data.activeRoomId;
      if (!roomId) return;
      // Only mark disconnected if user has no other open socket in this room
      const sockets = await io.in(`room:${roomId}`).fetchSockets();
      const stillPresent = sockets.some((s) => (s as unknown as AuthedSocket).data?.user?.id === user.id);
      if (!stillPresent) {
        await auctionManager.setUserConnection(roomId, user.id, false);
      }
    });
  });
}
