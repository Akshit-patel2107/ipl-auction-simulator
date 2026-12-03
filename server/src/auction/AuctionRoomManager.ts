import crypto from 'node:crypto';
import type { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../db.js';
import { loadSeasonPoolPlayers } from '../data/players.js';
import { FRANCHISES, FRANCHISE_IDS } from '../../../shared/franchises.js';
import { getNextLegalBid } from '../../../shared/rules.js';
import type {
  AuctionConfig,
  AuctionPhase,
  AuctionResultSummary,
  AuctionSnapshot,
  BidEventRecord,
  BowlingStyleGroup,
  ChatMessageRecord,
  FranchiseAuctionState,
  FranchiseId,
  PlayerCategory,
  PlayerRecord,
  PlayerRole,
  PurchasedPlayerSummary,
  RoomParticipantState,
  RtmPendingState,
} from '../../../shared/types.js';
import { computeAIMaxBidLakhs, pickNextAIBidder } from './aiBrain.js';

interface LiveRoomState {
  roomId: string;
  roomCode: string;
  roomName: string;
  hostUserId: string;
  isPrivate: boolean;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED';
  config: AuctionConfig;
  participants: RoomParticipantState[];
  franchises: Record<FranchiseId, FranchiseAuctionState>;
  phase: AuctionPhase;
  previousPhase?: AuctionPhase;
  lotQueue: string[];
  unsoldQueue: string[];
  currentLotIndex: number;
  currentPlayer: PlayerRecord | null;
  currentBidLakhs: number;
  highestBidderFranchiseId: FranchiseId | null;
  bidSequence: number;
  lotStartedAt: number | null;
  lotEndsAt: number | null;
  pausedRemainingMs: number | null;
  phaseTransitionAt: number | null;
  nextAiCheckAt: number | null;
  currentLotBids: BidEventRecord[];
  processedClientBidIds: Set<string>;
  recentResults: AuctionResultSummary[];
  isAcceleratedRound: boolean;
  rtmPending: RtmPendingState | null;
  playersById: Map<string, PlayerRecord>;
}

export class AuctionRoomManager {
  private rooms = new Map<string, LiveRoomState>();
  private roomQueues = new Map<string, Promise<unknown>>();
  private tickInterval: NodeJS.Timeout | null = null;
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    if (!this.tickInterval) {
      this.tickInterval = setInterval(() => {
        void this.tickAllRooms();
      }, 250);
    }
  }

  enqueue<T>(roomId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.roomQueues.get(roomId) ?? Promise.resolve();
    const next = prev.then(task, task);
    this.roomQueues.set(
      roomId,
      next.catch(() => {})
    );
    return next;
  }

  async restoreActiveRoomsFromDb(): Promise<void> {
    const dbRooms = await prisma.room.findMany({
      where: { status: { in: ['WAITING', 'IN_PROGRESS'] } },
      select: { id: true },
    });
    for (const r of dbRooms) {
      await this.loadRoom(r.id);
    }
  }

  private speedFactor(config: AuctionConfig): number {
    if (config.auctionSpeed === 'FAST') return 0.7;
    if (config.auctionSpeed === 'BROADCAST') return 1.3;
    return 1.0;
  }

  private buildEmptyFranchiseMap(config: AuctionConfig): Record<FranchiseId, FranchiseAuctionState> {
    const map = {} as Record<FranchiseId, FranchiseAuctionState>;
    for (const id of FRANCHISE_IDS) {
      const meta = FRANCHISES[id];
      map[id] = {
        franchiseId: id,
        isAI: false,
        aiPersonality: meta.defaultPersonality,
        controllerName: 'Unclaimed',
        startingPurseLakhs: config.startingPurseLakhs,
        remainingPurseLakhs: config.startingPurseLakhs,
        spentLakhs: 0,
        retainedCount: 0,
        squadCount: 0,
        overseasCount: 0,
        indianCount: 0,
        roleCounts: {
          BATTER: 0,
          BOWLER: 0,
          ALL_ROUNDER: 0,
          WICKETKEEPER: 0,
        },
        paceCount: 0,
        spinCount: 0,
        players: [],
      };
    }
    return map;
  }

  /**
   * Pre-loads official season retentions & trades (2026 Mini: 173 retained; 2025 Mega: 46 retained)
   * and sets each franchise's official starting remaining purse & pre-auction squad.
   */
  async initializeRoomRetentions(roomId: string, config: AuctionConfig): Promise<void> {
    if (config.seasonMode === 'CUSTOM') {
      for (const fid of FRANCHISE_IDS) {
        const meta = FRANCHISES[fid];
        await prisma.franchiseState.upsert({
          where: { roomId_franchiseId: { roomId, franchiseId: fid } },
          update: {},
          create: {
            roomId,
            franchiseId: fid,
            isAI: false,
            aiPersonality: meta.defaultPersonality,
            controllerName: 'Unclaimed',
            startingPurseLakhs: config.startingPurseLakhs,
            remainingPurseLakhs: config.startingPurseLakhs,
            spentLakhs: 0,
            retainedCount: 0,
            squadCount: 0,
            overseasCount: 0,
          },
        });
      }
      return;
    }

    const seasonId = config.seasonMode;
    const season = await prisma.auctionSeason.findUnique({ where: { id: seasonId } });
    const retentions = await prisma.franchiseRetention.findMany({
      where: { seasonId },
      include: { player: true },
    });

    const seasonCfg = season
      ? (JSON.parse(season.configJson) as {
          franchiseSummaries?: Record<
            string,
            {
              retainedCount: number;
              overseasCount: number;
              totalDeductionLakhs: number;
              remainingPurseLakhs: number;
            }
          >;
        })
      : {};

    await prisma.$transaction(async (tx) => {
      for (const fid of FRANCHISE_IDS) {
        const meta = FRANCHISES[fid];
        const fRet = retentions.filter((r) => r.franchiseId === fid);
        const summary = seasonCfg.franchiseSummaries?.[fid];
        const cap = season?.salaryCapLakhs ?? config.startingPurseLakhs;
        const spent = summary?.totalDeductionLakhs ?? fRet.reduce((s, r) => s + r.contractValueLakhs, 0);
        const rem = summary?.remainingPurseLakhs ?? Math.max(0, cap - spent);
        const ovCount = fRet.filter((r) => r.isOverseas).length;

        await tx.franchiseState.upsert({
          where: { roomId_franchiseId: { roomId, franchiseId: fid } },
          update: {},
          create: {
            roomId,
            franchiseId: fid,
            isAI: false,
            aiPersonality: meta.defaultPersonality,
            controllerName: 'Unclaimed',
            startingPurseLakhs: cap,
            remainingPurseLakhs: rem,
            spentLakhs: spent,
            retainedCount: fRet.length,
            squadCount: fRet.length,
            overseasCount: ovCount,
          },
        });

        for (const r of fRet) {
          await tx.purchasedPlayer.upsert({
            where: { roomId_playerId: { roomId, playerId: r.playerId } },
            update: {},
            create: {
              roomId,
              playerId: r.playerId,
              franchiseId: fid,
              soldPriceLakhs: r.contractValueLakhs,
              lotNumber: 0,
              acquisitionType: r.retentionStatus === 'TRADED_IN' ? 'TRADED_IN' : 'RETAINED',
            },
          });
        }
      }
    });
  }

  async loadRoom(roomId: string): Promise<LiveRoomState | null> {
    const cached = this.rooms.get(roomId);
    if (cached) return cached;

    const dbRoom = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        participants: { orderBy: { joinedAt: 'asc' } },
        franchiseStates: true,
        auctionState: true,
        purchases: { include: { player: true }, orderBy: [{ lotNumber: 'asc' }, { purchasedAt: 'asc' }] },
      },
    });

    if (!dbRoom) return null;

    const rawCfg = JSON.parse(dbRoom.configJson) as Partial<AuctionConfig>;
    const config: AuctionConfig = {
      ...(rawCfg as AuctionConfig),
      simulationMode: rawCfg.simulationMode ?? 'CUSTOM_SIMULATION',
      rtmEnabled: rawCfg.rtmEnabled ?? rawCfg.seasonMode === 'IPL_2025_MEGA',
    };

    const poolPlayers = await loadSeasonPoolPlayers(config.seasonMode, config.simulationMode);
    const playersById = new Map<string, PlayerRecord>();
    for (const p of poolPlayers) {
      playersById.set(p.id, p);
    }

    const franchises = this.buildEmptyFranchiseMap(config);
    for (const fs of dbRoom.franchiseStates) {
      const id = fs.franchiseId as FranchiseId;
      if (!franchises[id]) continue;
      franchises[id].isAI = fs.isAI;
      franchises[id].aiPersonality = fs.aiPersonality as FranchiseAuctionState['aiPersonality'];
      franchises[id].controllerName = fs.controllerName;
      franchises[id].startingPurseLakhs = fs.startingPurseLakhs;
      franchises[id].remainingPurseLakhs = fs.remainingPurseLakhs;
      franchises[id].spentLakhs = fs.spentLakhs;
      franchises[id].retainedCount = fs.retainedCount;
      franchises[id].squadCount = fs.squadCount;
      franchises[id].overseasCount = fs.overseasCount;
    }

    for (const purchase of dbRoom.purchases) {
      const id = purchase.franchiseId as FranchiseId;
      if (!franchises[id]) continue;
      const p = purchase.player;
      const summary: PurchasedPlayerSummary = {
        playerId: p.id,
        fullName: p.fullName,
        nationality: p.nationality,
        isOverseas: p.isOverseas,
        role: p.primaryRole as PlayerRole,
        bowlingGroup: p.bowlingGroup as BowlingStyleGroup,
        category: 'MARQUEE' as PlayerCategory,
        soldPriceLakhs: purchase.soldPriceLakhs,
        lotNumber: purchase.lotNumber,
        acquisitionType: purchase.acquisitionType as PurchasedPlayerSummary['acquisitionType'],
      };
      franchises[id].players.push(summary);
      franchises[id].overseasCount = franchises[id].players.filter((x) => x.isOverseas).length;
      franchises[id].indianCount = franchises[id].players.filter((x) => !x.isOverseas).length;
      franchises[id].roleCounts[p.primaryRole as PlayerRole] += 1;
      if (p.bowlingGroup === 'PACE') franchises[id].paceCount += 1;
      if (p.bowlingGroup === 'SPIN') franchises[id].spinCount += 1;
    }

    const participants: RoomParticipantState[] = dbRoom.participants.map((p) => ({
      id: p.id,
      userId: p.userId,
      username: p.username,
      displayName: p.displayName,
      franchiseId: (p.franchiseId as FranchiseId | null) ?? null,
      isReady: p.isReady,
      isHost: p.isHost,
      isAI: p.isAI,
      isSpectator: p.isSpectator,
      isConnected: p.isAI ? true : false,
      aiPersonality: p.aiPersonality as RoomParticipantState['aiPersonality'],
    }));

    for (const part of participants) {
      if (part.franchiseId && franchises[part.franchiseId]) {
        franchises[part.franchiseId].isAI = part.isAI;
        franchises[part.franchiseId].controllerName = part.displayName;
      }
    }

    const aState = dbRoom.auctionState;
    const lotQueue: string[] = aState ? JSON.parse(aState.lotQueueJson) : [];
    const unsoldQueue: string[] = aState ? JSON.parse(aState.unsoldQueueJson) : [];
    const recentResults: AuctionResultSummary[] = aState ? JSON.parse(aState.resultsJson) : [];
    const rtmPending: RtmPendingState | null = aState?.rtmPendingJson
      ? (JSON.parse(aState.rtmPendingJson) as RtmPendingState)
      : null;
    const currentPlayer = aState?.currentPlayerId
      ? playersById.get(aState.currentPlayerId) ?? null
      : null;

    let currentLotBids: BidEventRecord[] = [];
    const processedClientBidIds = new Set<string>();
    if (currentPlayer) {
      const dbBids = await prisma.bidRecord.findMany({
        where: { roomId: dbRoom.id, playerId: currentPlayer.id },
        orderBy: { sequenceNumber: 'desc' },
        take: 25,
      });
      currentLotBids = dbBids.map((b) => {
        processedClientBidIds.add(b.clientBidId);
        return {
          id: b.id,
          playerId: b.playerId,
          franchiseId: b.franchiseId as FranchiseId,
          bidderName: b.bidderName,
          isAI: b.isAI,
          amountLakhs: b.amountLakhs,
          sequenceNumber: b.sequenceNumber,
          clientBidId: b.clientBidId,
          serverTimestamp: b.serverTimestamp.getTime(),
        };
      });
    }

    const now = Date.now();
    let lotEndsAt = aState?.lotEndsAt ? aState.lotEndsAt.getTime() : null;
    if (
      dbRoom.status === 'IN_PROGRESS' &&
      aState &&
      (aState.phase === 'BIDDING' || aState.phase === 'GOING_ONCE' || aState.phase === 'GOING_TWICE' || aState.phase === 'RTM_DECISION') &&
      (!lotEndsAt || lotEndsAt < now + 5000)
    ) {
      lotEndsAt = now + 8000;
    }

    const live: LiveRoomState = {
      roomId: dbRoom.id,
      roomCode: dbRoom.code,
      roomName: dbRoom.name,
      hostUserId: dbRoom.hostUserId,
      isPrivate: dbRoom.isPrivate,
      status: dbRoom.status as LiveRoomState['status'],
      config,
      participants,
      franchises,
      phase: (aState?.phase as AuctionPhase) ?? 'LOBBY',
      lotQueue,
      unsoldQueue,
      currentLotIndex: aState?.currentLotIndex ?? 0,
      currentPlayer,
      currentBidLakhs: aState?.currentBidLakhs ?? 0,
      highestBidderFranchiseId: (aState?.highestBidderFranchiseId as FranchiseId | null) ?? null,
      bidSequence: aState?.bidSequence ?? 0,
      lotStartedAt: aState?.lotStartedAt ? aState.lotStartedAt.getTime() : null,
      lotEndsAt,
      pausedRemainingMs: aState?.pausedRemainingMs ?? null,
      phaseTransitionAt:
        aState?.phase === 'INTRODUCING'
          ? now + Math.round(config.introDurationSec * 1000 * this.speedFactor(config))
          : aState?.phase === 'SOLD' || aState?.phase === 'UNSOLD' || aState?.phase === 'BREAK'
            ? now + 2200
            : null,
      nextAiCheckAt:
        dbRoom.status === 'IN_PROGRESS' &&
        (aState?.phase === 'BIDDING' || aState?.phase === 'GOING_ONCE' || aState?.phase === 'GOING_TWICE')
          ? now + 1100
          : null,
      currentLotBids,
      processedClientBidIds,
      recentResults,
      isAcceleratedRound: aState?.isAcceleratedRound ?? false,
      rtmPending,
      playersById,
    };

    this.rooms.set(roomId, live);
    return live;
  }

  getSnapshot(room: LiveRoomState): AuctionSnapshot {
    const serverNow = Date.now();
    let remainingMs = 0;
    if (room.phase === 'PAUSED' && room.pausedRemainingMs !== null) {
      remainingMs = Math.max(0, room.pausedRemainingMs);
    } else if (room.lotEndsAt !== null) {
      remainingMs = Math.max(0, room.lotEndsAt - serverNow);
    } else if (room.phaseTransitionAt !== null) {
      remainingMs = Math.max(0, room.phaseTransitionAt - serverNow);
    }

    const nextLegalBidLakhs = room.currentPlayer
      ? getNextLegalBid(
          room.currentBidLakhs,
          room.currentPlayer.basePriceLakhs,
          room.highestBidderFranchiseId !== null,
          room.config.bidSlabs
        )
      : 0;

    return {
      roomId: room.roomId,
      roomCode: room.roomCode,
      roomName: room.roomName,
      hostUserId: room.hostUserId,
      isPrivate: room.isPrivate,
      status: room.status,
      config: room.config,
      participants: room.participants,
      franchises: room.franchises,
      phase: room.phase,
      previousPhase: room.previousPhase,
      currentLotIndex: room.currentLotIndex,
      totalLots: room.lotQueue.length,
      currentCategory: room.currentPlayer?.category ?? null,
      currentPlayer: room.currentPlayer,
      currentBidLakhs: room.currentBidLakhs,
      nextLegalBidLakhs,
      highestBidderFranchiseId: room.highestBidderFranchiseId,
      bidSequence: room.bidSequence,
      lotStartedAt: room.lotStartedAt,
      lotEndsAt: room.lotEndsAt,
      serverNow,
      remainingMs,
      currentLotBids: room.currentLotBids,
      recentResults: room.recentResults,
      unsoldCount: room.unsoldQueue.length,
      isAcceleratedRound: room.isAcceleratedRound,
      rtmPending: room.rtmPending,
    };
  }

  private emitToRoom(roomId: string, event: string, payload: unknown): void {
    this.io?.to(`room:${roomId}`).emit(event, payload);
  }

  async setUserConnection(roomId: string, userId: string, connected: boolean): Promise<void> {
    await this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return;
      const part = room.participants.find((p) => p.userId === userId);
      if (!part) return;
      if (part.isConnected === connected) return;
      part.isConnected = connected;
      await prisma.roomParticipant.updateMany({
        where: { roomId, userId },
        data: { isConnected: connected },
      });
      this.emitToRoom(roomId, connected ? 'PLAYER_RECONNECTED' : 'PLAYER_DISCONNECTED', {
        userId,
        displayName: part.displayName,
        franchiseId: part.franchiseId,
      });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
    });
  }

  async selectFranchise(
    roomId: string,
    userId: string,
    franchiseId: FranchiseId | null
  ): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.status !== 'WAITING') {
        return { ok: false, error: 'Cannot change franchise after auction starts' };
      }

      const part = room.participants.find((p) => p.userId === userId);
      if (!part) return { ok: false, error: 'You are not in this room' };

      if (franchiseId !== null) {
        const taken = room.participants.find(
          (p) => p.franchiseId === franchiseId && p.userId !== userId
        );
        if (taken) {
          return {
            ok: false,
            error: `${FRANCHISES[franchiseId].name} is already taken by ${taken.displayName}`,
          };
        }
      }

      if (part.franchiseId && room.franchises[part.franchiseId]) {
        room.franchises[part.franchiseId].controllerName = 'Unclaimed';
        room.franchises[part.franchiseId].isAI = false;
      }

      part.franchiseId = franchiseId;
      part.isSpectator = franchiseId === null;
      part.isReady = false;

      if (franchiseId) {
        room.franchises[franchiseId].controllerName = part.displayName;
        room.franchises[franchiseId].isAI = false;
      }

      await prisma.roomParticipant.update({
        where: { id: part.id },
        data: {
          franchiseId,
          isSpectator: part.isSpectator,
          isReady: false,
        },
      });

      this.emitToRoom(roomId, 'FRANCHISE_SELECTED', {
        userId,
        displayName: part.displayName,
        franchiseId,
      });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
      return { ok: true };
    });
  }

  async toggleReady(
    roomId: string,
    userId: string,
    isReady: boolean
  ): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.status !== 'WAITING') {
        return { ok: false, error: 'Auction already started' };
      }
      const part = room.participants.find((p) => p.userId === userId);
      if (!part) return { ok: false, error: 'Not a room participant' };
      if (!part.franchiseId && isReady) {
        return { ok: false, error: 'Select a franchise before marking ready' };
      }

      part.isReady = isReady;
      await prisma.roomParticipant.update({
        where: { id: part.id },
        data: { isReady },
      });

      this.emitToRoom(roomId, 'PLAYER_READY', { userId, isReady });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
      return { ok: true };
    });
  }

  async leaveRoom(roomId: string, userId: string): Promise<void> {
    await this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return;
      const idx = room.participants.findIndex((p) => p.userId === userId);
      if (idx === -1) return;
      const [removed] = room.participants.splice(idx, 1);

      if (room.status === 'WAITING') {
        await prisma.roomParticipant.delete({ where: { id: removed.id } }).catch(() => {});
        if (removed.franchiseId && room.franchises[removed.franchiseId]) {
          room.franchises[removed.franchiseId].controllerName = 'Unclaimed';
        }
        if (removed.isHost) {
          const nextHuman = room.participants.find((p) => !p.isAI && p.userId);
          if (nextHuman && nextHuman.userId) {
            nextHuman.isHost = true;
            room.hostUserId = nextHuman.userId;
            await prisma.room.update({
              where: { id: roomId },
              data: { hostUserId: nextHuman.userId },
            });
            await prisma.roomParticipant.update({
              where: { id: nextHuman.id },
              data: { isHost: true },
            });
          } else {
            await prisma.room.delete({ where: { id: roomId } }).catch(() => {});
            this.rooms.delete(roomId);
            return;
          }
        }
      } else {
        removed.isConnected = false;
        if (removed.franchiseId) {
          removed.isAI = true;
          removed.userId = null;
          room.franchises[removed.franchiseId].isAI = true;
          room.franchises[removed.franchiseId].controllerName = `${removed.displayName} (AI Takeover)`;
          room.participants.push(removed);
          await prisma.roomParticipant
            .update({
              where: { id: removed.id },
              data: {
                userId: null,
                isAI: true,
                isConnected: false,
                displayName: `${removed.displayName} (AI)`,
              },
            })
            .catch(() => {});
        } else {
          await prisma.roomParticipant.delete({ where: { id: removed.id } }).catch(() => {});
        }
      }

      this.emitToRoom(roomId, 'ROOM_LEFT', {
        userId,
        displayName: removed.displayName,
      });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
    });
  }

  async startAuction(roomId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.hostUserId !== userId) {
        return { ok: false, error: 'Only the room host can start the auction' };
      }
      if (room.status !== 'WAITING') {
        return { ok: false, error: 'Auction has already started' };
      }

      const activeHumans = room.participants.filter((p) => !p.isAI && p.franchiseId);
      if (activeHumans.length === 0) {
        return { ok: false, error: 'At least 1 human player must select a franchise' };
      }
      const unreadyHumans = activeHumans.filter((p) => !p.isHost && !p.isReady);
      if (unreadyHumans.length > 0) {
        return {
          ok: false,
          error: `Waiting for players to ready up: ${unreadyHumans.map((p) => p.displayName).join(', ')}`,
        };
      }

      if (!room.config.aiFill && activeHumans.length < 2) {
        return {
          ok: false,
          error: 'Human-only rooms require at least 2 human franchise managers',
        };
      }

      this.emitToRoom(roomId, 'AUCTION_STARTING', { roomId });

      const takenFranchises = new Set(
        room.participants.filter((p) => p.franchiseId).map((p) => p.franchiseId!)
      );

      for (const fId of FRANCHISE_IDS) {
        const fState = room.franchises[fId];
        if (!takenFranchises.has(fId) && room.config.aiFill) {
          fState.isAI = true;
          fState.controllerName = `${FRANCHISES[fId].representative.name} (AI)`;
          const aiPart: RoomParticipantState = {
            id: `ai-${roomId}-${fId}`,
            userId: null,
            username: `ai_${fId.toLowerCase()}`,
            displayName: FRANCHISES[fId].representative.name,
            franchiseId: fId,
            isReady: true,
            isHost: false,
            isAI: true,
            isSpectator: false,
            isConnected: true,
            aiPersonality: FRANCHISES[fId].defaultPersonality,
          };
          room.participants.push(aiPart);
          await prisma.roomParticipant.create({
            data: {
              roomId,
              userId: null,
              username: aiPart.username,
              displayName: aiPart.displayName,
              franchiseId: fId,
              isReady: true,
              isHost: false,
              isAI: true,
              isSpectator: false,
              isConnected: true,
              aiPersonality: aiPart.aiPersonality,
            },
          });
        }

        await prisma.franchiseState.upsert({
          where: { roomId_franchiseId: { roomId, franchiseId: fId } },
          update: {
            isAI: fState.isAI,
            aiPersonality: fState.aiPersonality,
            controllerName: fState.controllerName,
          },
          create: {
            roomId,
            franchiseId: fId,
            isAI: fState.isAI,
            aiPersonality: fState.aiPersonality,
            controllerName: fState.controllerName,
            startingPurseLakhs: fState.startingPurseLakhs,
            remainingPurseLakhs: fState.remainingPurseLakhs,
            spentLakhs: fState.spentLakhs,
            retainedCount: fState.retainedCount,
            squadCount: fState.squadCount,
            overseasCount: fState.overseasCount,
          },
        });
      }

      // Preserve exact official serialNo order from official BCCI/IPL auction list
      const ordered = Array.from(room.playersById.values()).sort(
        (a, b) => (a.serialNo ?? 9999) - (b.serialNo ?? 9999)
      );

      room.lotQueue = ordered.map((p) => p.id);
      room.unsoldQueue = [];
      room.currentLotIndex = 0;
      room.status = 'IN_PROGRESS';

      await prisma.room.update({
        where: { id: roomId },
        data: { status: 'IN_PROGRESS' },
      });

      this.emitToRoom(roomId, 'AUCTION_STARTED', {
        totalLots: room.lotQueue.length,
      });

      await this.introduceNextLot(room);
      return { ok: true };
    });
  }

  private async introduceNextLot(room: LiveRoomState): Promise<void> {
    if (room.currentLotIndex >= room.lotQueue.length) {
      if (room.config.allowAcceleratedRound && !room.isAcceleratedRound && room.unsoldQueue.length > 0 && room.config.simulationMode !== 'HISTORICAL_REPLAY') {
        room.isAcceleratedRound = true;
        room.lotQueue = [...room.unsoldQueue];
        room.unsoldQueue = [];
        room.currentLotIndex = 0;
      } else {
        await this.completeAuction(room);
        return;
      }
    }

    const nextPlayerId = room.lotQueue[room.currentLotIndex];
    const player = room.playersById.get(nextPlayerId) ?? null;
    if (!player) {
      room.currentLotIndex += 1;
      await this.introduceNextLot(room);
      return;
    }

    const now = Date.now();
    const introMs = Math.round(room.config.introDurationSec * 1000 * this.speedFactor(room.config));

    room.phase = 'INTRODUCING';
    room.currentPlayer = player;
    room.currentBidLakhs = player.basePriceLakhs;
    room.highestBidderFranchiseId = null;
    room.bidSequence = 0;
    room.lotStartedAt = now;
    room.lotEndsAt = null;
    room.phaseTransitionAt = now + introMs;
    room.nextAiCheckAt = null;
    room.rtmPending = null;
    room.currentLotBids = [];
    room.processedClientBidIds.clear();

    await this.persistAuctionState(room);

    this.emitToRoom(room.roomId, 'PLAYER_INTRODUCED', {
      player,
      lotNumber: room.currentLotIndex + 1,
      totalLots: room.lotQueue.length,
      isAcceleratedRound: room.isAcceleratedRound,
    });
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  private async beginBiddingOnCurrentLot(room: LiveRoomState): Promise<void> {
    const now = Date.now();

    // HISTORICAL REPLAY MODE: Replay the verified official IPL outcome directly
    if (room.config.simulationMode === 'HISTORICAL_REPLAY' && room.currentPlayer?.historicalOutcome) {
      const hist = room.currentPlayer.historicalOutcome;
      if (hist.outcome === 'SOLD' && hist.winningFranchiseId && hist.soldPriceLakhs) {
        room.currentBidLakhs = hist.soldPriceLakhs;
        room.highestBidderFranchiseId = hist.winningFranchiseId;
        room.bidSequence = 1;
        await this.finalizeSale(room, hist.winningFranchiseId, hist.soldPriceLakhs, hist.rtmUsed);
      } else {
        await this.finalizeUnsold(room);
      }
      return;
    }

    const bidMs = Math.round(room.config.timerDurationSec * 1000 * this.speedFactor(room.config));
    room.phase = 'BIDDING';
    room.lotEndsAt = now + bidMs;
    room.phaseTransitionAt = null;
    room.nextAiCheckAt = now + Math.round((850 + Math.random() * 900) * this.speedFactor(room.config));

    await this.persistAuctionState(room);
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  async submitBid(params: {
    roomId: string;
    userId: string | null;
    franchiseId: FranchiseId;
    amountLakhs: number;
    clientBidId: string;
    isAI?: boolean;
  }): Promise<{ ok: boolean; error?: string; bid?: BidEventRecord }> {
    return this.enqueue(params.roomId, async () => {
      const room = await this.loadRoom(params.roomId);
      if (!room) return { ok: false, error: 'Room not found' };

      const serverNow = Date.now();

      if (room.config.simulationMode === 'HISTORICAL_REPLAY') {
        return { ok: false, error: 'Manual bidding is disabled in Historical Replay mode' };
      }
      if (room.status !== 'IN_PROGRESS') {
        return { ok: false, error: 'Auction is not active' };
      }
      if (room.phase !== 'BIDDING' && room.phase !== 'GOING_ONCE' && room.phase !== 'GOING_TWICE') {
        return { ok: false, error: `Bidding is closed during ${room.phase}` };
      }
      if (!room.currentPlayer) {
        return { ok: false, error: 'No player is currently on the block' };
      }
      if (room.lotEndsAt !== null && serverNow > room.lotEndsAt) {
        return { ok: false, error: 'Bid arrived after the lot deadline' };
      }

      if (room.processedClientBidIds.has(params.clientBidId)) {
        const existing = room.currentLotBids.find((b) => b.clientBidId === params.clientBidId);
        return { ok: true, bid: existing };
      }

      let bidderName = '';
      if (params.isAI) {
        if (!room.franchises[params.franchiseId]?.isAI) {
          return { ok: false, error: 'Franchise is not AI-controlled' };
        }
        bidderName = FRANCHISES[params.franchiseId].representative.name;
      } else {
        if (!params.userId) return { ok: false, error: 'Authentication required' };
        const part = room.participants.find((p) => p.userId === params.userId);
        if (!part) return { ok: false, error: 'You do not belong to this room' };
        if (part.isSpectator || part.franchiseId !== params.franchiseId) {
          return { ok: false, error: 'You do not own this franchise' };
        }
        bidderName = part.displayName;
      }

      const franchise = room.franchises[params.franchiseId];
      if (!franchise) return { ok: false, error: 'Invalid franchise' };

      if (room.highestBidderFranchiseId === params.franchiseId) {
        return { ok: false, error: 'You already hold the highest bid' };
      }

      if (franchise.squadCount >= room.config.maxSquadSize) {
        return { ok: false, error: `Squad limit (${room.config.maxSquadSize}) reached` };
      }
      if (room.currentPlayer.isOverseas && franchise.overseasCount >= room.config.maxOverseas) {
        return { ok: false, error: `Overseas player limit (${room.config.maxOverseas}) reached` };
      }

      const minNext = getNextLegalBid(
        room.currentBidLakhs,
        room.currentPlayer.basePriceLakhs,
        room.highestBidderFranchiseId !== null,
        room.config.bidSlabs
      );

      if (params.amountLakhs < minNext) {
        return { ok: false, error: `Bid must be at least ₹${minNext}L` };
      }
      if (!room.config.allowCustomBid && params.amountLakhs !== minNext) {
        return { ok: false, error: `Custom bids disabled; next legal bid is ₹${minNext}L` };
      }
      if (params.amountLakhs % 5 !== 0) {
        return { ok: false, error: 'Bids must be in multiples of ₹5 Lakh' };
      }

      if (params.amountLakhs > franchise.remainingPurseLakhs) {
        return { ok: false, error: 'Insufficient remaining purse' };
      }
      const remainingMandatorySlots = Math.max(
        0,
        room.config.minSquadSize - (franchise.squadCount + 1)
      );
      const minimumReserve = remainingMandatorySlots * 30;
      if (franchise.remainingPurseLakhs - params.amountLakhs < minimumReserve) {
        return {
          ok: false,
          error: `Must reserve ₹${minimumReserve}L for ${remainingMandatorySlots} mandatory remaining squad slots`,
        };
      }

      room.bidSequence += 1;
      room.currentBidLakhs = params.amountLakhs;
      room.highestBidderFranchiseId = params.franchiseId;
      room.phase = 'BIDDING';

      const resetWindowMs = Math.max(
        5000,
        Math.round(room.config.timerDurationSec * 1000 * 0.65 * this.speedFactor(room.config))
      );
      room.lotEndsAt = Math.max(room.lotEndsAt ?? 0, serverNow + resetWindowMs);
      room.nextAiCheckAt = serverNow + Math.round((950 + Math.random() * 1100) * this.speedFactor(room.config));
      room.processedClientBidIds.add(params.clientBidId);

      const bidRecord = await prisma.bidRecord.create({
        data: {
          roomId: room.roomId,
          playerId: room.currentPlayer.id,
          franchiseId: params.franchiseId,
          userId: params.isAI ? null : params.userId,
          bidderName,
          isAI: Boolean(params.isAI),
          amountLakhs: params.amountLakhs,
          sequenceNumber: room.bidSequence,
          clientBidId: params.clientBidId,
          serverTimestamp: new Date(serverNow),
        },
      });

      const bidEvent: BidEventRecord = {
        id: bidRecord.id,
        playerId: room.currentPlayer.id,
        franchiseId: params.franchiseId,
        bidderName,
        isAI: Boolean(params.isAI),
        amountLakhs: params.amountLakhs,
        sequenceNumber: room.bidSequence,
        clientBidId: params.clientBidId,
        serverTimestamp: serverNow,
      };

      room.currentLotBids = [bidEvent, ...room.currentLotBids].slice(0, 25);

      await this.persistAuctionState(room);

      this.emitToRoom(room.roomId, 'BID_ACCEPTED', bidEvent);
      this.emitToRoom(room.roomId, 'BID_UPDATED', {
        currentBidLakhs: room.currentBidLakhs,
        nextLegalBidLakhs: getNextLegalBid(
          room.currentBidLakhs,
          room.currentPlayer.basePriceLakhs,
          true,
          room.config.bidSlabs
        ),
        highestBidderFranchiseId: room.highestBidderFranchiseId,
        bidSequence: room.bidSequence,
        lotEndsAt: room.lotEndsAt,
        serverNow,
      });
      this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));

      return { ok: true, bid: bidEvent };
    });
  }

  /**
   * Handles 2025 Mega Auction Right-To-Match (RTM) decision & final counter-bid.
   */
  async submitRtmDecision(params: {
    roomId: string;
    userId: string | null;
    accept: boolean;
    counterAmountLakhs?: number;
  }): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(params.roomId, async () => {
      const room = await this.loadRoom(params.roomId);
      if (!room || room.phase !== 'RTM_DECISION' || !room.rtmPending || !room.currentPlayer) {
        return { ok: false, error: 'No RTM decision pending' };
      }

      const rtm = room.rtmPending;
      if (rtm.stage === 'AWAITING_RTM') {
        if (params.userId) {
          const part = room.participants.find((p) => p.userId === params.userId);
          if (!part || part.franchiseId !== rtm.eligibleFranchiseId) {
            return { ok: false, error: 'Only the RTM-eligible franchise can decide' };
          }
        }
        if (!params.accept) {
          // RTM declined -> sell to original highest bidder
          room.rtmPending = null;
          await this.finalizeSale(room, rtm.highestBidderFranchiseId, rtm.matchedAmountLakhs, false);
          return { ok: true };
        }
        // RTM exercised -> give highest bidder one counter-bid window
        rtm.stage = 'AWAITING_COUNTER';
        const highestState = room.franchises[rtm.highestBidderFranchiseId];
        if (highestState.isAI) {
          const maxAi = computeAIMaxBidLakhs(room.roomId, highestState, room.currentPlayer, room.config);
          if (maxAi > rtm.matchedAmountLakhs + 50) {
            const raised = Math.min(maxAi, rtm.matchedAmountLakhs + 100);
            room.currentBidLakhs = raised;
            room.rtmPending = null;
            await this.finalizeSale(room, rtm.eligibleFranchiseId, raised, true);
          } else {
            room.rtmPending = null;
            await this.finalizeSale(room, rtm.eligibleFranchiseId, rtm.matchedAmountLakhs, true);
          }
          return { ok: true };
        }
        room.lotEndsAt = Date.now() + 8000;
        await this.persistAuctionState(room);
        this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
        return { ok: true };
      }

      // Stage: AWAITING_COUNTER (highest bidder either raises once or concedes)
      if (params.userId) {
        const part = room.participants.find((p) => p.userId === params.userId);
        if (!part || part.franchiseId !== rtm.highestBidderFranchiseId) {
          return { ok: false, error: 'Only the highest bidder can counter' };
        }
      }
      let finalPrice = rtm.matchedAmountLakhs;
      if (params.accept && params.counterAmountLakhs && params.counterAmountLakhs > rtm.matchedAmountLakhs) {
        const bidder = room.franchises[rtm.highestBidderFranchiseId];
        const rtmOwner = room.franchises[rtm.eligibleFranchiseId];
        if (
          params.counterAmountLakhs <= bidder.remainingPurseLakhs &&
          params.counterAmountLakhs <= rtmOwner.remainingPurseLakhs
        ) {
          finalPrice = params.counterAmountLakhs;
          room.currentBidLakhs = finalPrice;
        }
      }
      room.rtmPending = null;
      await this.finalizeSale(room, rtm.eligibleFranchiseId, finalPrice, true);
      return { ok: true };
    });
  }

  async pauseAuction(roomId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.hostUserId !== userId) return { ok: false, error: 'Host only' };
      if (room.phase === 'PAUSED' || room.status !== 'IN_PROGRESS') {
        return { ok: false, error: 'Cannot pause in current state' };
      }
      const now = Date.now();
      room.previousPhase = room.phase;
      room.pausedRemainingMs = room.lotEndsAt ? Math.max(1000, room.lotEndsAt - now) : 5000;
      room.phase = 'PAUSED';
      room.lotEndsAt = null;
      await this.persistAuctionState(room);
      this.emitToRoom(roomId, 'AUCTION_PAUSED', { pausedBy: userId });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
      return { ok: true };
    });
  }

  async resumeAuction(roomId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
    return this.enqueue(roomId, async () => {
      const room = await this.loadRoom(roomId);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.hostUserId !== userId) return { ok: false, error: 'Host only' };
      if (room.phase !== 'PAUSED') return { ok: false, error: 'Auction is not paused' };
      const now = Date.now();
      const restoredPhase =
        room.previousPhase && room.previousPhase !== 'PAUSED' ? room.previousPhase : 'BIDDING';
      room.phase = restoredPhase;
      if (restoredPhase === 'BIDDING' || restoredPhase === 'GOING_ONCE' || restoredPhase === 'GOING_TWICE' || restoredPhase === 'RTM_DECISION') {
        room.lotEndsAt = now + (room.pausedRemainingMs ?? 8000);
        room.nextAiCheckAt = now + 1200;
      } else {
        room.phaseTransitionAt = now + 2000;
      }
      room.pausedRemainingMs = null;
      await this.persistAuctionState(room);
      this.emitToRoom(roomId, 'AUCTION_RESUMED', { resumedBy: userId });
      this.emitToRoom(roomId, 'ROOM_STATE', this.getSnapshot(room));
      return { ok: true };
    });
  }

  private async resolveCurrentLot(room: LiveRoomState): Promise<void> {
    if (!room.currentPlayer) return;
    const player = room.currentPlayer;
    const winnerId = room.highestBidderFranchiseId;

    room.lotEndsAt = null;
    room.nextAiCheckAt = null;

    if (!winnerId) {
      await this.finalizeUnsold(room);
      return;
    }

    // Check 2025 Mega Auction RTM eligibility
    if (
      room.config.rtmEnabled &&
      player.rtmEligibleTeam &&
      player.rtmEligibleTeam !== winnerId
    ) {
      const rtmTeam = room.franchises[player.rtmEligibleTeam];
      const canAffordRtm =
        rtmTeam &&
        rtmTeam.squadCount < room.config.maxSquadSize &&
        (!player.isOverseas || rtmTeam.overseasCount < room.config.maxOverseas) &&
        rtmTeam.remainingPurseLakhs >= room.currentBidLakhs;

      if (canAffordRtm) {
        if (rtmTeam.isAI) {
          const maxVal = computeAIMaxBidLakhs(room.roomId, rtmTeam, player, room.config);
          if (maxVal >= room.currentBidLakhs) {
            await this.finalizeSale(room, player.rtmEligibleTeam, room.currentBidLakhs, true);
            return;
          }
        } else {
          room.phase = 'RTM_DECISION';
          room.rtmPending = {
            playerId: player.id,
            eligibleFranchiseId: player.rtmEligibleTeam,
            highestBidderFranchiseId: winnerId,
            matchedAmountLakhs: room.currentBidLakhs,
            stage: 'AWAITING_RTM',
          };
          room.lotEndsAt = Date.now() + 10000;
          await this.persistAuctionState(room);
          this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
          return;
        }
      }
    }

    await this.finalizeSale(room, winnerId, room.currentBidLakhs, false);
  }

  private async finalizeSale(
    room: LiveRoomState,
    winnerId: FranchiseId,
    soldPriceLakhs: number,
    rtmUsed: boolean
  ): Promise<void> {
    if (!room.currentPlayer) return;
    const now = Date.now();
    const player = room.currentPlayer;
    const lotNumber = room.currentLotIndex + 1;
    const f = room.franchises[winnerId];

    f.remainingPurseLakhs = Math.max(0, f.remainingPurseLakhs - soldPriceLakhs);
    f.spentLakhs += soldPriceLakhs;
    f.squadCount += 1;
    if (player.isOverseas) f.overseasCount += 1;
    else f.indianCount += 1;
    f.roleCounts[player.role] += 1;
    if (player.bowlingGroup === 'PACE') f.paceCount += 1;
    if (player.bowlingGroup === 'SPIN') f.spinCount += 1;
    f.players.push({
      playerId: player.id,
      fullName: player.fullName,
      nationality: player.nationality,
      isOverseas: player.isOverseas,
      role: player.role,
      bowlingGroup: player.bowlingGroup,
      category: player.category,
      soldPriceLakhs,
      lotNumber,
      acquisitionType: 'AUCTION_BOUGHT',
    });

    await prisma.franchiseState.update({
      where: { roomId_franchiseId: { roomId: room.roomId, franchiseId: winnerId } },
      data: {
        remainingPurseLakhs: f.remainingPurseLakhs,
        spentLakhs: f.spentLakhs,
        squadCount: f.squadCount,
        overseasCount: f.overseasCount,
      },
    });

    await prisma.purchasedPlayer.upsert({
      where: { roomId_playerId: { roomId: room.roomId, playerId: player.id } },
      update: { franchiseId: winnerId, soldPriceLakhs, lotNumber, acquisitionType: 'AUCTION_BOUGHT' },
      create: {
        roomId: room.roomId,
        playerId: player.id,
        franchiseId: winnerId,
        soldPriceLakhs,
        lotNumber,
        acquisitionType: 'AUCTION_BOUGHT',
      },
    });

    room.phase = 'SOLD';
    room.highestBidderFranchiseId = winnerId;
    room.currentBidLakhs = soldPriceLakhs;
    room.lotEndsAt = null;
    room.rtmPending = null;
    room.phaseTransitionAt = now + Math.round(3200 * this.speedFactor(room.config));
    room.recentResults = [
      {
        playerId: player.id,
        fullName: player.fullName,
        role: player.role,
        isOverseas: player.isOverseas,
        basePriceLakhs: player.basePriceLakhs,
        soldPriceLakhs,
        winningFranchiseId: winnerId,
        status: 'SOLD' as const,
        lotNumber,
        rtmUsed,
      },
      ...room.recentResults,
    ].slice(0, 120);

    await this.persistAuctionState(room);

    this.emitToRoom(room.roomId, 'PLAYER_SOLD', {
      player,
      winningFranchiseId: winnerId,
      soldPriceLakhs,
      lotNumber,
      rtmUsed,
    });
    this.emitToRoom(room.roomId, 'PURSE_UPDATED', {
      franchiseId: winnerId,
      remainingPurseLakhs: f.remainingPurseLakhs,
      spentLakhs: f.spentLakhs,
    });
    this.emitToRoom(room.roomId, 'SQUAD_UPDATED', {
      franchiseId: winnerId,
      franchise: f,
    });
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  private async finalizeUnsold(room: LiveRoomState): Promise<void> {
    if (!room.currentPlayer) return;
    const now = Date.now();
    const player = room.currentPlayer;
    const lotNumber = room.currentLotIndex + 1;

    room.phase = 'UNSOLD';
    room.lotEndsAt = null;
    room.rtmPending = null;
    room.unsoldQueue.push(player.id);
    room.phaseTransitionAt = now + Math.round(2100 * this.speedFactor(room.config));
    room.recentResults = [
      {
        playerId: player.id,
        fullName: player.fullName,
        role: player.role,
        isOverseas: player.isOverseas,
        basePriceLakhs: player.basePriceLakhs,
        soldPriceLakhs: null,
        winningFranchiseId: null,
        status: 'UNSOLD' as const,
        lotNumber,
      },
      ...room.recentResults,
    ].slice(0, 120);

    await this.persistAuctionState(room);

    this.emitToRoom(room.roomId, 'PLAYER_UNSOLD', {
      player,
      lotNumber,
    });
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  private async completeAuction(room: LiveRoomState): Promise<void> {
    room.phase = 'COMPLETED';
    room.status = 'COMPLETED';
    room.currentPlayer = null;
    room.lotEndsAt = null;
    room.phaseTransitionAt = null;
    room.nextAiCheckAt = null;

    await prisma.room.update({
      where: { id: room.roomId },
      data: { status: 'COMPLETED' },
    });
    await this.persistAuctionState(room);

    this.emitToRoom(room.roomId, 'AUCTION_COMPLETED', {
      roomId: room.roomId,
      results: room.recentResults,
    });
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  private async persistAuctionState(room: LiveRoomState): Promise<void> {
    await prisma.auctionState.upsert({
      where: { roomId: room.roomId },
      update: {
        phase: room.phase,
        currentLotIndex: room.currentLotIndex,
        currentPlayerId: room.currentPlayer?.id ?? null,
        currentBidLakhs: room.currentBidLakhs,
        highestBidderFranchiseId: room.highestBidderFranchiseId,
        bidSequence: room.bidSequence,
        lotStartedAt: room.lotStartedAt ? new Date(room.lotStartedAt) : null,
        lotEndsAt: room.lotEndsAt ? new Date(room.lotEndsAt) : null,
        pausedRemainingMs: room.pausedRemainingMs,
        lotQueueJson: JSON.stringify(room.lotQueue),
        unsoldQueueJson: JSON.stringify(room.unsoldQueue),
        resultsJson: JSON.stringify(room.recentResults),
        rtmPendingJson: room.rtmPending ? JSON.stringify(room.rtmPending) : null,
        isAcceleratedRound: room.isAcceleratedRound,
      },
      create: {
        roomId: room.roomId,
        phase: room.phase,
        currentLotIndex: room.currentLotIndex,
        currentPlayerId: room.currentPlayer?.id ?? null,
        currentBidLakhs: room.currentBidLakhs,
        highestBidderFranchiseId: room.highestBidderFranchiseId,
        bidSequence: room.bidSequence,
        lotStartedAt: room.lotStartedAt ? new Date(room.lotStartedAt) : null,
        lotEndsAt: room.lotEndsAt ? new Date(room.lotEndsAt) : null,
        pausedRemainingMs: room.pausedRemainingMs,
        lotQueueJson: JSON.stringify(room.lotQueue),
        unsoldQueueJson: JSON.stringify(room.unsoldQueue),
        resultsJson: JSON.stringify(room.recentResults),
        rtmPendingJson: room.rtmPending ? JSON.stringify(room.rtmPending) : null,
        isAcceleratedRound: room.isAcceleratedRound,
      },
    });
  }

  private async tickAllRooms(): Promise<void> {
    const now = Date.now();
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.status !== 'IN_PROGRESS' || room.phase === 'PAUSED') continue;

      void this.enqueue(roomId, async () => {
        const live = this.rooms.get(roomId);
        if (!live || live.status !== 'IN_PROGRESS' || live.phase === 'PAUSED') return;

        if (live.phase === 'INTRODUCING' && live.phaseTransitionAt && now >= live.phaseTransitionAt) {
          await this.beginBiddingOnCurrentLot(live);
          return;
        }

        if (
          (live.phase === 'SOLD' || live.phase === 'UNSOLD' || live.phase === 'BREAK') &&
          live.phaseTransitionAt &&
          now >= live.phaseTransitionAt
        ) {
          live.currentLotIndex += 1;
          await this.introduceNextLot(live);
          return;
        }

        if (live.phase === 'RTM_DECISION' && live.rtmPending && live.lotEndsAt && now >= live.lotEndsAt) {
          const rtm = live.rtmPending;
          live.rtmPending = null;
          if (rtm.stage === 'AWAITING_RTM') {
            await this.finalizeSale(live, rtm.highestBidderFranchiseId, rtm.matchedAmountLakhs, false);
          } else {
            await this.finalizeSale(live, rtm.eligibleFranchiseId, rtm.matchedAmountLakhs, true);
          }
          return;
        }

        if (
          (live.phase === 'BIDDING' || live.phase === 'GOING_ONCE' || live.phase === 'GOING_TWICE') &&
          live.lotEndsAt !== null
        ) {
          const remainingMs = live.lotEndsAt - now;

          if (remainingMs <= 0) {
            await this.resolveCurrentLot(live);
            return;
          }

          let phaseChanged = false;
          if (remainingMs <= 3000 && live.phase !== 'GOING_TWICE') {
            live.phase = 'GOING_TWICE';
            phaseChanged = true;
          } else if (remainingMs <= 6000 && remainingMs > 3000 && live.phase === 'BIDDING') {
            live.phase = 'GOING_ONCE';
            phaseChanged = true;
          }

          if (
            live.currentPlayer &&
            live.nextAiCheckAt !== null &&
            now >= live.nextAiCheckAt &&
            remainingMs > 600
          ) {
            const aiChoice = pickNextAIBidder(
              live.roomId,
              live.franchises,
              live.currentPlayer,
              live.currentBidLakhs,
              live.highestBidderFranchiseId,
              live.config
            );

            if (aiChoice) {
              await this.executeValidatedBidInline(live, {
                franchiseId: aiChoice.franchiseId as FranchiseId,
                amountLakhs: aiChoice.amountLakhs,
                clientBidId: `ai-${crypto.randomUUID()}`,
              });
              return;
            } else {
              live.nextAiCheckAt = now + 1800;
            }
          }

          this.emitToRoom(live.roomId, 'TIMER_UPDATED', {
            remainingMs: Math.max(0, remainingMs),
            phase: live.phase,
            serverNow: now,
          });
          if (phaseChanged) {
            this.emitToRoom(live.roomId, 'ROOM_STATE', this.getSnapshot(live));
          }
        }
      });
    }
  }

  private async executeValidatedBidInline(
    room: LiveRoomState,
    params: { franchiseId: FranchiseId; amountLakhs: number; clientBidId: string }
  ): Promise<void> {
    if (!room.currentPlayer || room.lotEndsAt === null) return;
    const serverNow = Date.now();
    if (serverNow > room.lotEndsAt) return;
    const franchise = room.franchises[params.franchiseId];
    if (!franchise || !franchise.isAI) return;
    if (room.highestBidderFranchiseId === params.franchiseId) return;
    if (franchise.squadCount >= room.config.maxSquadSize) return;
    if (room.currentPlayer.isOverseas && franchise.overseasCount >= room.config.maxOverseas) return;

    const minNext = getNextLegalBid(
      room.currentBidLakhs,
      room.currentPlayer.basePriceLakhs,
      room.highestBidderFranchiseId !== null,
      room.config.bidSlabs
    );
    if (params.amountLakhs < minNext || params.amountLakhs > franchise.remainingPurseLakhs) return;

    const remainingMandatorySlots = Math.max(0, room.config.minSquadSize - (franchise.squadCount + 1));
    if (franchise.remainingPurseLakhs - params.amountLakhs < remainingMandatorySlots * 30) return;

    const bidderName = FRANCHISES[params.franchiseId].representative.name;
    room.bidSequence += 1;
    room.currentBidLakhs = params.amountLakhs;
    room.highestBidderFranchiseId = params.franchiseId;
    room.phase = 'BIDDING';

    const resetWindowMs = Math.max(
      5000,
      Math.round(room.config.timerDurationSec * 1000 * 0.65 * this.speedFactor(room.config))
    );
    room.lotEndsAt = Math.max(room.lotEndsAt, serverNow + resetWindowMs);
    room.nextAiCheckAt = serverNow + Math.round((1050 + Math.random() * 1200) * this.speedFactor(room.config));
    room.processedClientBidIds.add(params.clientBidId);

    const bidRecord = await prisma.bidRecord.create({
      data: {
        roomId: room.roomId,
        playerId: room.currentPlayer.id,
        franchiseId: params.franchiseId,
        userId: null,
        bidderName,
        isAI: true,
        amountLakhs: params.amountLakhs,
        sequenceNumber: room.bidSequence,
        clientBidId: params.clientBidId,
        serverTimestamp: new Date(serverNow),
      },
    });

    const bidEvent: BidEventRecord = {
      id: bidRecord.id,
      playerId: room.currentPlayer.id,
      franchiseId: params.franchiseId,
      bidderName,
      isAI: true,
      amountLakhs: params.amountLakhs,
      sequenceNumber: room.bidSequence,
      clientBidId: params.clientBidId,
      serverTimestamp: serverNow,
    };

    room.currentLotBids = [bidEvent, ...room.currentLotBids].slice(0, 25);
    await this.persistAuctionState(room);

    this.emitToRoom(room.roomId, 'BID_ACCEPTED', bidEvent);
    this.emitToRoom(room.roomId, 'BID_UPDATED', {
      currentBidLakhs: room.currentBidLakhs,
      nextLegalBidLakhs: getNextLegalBid(
        room.currentBidLakhs,
        room.currentPlayer.basePriceLakhs,
        true,
        room.config.bidSlabs
      ),
      highestBidderFranchiseId: room.highestBidderFranchiseId,
      bidSequence: room.bidSequence,
      lotEndsAt: room.lotEndsAt,
      serverNow,
    });
    this.emitToRoom(room.roomId, 'ROOM_STATE', this.getSnapshot(room));
  }

  async addChatMessage(params: {
    roomId: string;
    userId: string;
    content: string;
  }): Promise<{ ok: boolean; message?: ChatMessageRecord; error?: string }> {
    const trimmed = params.content.trim().slice(0, 360);
    if (!trimmed) return { ok: false, error: 'Empty message' };

    const room = await this.loadRoom(params.roomId);
    if (!room) return { ok: false, error: 'Room not found' };
    const part = room.participants.find((p) => p.userId === params.userId);
    if (!part) return { ok: false, error: 'Not a room participant' };

    const saved = await prisma.chatMessage.create({
      data: {
        roomId: params.roomId,
        userId: params.userId,
        username: part.username,
        displayName: part.displayName,
        franchiseId: part.franchiseId,
        content: trimmed,
      },
    });

    const record: ChatMessageRecord = {
      id: saved.id,
      roomId: saved.roomId,
      userId: saved.userId,
      username: saved.username,
      displayName: saved.displayName,
      franchiseId: (saved.franchiseId as FranchiseId | null) ?? null,
      content: saved.content,
      createdAt: saved.createdAt.toISOString(),
    };

    this.emitToRoom(params.roomId, 'CHAT_MESSAGE', record);
    return { ok: true, message: record };
  }
}

export const auctionManager = new AuctionRoomManager();
