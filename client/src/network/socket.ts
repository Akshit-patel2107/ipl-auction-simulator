import { io, type Socket } from 'socket.io-client';
import type {
  AuctionSnapshot,
  BidEventRecord,
  ChatMessageRecord,
  FranchiseId,
  PlayerRecord,
} from '@shared/types';
import { useGameStore } from '../store/useGameStore';
import { soundEngine } from '../audio/soundEngine';
import { musicEngine } from '../audio/musicEngine';
import { auctioneerVoice } from '../audio/auctioneerVoice';

const GLOBAL_SOCKET_KEY = '__iplAuctionActiveSocket';
const GLOBAL_ROOM_KEY = '__iplAuctionActiveRoomId';

class SocketClient {
  private get socket(): Socket | null {
    return ((globalThis as Record<string, unknown>)[GLOBAL_SOCKET_KEY] as Socket | null) ?? null;
  }
  private set socket(val: Socket | null) {
    (globalThis as Record<string, unknown>)[GLOBAL_SOCKET_KEY] = val;
  }

  private get activeRoomId(): string | null {
    return ((globalThis as Record<string, unknown>)[GLOBAL_ROOM_KEY] as string | null) ?? null;
  }
  private set activeRoomId(val: string | null) {
    (globalThis as Record<string, unknown>)[GLOBAL_ROOM_KEY] = val;
  }

  connect(roomId: string): void {
    this.activeRoomId = roomId;
    const store = useGameStore.getState();

    auctioneerVoice.setCaptionListener((caption) => {
      useGameStore.getState().setAuctioneerCaption(caption);
    });

    if (this.socket && this.socket.connected) {
      this.joinRoomSocket(roomId);
      return;
    }

    if (this.socket) {
      this.socket.disconnect();
    }

    store.setConnectionStatus('connecting');

    const serverUrl = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '').replace(/\/+$/, '');
    const socket = io(serverUrl || '/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });

    this.socket = socket;

    socket.on('connect', () => {
      useGameStore.getState().setConnectionStatus('connected');
      if (this.activeRoomId) {
        this.joinRoomSocket(this.activeRoomId);
      }
    });

    socket.io.on('reconnect_attempt', () => {
      useGameStore.getState().setConnectionStatus('reconnecting');
    });

    socket.on('disconnect', () => {
      useGameStore.getState().setConnectionStatus('disconnected');
    });

    socket.on('ROOM_STATE', (snapshot: AuctionSnapshot) => {
      useGameStore.getState().setRoomSnapshot(snapshot);
    });

    socket.on('PLAYER_INTRODUCED', (data: {
      player: PlayerRecord;
      lotNumber: number;
      totalLots: number;
      isAcceleratedRound: boolean;
    }) => {
      useGameStore
        .getState()
        .handleServerPlayerIntroduced(data.player, data.lotNumber, data.totalLots, data.isAcceleratedRound);
    });

    socket.on('BID_ACCEPTED', (bid: BidEventRecord) => {
      useGameStore.getState().handleServerBidAccepted(bid);
    });

    socket.on('BID_REJECTED', (err: { error?: string }) => {
      soundEngine.playBidRejected();
      const msg = err?.error || 'Bid rejected by server';
      useGameStore.getState().setBidError(msg);
      useGameStore.getState().showToast(msg, 'error');
    });

    socket.on('TIMER_UPDATED', (data: { remainingMs: number; phase: string }) => {
      useGameStore.getState().handleServerPhaseChange(data.phase, data.remainingMs);
    });

    socket.on('PLAYER_SOLD', (data: {
      player: PlayerRecord;
      winningFranchiseId: FranchiseId;
      soldPriceLakhs: number;
    }) => {
      useGameStore
        .getState()
        .handleServerPlayerSold(data.player, data.winningFranchiseId, data.soldPriceLakhs);
    });

    socket.on('PLAYER_UNSOLD', (data: { player: PlayerRecord }) => {
      useGameStore.getState().handleServerPlayerUnsold(data.player);
    });

    socket.on('AUCTION_STARTED', () => {
      musicEngine.setIntensity('OPENING');
    });

    socket.on('AUCTION_COMPLETED', () => {
      musicEngine.setIntensity('IDLE');
      auctioneerVoice.announce('The IPL Franchise Auction is now complete. Congratulations to all ten teams!', 'high');
      useGameStore.getState().showToast('Auction completed! Review final squads.', 'success');
    });

    socket.on('CHAT_MESSAGE', (msg: ChatMessageRecord) => {
      useGameStore.getState().addChatMessage(msg);
    });

    socket.on('PLAYER_RECONNECTED', (p: { displayName: string }) => {
      useGameStore.getState().showToast(`${p.displayName} reconnected`, 'info');
    });

    socket.on('PLAYER_DISCONNECTED', (p: { displayName: string }) => {
      useGameStore.getState().showToast(`${p.displayName} lost connection`, 'info');
    });
  }

  private joinRoomSocket(roomId: string): void {
    this.socket?.emit('ROOM_JOIN', { roomId }, (res: { ok?: boolean; room?: AuctionSnapshot; error?: string }) => {
      if (res?.ok && res.room) {
        useGameStore.getState().setRoomSnapshot(res.room);
      } else if (res?.error) {
        useGameStore.getState().showToast(res.error, 'error');
      }
    });
  }

  emit<T = { ok: boolean; error?: string }>(event: string, payload: unknown): Promise<T> {
    return new Promise((resolve) => {
      if (!this.socket) {
        const currentRoomId = useGameStore.getState().room?.roomId;
        if (currentRoomId) {
          this.connect(currentRoomId);
        }
        resolve({ ok: false, error: 'Reconnecting to game server, try again in a moment' } as T);
        return;
      }
      if (!this.socket.connected) {
        this.socket.connect();
        const onceConnect = () => {
          this.socket?.off('connect', onceConnect);
          this.socket?.emit(event, payload, (res: T) => resolve(res));
        };
        this.socket.once('connect', onceConnect);
        setTimeout(() => {
          this.socket?.off('connect', onceConnect);
          if (!this.socket?.connected) {
            resolve({ ok: false, error: 'Not connected to game server' } as T);
          }
        }, 2500);
        return;
      }
      this.socket.emit(event, payload, (res: T) => resolve(res));
    });
  }

  getRawSocket(): Socket | null {
    return this.socket;
  }

  disconnect(): void {
    this.activeRoomId = null;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    useGameStore.getState().setConnectionStatus('idle');
  }
}

export const socketClient = new SocketClient();
