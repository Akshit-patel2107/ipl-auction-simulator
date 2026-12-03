import { useEffect, useState } from 'react';
import {
  Compass,
  History,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Users,
} from 'lucide-react';
import type {
  AIDifficulty,
  AuctionSeasonMode,
  AuctionSnapshot,
  AuctionSpeed,
  SimulationExperienceMode,
} from '@shared/types';
import { formatLakhs, getPresetConfig } from '@shared/rules';
import { api } from '../network/api';
import { socketClient } from '../network/socket';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';
import { soundEngine } from '../audio/soundEngine';

export function LobbyHub() {
  const {
    user,
    publicRooms,
    refreshPublicRooms,
    logout,
    setRoomSnapshot,
    setScoutingOpen,
    setSettingsModalOpen,
    setHistoryModalOpen,
    showToast,
  } = useGameStore();

  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  // Create Room Form State
  const [roomName, setRoomName] = useState(`${user?.displayName ?? 'Pro'}'s Mega Auction`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [seasonMode, setSeasonMode] = useState<AuctionSeasonMode>('IPL_2026_MINI');
  const [simulationMode, setSimulationMode] = useState<SimulationExperienceMode>('CUSTOM_SIMULATION');
  const [maxHumans, setMaxHumans] = useState(10);
  const [aiFill, setAiFill] = useState(true);
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('COMPETITIVE');
  const [startingPurseLakhs, setStartingPurseLakhs] = useState(12500);
  const [minSquadSize, setMinSquadSize] = useState(18);
  const [maxSquadSize, setMaxSquadSize] = useState(25);
  const [maxOverseas, setMaxOverseas] = useState(8);
  const [auctionSpeed, setAuctionSpeed] = useState<AuctionSpeed>('STANDARD');
  const [timerDurationSec, setTimerDurationSec] = useState(15);
  const [voiceLanguage, setVoiceLanguage] = useState<'en-IN' | 'en-GB' | 'hi-IN'>('en-IN');
  const [auctioneerVolume, setAuctioneerVolume] = useState(0.8);

  useEffect(() => {
    void refreshPublicRooms();
    const id = setInterval(() => void refreshPublicRooms(), 5000);
    return () => clearInterval(id);
  }, [refreshPublicRooms]);

  const handleSeasonChange = (mode: AuctionSeasonMode) => {
    setSeasonMode(mode);
    const preset = getPresetConfig(mode, simulationMode);
    setStartingPurseLakhs(preset.startingPurseLakhs);
    setMinSquadSize(preset.minSquadSize);
    setMaxSquadSize(preset.maxSquadSize);
    setMaxOverseas(preset.maxOverseas);
    setTimerDurationSec(preset.timerDurationSec);
  };

  const enterRoom = (snapshot: AuctionSnapshot) => {
    soundEngine.startAmbience();
    setRoomSnapshot(snapshot);
    socketClient.connect(snapshot.roomId);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = (await api.createRoom({
        name: roomName,
        isPrivate,
        password: password || undefined,
        seasonMode,
        simulationMode,
        maxHumans,
        aiFill,
        aiDifficulty,
        startingPurseLakhs,
        minSquadSize,
        maxSquadSize,
        maxOverseas,
        auctionSpeed,
        timerDurationSec,
        voiceLanguage,
        auctioneerVolume,
      })) as { room: AuctionSnapshot };
      if (res.room) {
        enterRoom(res.room);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create room', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (codeOverride?: string, asSpectator = false) => {
    const code = (codeOverride ?? joinCode).trim().toUpperCase();
    if (!code) {
      showToast('Enter a room code', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = (await api.joinRoom({
        code,
        password: joinPassword || undefined,
        asSpectator,
      })) as { room: AuctionSnapshot };
      if (res.room) {
        enterRoom(res.room);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not join room', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060a14] text-slate-100">
      {/* Top Broadcast Header */}
      <header className="border-b border-slate-800/80 bg-[#080d1a]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {user?.preferredFranchise && (
              <FranchiseLogo franchiseId={user.preferredFranchise} size="sm" />
            )}
            <div>
              <div className="font-display text-xl font-extrabold tracking-wider text-white">
                IPL AUCTION <span className="text-amber-400">COMMAND HUB</span>
              </div>
              <div className="text-xs text-slate-400">
                Signed in as <span className="text-slate-200 font-medium">{user?.displayName}</span> (@{user?.username})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScoutingOpen(true, null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              Scouting DB
            </button>
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-sky-400" />
              History
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300" />
              Settings
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        {/* Top Action Row: Create Room + Join by Code */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1120] p-6 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold tracking-widest uppercase text-amber-400 mb-1">
                Host New Event
              </div>
              <h2 className="font-display text-3xl font-bold text-white">
                LAUNCH AN AUCTION ROOM
              </h2>
              <p className="mt-2 text-sm text-slate-400 max-w-xl">
                Configure IPL 2025 Mega, IPL 2024 Mini, Historical 2018, or Custom rules. Invite up to 10 human franchise managers or enable AI teams with distinct bidding personalities.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-slate-950 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Multiplayer Room
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0b1120] p-6 space-y-4">
            <div className="text-xs font-semibold tracking-widest uppercase text-sky-400">
              Direct Entry
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              JOIN WITH ROOM CODE
            </h2>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="6-CHAR CODE"
                  maxLength={8}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-sm font-mono-num uppercase tracking-widest text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <input
                type="password"
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Password (opt)"
                className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoinByCode(undefined, false)}
                className="flex-1 rounded-lg bg-slate-100 hover:bg-white py-2 text-xs font-bold uppercase tracking-wider text-slate-950 transition cursor-pointer"
              >
                Join as Manager
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoinByCode(undefined, true)}
                className="rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 px-3.5 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Spectate
              </button>
            </div>
          </div>
        </div>

        {/* Live Public Rooms Browser */}
        <section className="rounded-2xl border border-slate-800 bg-[#0b1120] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                LIVE PUBLIC ROOMS
              </h3>
              <p className="text-xs text-slate-400">
                Real-time active server rooms (no simulated or fake players)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshPublicRooms()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          {publicRooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-500">
              No public rooms currently open. Create a room above to start a live auction!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publicRooms.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-0.5">
                        {r.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          r.status === 'WAITING'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {r.status === 'WAITING' ? 'Lobby Open' : 'In Progress'}
                      </span>
                    </div>
                    <h4 className="mt-2 font-semibold text-white truncate flex items-center gap-1.5">
                      {r.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                      {r.name}
                    </h4>
                    <div className="mt-1 text-xs text-slate-400">
                      Host: {r.hostName} • {(r.seasonMode ?? 'CUSTOM').replace(/_/g, ' ')}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {r.humanCount}/{r.maxHumans} Humans {r.aiFill ? '• AI Fill' : ''}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoinByCode(r.code, r.status !== 'WAITING')}
                      className="rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold uppercase text-slate-950 cursor-pointer"
                    >
                      {r.status === 'WAITING' ? 'Join' : 'Spectate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0b1120] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-2xl font-bold text-white">
                CONFIGURE AUCTION ROOM
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Room Name</label>
                  <input
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Season & Official Pool</label>
                  <select
                    value={seasonMode}
                    onChange={(e) => handleSeasonChange(e.target.value as AuctionSeasonMode)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="IPL_2026_MINI">IPL 2026 Mini Auction (Recommended • 369 Pool + 173 Retentions)</option>
                    <option value="IPL_2025_MEGA">IPL 2025 Mega Auction (₹120 Cr • 577 Pool + 46 Retentions + RTM)</option>
                    <option value="CUSTOM">Custom Empty-Squad Mode (2026 Pool)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Simulation Mode</label>
                  <select
                    value={simulationMode}
                    onChange={(e) => setSimulationMode(e.target.value as SimulationExperienceMode)}
                    disabled={seasonMode === 'CUSTOM'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-50"
                  >
                    <option value="CUSTOM_SIMULATION">Custom Simulation (Human + AI Free Bidding)</option>
                    <option value="HISTORICAL_REPLAY">Historical Replay (Actual Official IPL Outcomes)</option>
                  </select>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-300 flex items-center">
                  {seasonMode === 'IPL_2026_MINI'
                    ? 'Starts with official Nov 15, 2025 retained/traded squads (173 players) and exact ₹237.55 Cr team purses.'
                    : seasonMode === 'IPL_2025_MEGA'
                      ? 'Starts with official 2025 retained squads (46 players), RTM cards, and 577-player Jeddah mega pool.'
                      : 'Starts all 10 teams with empty squads and custom purse rules.'}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Purse ({formatLakhs(startingPurseLakhs)})
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={30000}
                    step={500}
                    disabled={seasonMode !== 'CUSTOM'}
                    value={startingPurseLakhs}
                    onChange={(e) => setStartingPurseLakhs(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Min Squad</label>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    disabled={seasonMode !== 'CUSTOM'}
                    value={minSquadSize}
                    onChange={(e) => setMinSquadSize(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Max Squad</label>
                  <input
                    type="number"
                    min={11}
                    max={30}
                    disabled={seasonMode !== 'CUSTOM'}
                    value={maxSquadSize}
                    onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Max Overseas</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    disabled={seasonMode !== 'CUSTOM'}
                    value={maxOverseas}
                    onChange={(e) => setMaxOverseas(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Max Human Players</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={maxHumans}
                    onChange={(e) => setMaxHumans(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">AI Difficulty</label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as AIDifficulty)}
                    disabled={!aiFill}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white disabled:opacity-50"
                  >
                    <option value="CASUAL">Casual</option>
                    <option value="COMPETITIVE">Competitive</option>
                    <option value="RUTHLESS">Ruthless</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Auction Speed</label>
                  <select
                    value={auctionSpeed}
                    onChange={(e) => setAuctionSpeed(e.target.value as AuctionSpeed)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="FAST">Fast</option>
                    <option value="STANDARD">Standard</option>
                    <option value="BROADCAST">Broadcast</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Timer (sec)</label>
                  <input
                    type="number"
                    min={8}
                    max={45}
                    value={timerDurationSec}
                    onChange={(e) => setTimerDurationSec(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Auctioneer Voice</label>
                  <select
                    value={voiceLanguage}
                    onChange={(e) => setVoiceLanguage(e.target.value as 'en-IN' | 'en-GB' | 'hi-IN')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="en-IN">English (India)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="hi-IN">Hindi (हिन्दी)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Room Password (Optional)</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave blank for none"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiFill}
                    onChange={(e) => setAiFill(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Fill empty franchises with AI teams (up to 10 total)
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Private room (hidden from public list)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-amber-500 hover:bg-amber-400 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 cursor-pointer"
                >
                  {busy ? 'Creating...' : 'Create & Enter Lobby'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
