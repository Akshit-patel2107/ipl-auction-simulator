import { create } from 'zustand';
import type {
  AuctionSnapshot,
  BidEventRecord,
  CameraMode,
  ChatMessageRecord,
  FranchiseId,
  GraphicsQuality,
  PlayerRecord,
  RoomSummary,
  UserProfile,
} from '@shared/types';
import { api } from '../network/api';
import { socketClient } from '../network/socket';
import { FRANCHISES } from '@shared/franchises';
import { soundEngine } from '../audio/soundEngine';
import { musicEngine } from '../audio/musicEngine';
import { auctioneerVoice, formatMoneyForSpeech } from '../audio/auctioneerVoice';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface GameStoreState {
  user: UserProfile | null;
  authLoading: boolean;
  authError: string | null;

  publicRooms: RoomSummary[];
  room: AuctionSnapshot | null;
  connectionStatus: ConnectionStatus;
  serverClockOffsetMs: number;
  liveRemainingMs: number;
  chatMessages: ChatMessageRecord[];
  bidError: string | null;
  toastMessage: { text: string; tone: 'info' | 'success' | 'error' } | null;

  // Scouting & Watchlist
  allPlayers: PlayerRecord[];
  watchlistIds: string[];
  scoutingOpen: boolean;
  scoutingPlayerId: string | null;
  squadModalOpen: boolean;
  settingsModalOpen: boolean;
  historyModalOpen: boolean;
  recorderOpen: boolean;
  playerProfileOpen: boolean;

  // 3D Camera & Visual State (driven by server events)
  cameraMode: CameraMode;
  autoCameraTarget: Exclude<CameraMode, 'AUTO'>;
  focusedFranchiseId: FranchiseId | null;
  lastBidSeqAnimated: number;
  lastPhaseAnnounced: string | null;
  auctioneerCaption: string | null;
  graphicsQuality: GraphicsQuality;

  // Audio settings
  masterVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  musicVolume: number;
  voiceVolume: number;
  voiceEnabled: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  ambienceEnabled: boolean;
  isMuted: boolean;
  audioUnlocked: boolean;
  voiceLanguage: 'en-IN' | 'en-GB' | 'hi-IN';
  selectedVoiceUri: string | null;
  speechRate: number;
  speechPitch: number;
  unlockArenaAudio: () => void;

  // Actions
  initAuth: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<boolean>;
  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    preferredFranchise?: FranchiseId | null;
  }) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshPublicRooms: () => Promise<void>;
  loadPlayersAndWatchlist: (season?: string) => Promise<void>;
  toggleWatchlist: (playerId: string) => Promise<void>;

  setRoomSnapshot: (snapshot: AuctionSnapshot | null) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setLiveRemainingMs: (ms: number) => void;
  addChatMessage: (msg: ChatMessageRecord) => void;
  setChatHistory: (msgs: ChatMessageRecord[]) => void;
  setBidError: (err: string | null) => void;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  setAuctioneerCaption: (caption: string | null) => void;

  handleServerPlayerIntroduced: (player: PlayerRecord, lotNum: number, total: number, accelerated: boolean) => void;
  handleServerBidAccepted: (bid: BidEventRecord) => void;
  handleServerPlayerSold: (player: PlayerRecord, franchiseId: FranchiseId, priceLakhs: number) => void;
  handleServerPlayerUnsold: (player: PlayerRecord) => void;
  handleServerPhaseChange: (phase: string, remainingMs: number) => void;

  setCameraMode: (mode: CameraMode) => void;
  setFocusedFranchiseId: (id: FranchiseId | null) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  setScoutingOpen: (open: boolean, playerId?: string | null) => void;
  setSquadModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setHistoryModalOpen: (open: boolean) => void;
  setRecorderOpen: (open: boolean) => void;
  setPlayerProfileOpen: (open: boolean) => void;

  setAudioSetting: (patch: Partial<{
    masterVolume: number;
    sfxVolume: number;
    ambienceVolume: number;
    musicVolume: number;
    voiceVolume: number;
    voiceEnabled: boolean;
    musicEnabled: boolean;
    sfxEnabled: boolean;
    ambienceEnabled: boolean;
    isMuted: boolean;
    voiceLanguage: 'en-IN' | 'en-GB' | 'hi-IN';
    selectedVoiceUri: string | null;
    speechRate: number;
    speechPitch: number;
  }>) => void;
}

const AUDIO_STORAGE_KEY = 'ipl_auction_audio_settings_v1';

interface PersistedAudioConfig {
  masterVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  musicVolume: number;
  voiceVolume: number;
  voiceEnabled: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  ambienceEnabled: boolean;
  isMuted: boolean;
  selectedVoiceUri: string | null;
  speechRate: number;
  speechPitch: number;
}

const DEFAULT_AUDIO_CONFIG: PersistedAudioConfig = {
  masterVolume: 0.8,
  sfxVolume: 0.85,
  ambienceVolume: 0.28,
  musicVolume: 0.45,
  voiceVolume: 0.9,
  voiceEnabled: true,
  musicEnabled: true,
  sfxEnabled: true,
  ambienceEnabled: true,
  isMuted: false,
  selectedVoiceUri: null,
  speechRate: 1.0,
  speechPitch: 1.0,
};

function loadPersistedAudio(): PersistedAudioConfig {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_CONFIG;
    return { ...DEFAULT_AUDIO_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AUDIO_CONFIG;
  }
}

function savePersistedAudio(cfg: PersistedAudioConfig): void {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota
  }
}

function syncAudioEngines(cfg: PersistedAudioConfig & { voiceLanguage: 'en-IN' | 'en-GB' | 'hi-IN' }) {
  soundEngine.masterVolume = cfg.masterVolume;
  soundEngine.sfxVolume = cfg.sfxVolume;
  soundEngine.ambienceVolume = cfg.ambienceVolume;
  soundEngine.musicVolume = cfg.musicVolume;
  soundEngine.sfxEnabled = cfg.sfxEnabled;
  soundEngine.ambienceEnabled = cfg.ambienceEnabled;
  soundEngine.musicEnabled = cfg.musicEnabled;
  soundEngine.muted = cfg.isMuted;
  soundEngine.syncVolumes();

  auctioneerVoice.enabled = cfg.voiceEnabled;
  auctioneerVoice.volume = cfg.voiceVolume * cfg.masterVolume;
  auctioneerVoice.muted = cfg.isMuted;
  auctioneerVoice.lang = cfg.voiceLanguage;
  auctioneerVoice.selectedVoiceUri = cfg.selectedVoiceUri;
  auctioneerVoice.speechRate = cfg.speechRate;
  auctioneerVoice.speechPitch = cfg.speechPitch;
}

const initialAudio = loadPersistedAudio();
syncAudioEngines({ ...initialAudio, voiceLanguage: 'en-IN' });

function detectInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'HIGH';
  const width = window.innerWidth;
  const isTouchPhone = width < 640 || /Android|iPhone|iPod/i.test(navigator.userAgent);
  const isTablet = (width >= 640 && width < 1024) || /iPad|Tablet/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;

  if (isTouchPhone || cores <= 2 || mem <= 2) return 'LOW';
  if (isTablet || cores <= 4 || mem <= 4) return 'MEDIUM';
  return 'HIGH';
}

export const useGameStore = create<GameStoreState>((set, get) => {
  soundEngine.setUnlockListener((unlocked) => {
    set({ audioUnlocked: unlocked });
  });

  return {
  user: null,
  authLoading: true,
  authError: null,

  publicRooms: [],
  room: null,
  connectionStatus: 'idle',
  serverClockOffsetMs: 0,
  liveRemainingMs: 0,
  chatMessages: [],
  bidError: null,
  toastMessage: null,

  allPlayers: [],
  watchlistIds: [],
  scoutingOpen: false,
  scoutingPlayerId: null,
  squadModalOpen: false,
  settingsModalOpen: false,
  historyModalOpen: false,
  recorderOpen: false,
  playerProfileOpen: false,

  cameraMode: 'AUTO',
  autoCameraTarget: 'MAIN_AUCTION',
  focusedFranchiseId: null,
  lastBidSeqAnimated: 0,
  lastPhaseAnnounced: null,
  auctioneerCaption: null,
  graphicsQuality: detectInitialGraphicsQuality(),

  masterVolume: initialAudio.masterVolume,
  sfxVolume: initialAudio.sfxVolume,
  ambienceVolume: initialAudio.ambienceVolume,
  musicVolume: initialAudio.musicVolume,
  voiceVolume: initialAudio.voiceVolume,
  voiceEnabled: initialAudio.voiceEnabled,
  musicEnabled: initialAudio.musicEnabled,
  sfxEnabled: initialAudio.sfxEnabled,
  ambienceEnabled: initialAudio.ambienceEnabled,
  isMuted: initialAudio.isMuted,
  audioUnlocked: soundEngine.isAudioRunning(),
  voiceLanguage: 'en-IN',
  selectedVoiceUri: initialAudio.selectedVoiceUri,
  speechRate: initialAudio.speechRate,
  speechPitch: initialAudio.speechPitch,

  unlockArenaAudio: () => {
    soundEngine.unlockAndStartAmbience();
    set({ audioUnlocked: true });
  },

  initAuth: async () => {
    set({ authLoading: true, authError: null });
    try {
      const { user } = await api.getMe();
      set({ user, authLoading: false });
      void get().loadPlayersAndWatchlist();

      // Seamless refresh/reconnect into active room if user was in a live lobby or auction
      const activeRes = await api.getActiveRoom().catch(() => ({ room: null }));
      const activeRoom = (activeRes as { room: AuctionSnapshot | null }).room;
      if (activeRoom) {
        get().setRoomSnapshot(activeRoom);
        socketClient.connect(activeRoom.roomId);
      }
    } catch {
      set({ user: null, authLoading: false });
    }
  },

  login: async (identifier, password) => {
    set({ authError: null });
    try {
      const { user } = await api.login({ identifier, password });
      set({ user });
      void get().loadPlayersAndWatchlist();
      return true;
    } catch (err) {
      set({ authError: err instanceof Error ? err.message : 'Login failed' });
      return false;
    }
  },

  register: async (payload) => {
    set({ authError: null });
    try {
      const { user } = await api.register(payload);
      set({ user });
      void get().loadPlayersAndWatchlist();
      return true;
    } catch (err) {
      set({ authError: err instanceof Error ? err.message : 'Registration failed' });
      return false;
    }
  },

  logout: async () => {
    await api.logout().catch(() => {});
    auctioneerVoice.stopAll();
    set({
      user: null,
      room: null,
      chatMessages: [],
      watchlistIds: [],
      connectionStatus: 'idle',
    });
  },

  refreshPublicRooms: async () => {
    try {
      const { rooms } = await api.listPublicRooms();
      set({ publicRooms: rooms });
    } catch {
      // ignore transient error
    }
  },

  loadPlayersAndWatchlist: async (season) => {
    try {
      const [{ players }, watchlistRes] = await Promise.all([
        api.listPlayers({ season: season ?? 'IPL_2026_MINI', limit: 60, page: 1 }),
        api.getWatchlist().catch(() => ({ playerIds: [] })),
      ]);
      set({ allPlayers: players, watchlistIds: watchlistRes.playerIds });
    } catch {
      // ignore
    }
  },

  toggleWatchlist: async (playerId) => {
    try {
      const res = await api.toggleWatchlist(playerId);
      set((state) => ({
        watchlistIds: res.watched
          ? [...new Set([...state.watchlistIds, playerId])]
          : state.watchlistIds.filter((id) => id !== playerId),
      }));
    } catch {
      get().showToast('Could not update watchlist', 'error');
    }
  },

  setRoomSnapshot: (snapshot) => {
    if (!snapshot) {
      set({ room: null, liveRemainingMs: 0 });
      return;
    }
    const offset = snapshot.serverNow - Date.now();
    const currentAuto = get().autoCameraTarget;
    let nextAuto = currentAuto;
    let nextFocus = get().focusedFranchiseId;

    if (snapshot.phase === 'LOBBY') {
      nextAuto = 'ARENA_OVERVIEW';
      nextFocus = null;
      musicEngine.setIntensity('IDLE');
    } else if (snapshot.phase === 'INTRODUCING') {
      nextAuto = 'PLAYER_PRESENTATION';
      nextFocus = null;
    } else if (snapshot.phase === 'BIDDING' && snapshot.highestBidderFranchiseId) {
      nextAuto = 'FRANCHISE_REACTION';
      nextFocus = snapshot.highestBidderFranchiseId;
    } else if (snapshot.phase === 'BIDDING') {
      nextAuto = 'MAIN_AUCTION';
    } else if (snapshot.phase === 'GOING_ONCE' || snapshot.phase === 'GOING_TWICE') {
      nextAuto = 'AUCTIONEER_CLOSE';
      musicEngine.setIntensity('SUSPENSE');
    } else if (snapshot.phase === 'SOLD') {
      nextAuto = 'SOLD_MOMENT';
      nextFocus = snapshot.highestBidderFranchiseId;
    } else if (snapshot.phase === 'UNSOLD') {
      nextAuto = 'AUCTIONEER_CLOSE';
      musicEngine.setIntensity('IDLE');
    } else if (snapshot.phase === 'PAUSED') {
      musicEngine.setIntensity('IDLE');
    } else if (snapshot.phase === 'COMPLETED') {
      nextAuto = 'ARENA_OVERVIEW';
      musicEngine.setIntensity('IDLE');
    }

    set({
      room: snapshot,
      serverClockOffsetMs: offset,
      liveRemainingMs: snapshot.remainingMs,
      autoCameraTarget: nextAuto,
      focusedFranchiseId: nextFocus,
      voiceLanguage: snapshot.config.voiceLanguage,
    });
    auctioneerVoice.lang = snapshot.config.voiceLanguage;
  },

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setLiveRemainingMs: (liveRemainingMs) => set({ liveRemainingMs }),
  addChatMessage: (msg) =>
    set((state) => {
      if (state.chatMessages.some((m) => m.id === msg.id)) return state;
      return { chatMessages: [...state.chatMessages, msg].slice(-120) };
    }),
  setChatHistory: (chatMessages) => set({ chatMessages }),
  setBidError: (bidError) => set({ bidError }),
  showToast: (text, tone = 'info') => {
    set({ toastMessage: { text, tone } });
    setTimeout(() => {
      if (get().toastMessage?.text === text) {
        set({ toastMessage: null });
      }
    }, 3200);
  },
  setAuctioneerCaption: (auctioneerCaption) => set({ auctioneerCaption }),

  handleServerPlayerIntroduced: (player, lotNum, total, accelerated) => {
    const lang = get().voiceLanguage;
    const baseSpeech = formatMoneyForSpeech(player.basePriceLakhs, lang);
    const roleSpoken = player.role.replace('_', ' ').toLowerCase();
    const msg =
      lang === 'hi-IN'
        ? `${accelerated ? 'एक्सेलरेटेड राउंड। ' : ''}लॉट ${lotNum}। ${player.fullName}, बेस प्राइस ${baseSpeech}।`
        : `${accelerated ? 'Accelerated set. ' : ''}Lot ${lotNum} of ${total}: ${player.fullName}, ${player.nationality} ${roleSpoken}. Opening at ${baseSpeech}.`;

    musicEngine.setIntensity(player.basePriceLakhs >= 200 ? 'STAR_INTRO' : 'INTRO');

    set({
      autoCameraTarget: 'PLAYER_PRESENTATION',
      focusedFranchiseId: null,
      lastPhaseAnnounced: null,
      bidError: null,
    });
    auctioneerVoice.announce(msg, 'high', { rateMultiplier: 0.96, pitchOffset: 0.01 });
  },

  handleServerBidAccepted: (bid) => {
    const myUserId = get().user?.id;
    const room = get().room;
    const myFranchise = room?.participants.find((p) => p.userId === myUserId)?.franchiseId;
    const isMyBid = myFranchise === bid.franchiseId;

    soundEngine.playBidAccepted(isMyBid);
    musicEngine.setIntensity(bid.sequenceNumber >= 4 ? 'BIDDING_COMPETITIVE' : 'BIDDING_CALM');

    set({
      autoCameraTarget: 'FRANCHISE_REACTION',
      focusedFranchiseId: bid.franchiseId,
      lastBidSeqAnimated: bid.sequenceNumber,
      lastPhaseAnnounced: null,
      bidError: null,
    });

    const teamName = FRANCHISES[bid.franchiseId].name;
    const lang = get().voiceLanguage;
    const amtSpeech = formatMoneyForSpeech(bid.amountLakhs, lang);
    const isOpeningBid = bid.sequenceNumber <= 1;
    const text =
      lang === 'hi-IN'
        ? isOpeningBid
          ? `${amtSpeech}, ${teamName} से शुरुआती बोली।`
          : `${amtSpeech} अब ${teamName} के साथ।`
        : isOpeningBid
          ? `We open at ${amtSpeech} with ${teamName}.`
          : `${amtSpeech} with ${teamName}.`;
    auctioneerVoice.announce(text, 'normal', { rateMultiplier: 1.03, pitchOffset: 0.02 });
  },

  handleServerPlayerSold: (player, franchiseId, priceLakhs) => {
    soundEngine.playGavelSold();
    musicEngine.setIntensity('SOLD_ACCENT');
    set({
      autoCameraTarget: 'SOLD_MOMENT',
      focusedFranchiseId: franchiseId,
    });
    const teamName = FRANCHISES[franchiseId].name;
    const lang = get().voiceLanguage;
    const priceSpeech = formatMoneyForSpeech(priceLakhs, lang);
    const text =
      lang === 'hi-IN'
        ? `बिक गए! ${player.fullName}, ${teamName} को ${priceSpeech} में!`
        : `Sold! ${player.fullName} goes to ${teamName} for ${priceSpeech}!`;
    auctioneerVoice.announce(text, 'high', { rateMultiplier: 0.97, pitchOffset: 0.04 });
  },

  handleServerPlayerUnsold: (player) => {
    soundEngine.playUnsold();
    musicEngine.setIntensity('IDLE');
    set({
      autoCameraTarget: 'AUCTIONEER_CLOSE',
      focusedFranchiseId: null,
    });
    const lang = get().voiceLanguage;
    const text =
      lang === 'hi-IN'
        ? `कोई और बोली नहीं। ${player.fullName} अनसोल्ड रहे।`
        : `No further bids. ${player.fullName} goes unsold.`;
    auctioneerVoice.announce(text, 'high', { rateMultiplier: 0.94, pitchOffset: -0.03 });
  },

  handleServerPhaseChange: (phase, remainingMs) => {
    set({ liveRemainingMs: remainingMs });
    const prev = get().lastPhaseAnnounced;
    if (phase === 'GOING_ONCE' && prev !== 'GOING_ONCE') {
      musicEngine.setIntensity('SUSPENSE');
      set({ lastPhaseAnnounced: 'GOING_ONCE', autoCameraTarget: 'AUCTIONEER_CLOSE' });
      auctioneerVoice.announce(
        get().voiceLanguage === 'hi-IN' ? 'पहली बार...' : 'Going once...',
        'normal',
        { rateMultiplier: 0.92, pitchOffset: 0.02 }
      );
    } else if (phase === 'GOING_TWICE' && prev !== 'GOING_TWICE') {
      musicEngine.setIntensity('SUSPENSE');
      set({ lastPhaseAnnounced: 'GOING_TWICE', autoCameraTarget: 'AUCTIONEER_CLOSE' });
      auctioneerVoice.announce(
        get().voiceLanguage === 'hi-IN' ? 'दूसरी बार... आखिरी मौका!' : 'Going twice... final call!',
        'normal',
        { rateMultiplier: 0.95, pitchOffset: 0.06 }
      );
    }
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),
  setFocusedFranchiseId: (focusedFranchiseId) => set({ focusedFranchiseId }),
  setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
  setScoutingOpen: (scoutingOpen, playerId) =>
    set((s) => ({
      scoutingOpen,
      scoutingPlayerId: playerId !== undefined ? playerId : s.scoutingPlayerId,
    })),
  setSquadModalOpen: (squadModalOpen) => set({ squadModalOpen }),
  setSettingsModalOpen: (settingsModalOpen) => set({ settingsModalOpen }),
  setHistoryModalOpen: (historyModalOpen) => set({ historyModalOpen }),
  setRecorderOpen: (recorderOpen) => set({ recorderOpen }),
  setPlayerProfileOpen: (playerProfileOpen) => set({ playerProfileOpen }),

  setAudioSetting: (patch) => {
    set((state) => {
      const next = { ...state, ...patch };
      syncAudioEngines({
        masterVolume: next.masterVolume,
        sfxVolume: next.sfxVolume,
        ambienceVolume: next.ambienceVolume,
        musicVolume: next.musicVolume,
        voiceVolume: next.voiceVolume,
        voiceEnabled: next.voiceEnabled,
        musicEnabled: next.musicEnabled,
        sfxEnabled: next.sfxEnabled,
        ambienceEnabled: next.ambienceEnabled,
        isMuted: next.isMuted,
        selectedVoiceUri: next.selectedVoiceUri,
        speechRate: next.speechRate,
        speechPitch: next.speechPitch,
        voiceLanguage: next.voiceLanguage,
      });
      savePersistedAudio({
        masterVolume: next.masterVolume,
        sfxVolume: next.sfxVolume,
        ambienceVolume: next.ambienceVolume,
        musicVolume: next.musicVolume,
        voiceVolume: next.voiceVolume,
        voiceEnabled: next.voiceEnabled,
        musicEnabled: next.musicEnabled,
        sfxEnabled: next.sfxEnabled,
        ambienceEnabled: next.ambienceEnabled,
        isMuted: next.isMuted,
        selectedVoiceUri: next.selectedVoiceUri,
        speechRate: next.speechRate,
        speechPitch: next.speechPitch,
      });
      return patch;
    });
  },
  };
});
