import type {
  AuctionSeasonMode,
  PlayerRecord,
  RoomSummary,
  SeasonValidationReport,
  SimulationExperienceMode,
  UserProfile,
} from '@shared/types';

const SERVER_URL = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '').replace(/\/+$/, '');

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const fullUrl = url.startsWith('/') ? `${SERVER_URL}${url}` : url;
  const res = await fetch(fullUrl, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface PlayerQueryParams {
  season?: string;
  q?: string;
  role?: string;
  category?: string;
  setCode?: string;
  nationality?: string;
  franchise?: string;
  battingHand?: string;
  bowlingStyle?: string;
  capped?: string;
  overseas?: string;
  outcome?: string;
  minBasePrice?: number;
  maxBasePrice?: number;
  page?: number;
  limit?: number;
}

export const api = {
  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),
  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    preferredFranchise?: string | null;
  }) =>
    request<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { identifier: string; password: string }) =>
    request<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload: { displayName?: string; preferredFranchise?: string | null }) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listPublicRooms: () => request<{ rooms: RoomSummary[] }>('/api/rooms'),
  createRoom: (payload: {
    name: string;
    isPrivate: boolean;
    password?: string;
    seasonMode: AuctionSeasonMode;
    simulationMode: SimulationExperienceMode;
    maxHumans: number;
    aiFill: boolean;
    aiDifficulty: 'CASUAL' | 'COMPETITIVE' | 'RUTHLESS';
    startingPurseLakhs?: number;
    minSquadSize?: number;
    maxSquadSize?: number;
    maxOverseas?: number;
    auctionSpeed: 'FAST' | 'STANDARD' | 'BROADCAST';
    timerDurationSec: number;
    voiceLanguage: 'en-IN' | 'en-GB' | 'hi-IN';
    auctioneerVolume: number;
  }) =>
    request<{ room: unknown }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinRoom: (payload: { code: string; password?: string; asSpectator?: boolean }) =>
    request<{ room: unknown }>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRoom: (roomId: string) => request<{ room: unknown; chatHistory: unknown[] }>(`/api/rooms/${roomId}`),
  getActiveRoom: () => request<{ room: unknown | null }>('/api/rooms/active/mine'),
  getAuctionHistory: () => request<{ history: unknown[] }>('/api/rooms/history/completed'),

  listPlayers: (params?: PlayerQueryParams | string) => {
    if (typeof params === 'string') {
      return request<{ players: PlayerRecord[]; total: number; page: number; totalPages: number }>(
        `/api/players?season=${encodeURIComponent(params)}&limit=100`
      );
    }
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== null) {
          qs.set(k, String(v));
        }
      }
    }
    return request<{ players: PlayerRecord[]; total: number; page: number; totalPages: number }>(
      `/api/players?${qs.toString()}`
    );
  },
  getSeasonRetentions: (seasonId: string) =>
    request<{
      seasonId: string;
      seasonName: string;
      salaryCapLakhs: number;
      totalRetained: number;
      franchises: Array<{
        franchiseId: string;
        name: string;
        shortName: string;
        retainedCount: number;
        overseasCount: number;
        remainingPurseLakhs: number;
        availableSlots: number;
        availableOverseasSlots: number;
        players: Array<{
          playerId: string;
          fullName: string;
          nationality: string;
          isOverseas: boolean;
          role: string;
          retentionStatus: string;
          acquisitionMethod: string;
          contractValueLakhs: number;
          tradeNotes: string | null;
        }>;
      }>;
    }>(`/api/players/retentions/${encodeURIComponent(seasonId)}`),
  getSeasonValidation: (seasonId: string) =>
    request<{ report: SeasonValidationReport }>(`/api/players/validation/${encodeURIComponent(seasonId)}`),
  getSeasonResults: (seasonId: string, outcome?: string) =>
    request<{
      seasonId: string;
      total: number;
      results: Array<{
        playerId: string;
        fullName: string;
        nationality: string;
        isOverseas: boolean;
        role: string;
        outcome: 'SOLD' | 'UNSOLD';
        winningFranchiseId: string | null;
        basePriceLakhs: number;
        soldPriceLakhs: number | null;
        rtmUsed: boolean;
        serialNo: number | null;
      }>;
    }>(`/api/players/results/${encodeURIComponent(seasonId)}${outcome ? `?outcome=${outcome}` : ''}`),
  getWatchlist: () => request<{ playerIds: string[] }>('/api/players/watchlist'),
  toggleWatchlist: (playerId: string) =>
    request<{ watched: boolean; playerId: string }>('/api/players/watchlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),
};
