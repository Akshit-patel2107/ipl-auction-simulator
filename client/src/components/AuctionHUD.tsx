import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Camera,
  Compass,
  Gavel,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Pause,
  Play,
  Settings,
  Star,
  UserCheck,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FRANCHISES, FRANCHISE_IDS } from '@shared/franchises';
import { CATEGORY_LABELS, formatCroresFull, formatLakhs, getNextLegalBid } from '@shared/rules';
import type { CameraMode } from '@shared/types';
import { socketClient } from '../network/socket';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';
import { PlayerPortrait, getCountryMeta } from './PlayerPortrait';
import { PlayerRatingBadge } from './PlayerRatingBadge';
import { RoomChat } from './RoomChat';
import { VoiceChatPanel } from './VoiceChatPanel';
import { soundEngine } from '../audio/soundEngine';

const CAMERA_OPTIONS: Array<{ mode: CameraMode; label: string }> = [
  { mode: 'AUTO', label: 'Auto Broadcast' },
  { mode: 'MAIN_AUCTION', label: 'Main Auction' },
  { mode: 'AUCTIONEER_CLOSE', label: 'Auctioneer' },
  { mode: 'FRANCHISE_REACTION', label: 'Team Tables' },
  { mode: 'PLAYER_PRESENTATION', label: 'Player Screen' },
  { mode: 'ARENA_OVERVIEW', label: 'Arena Wide' },
  { mode: 'SOLD_MOMENT', label: 'Sold Moment' },
];

type MobilePanel = 'ARENA' | 'TEAMS' | 'COMMS';

export function AuctionHUD() {
  const {
    room,
    user,
    connectionStatus,
    liveRemainingMs,
    bidError,
    cameraMode,
    auctioneerCaption,
    isMuted,
    audioUnlocked,
    watchlistIds,
    recorderOpen,
    playerProfileOpen,
    setCameraMode,
    setFocusedFranchiseId,
    setScoutingOpen,
    setSquadModalOpen,
    setSettingsModalOpen,
    setHistoryModalOpen,
    setRecorderOpen,
    setPlayerProfileOpen,
    setRoomSnapshot,
    setAudioSetting,
    unlockArenaAudio,
    toggleWatchlist,
    showToast,
  } = useGameStore();

  const [rightDrawerOpen, setRightDrawerOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>('ARENA');
  const [customBidLakhs, setCustomBidLakhs] = useState('');
  const [biddingBusy, setBiddingBusy] = useState(false);
  const [pendingHighBidLakhs, setPendingHighBidLakhs] = useState<number | null>(null);

  // Smooth 100ms local countdown interpolation synced with server TIMER_UPDATED
  const [displayMs, setDisplayMs] = useState(liveRemainingMs);
  useEffect(() => {
    setDisplayMs(liveRemainingMs);
  }, [liveRemainingMs]);

  useEffect(() => {
    if (!room || room.phase === 'PAUSED' || room.phase === 'LOBBY' || room.phase === 'COMPLETED') {
      return;
    }
    const id = setInterval(() => {
      setDisplayMs((prev) => Math.max(0, prev - 100));
    }, 100);
    return () => clearInterval(id);
  }, [room?.phase]);

  if (!room || !user) return null;

  const myParticipant = room.participants.find((p) => p.userId === user.id);
  const myFranchiseId = myParticipant?.franchiseId ?? null;
  const myFranchise = myFranchiseId ? room.franchises[myFranchiseId] : null;
  const isHost = room.hostUserId === user.id;
  const player = room.currentPlayer;

  const canBidPhase =
    room.phase === 'BIDDING' || room.phase === 'GOING_ONCE' || room.phase === 'GOING_TWICE';

  const getBidDisabledReason = (amountLakhs: number): string | null => {
    if (!myFranchise || !myFranchiseId) return 'Spectating (no franchise)';
    if (!player) return 'No active player';
    if (!canBidPhase) return `Wait for bidding (${room.phase})`;
    if (room.highestBidderFranchiseId === myFranchiseId) return 'You hold highest bid';
    if (myFranchise.squadCount >= room.config.maxSquadSize) return 'Squad is full';
    if (player.isOverseas && myFranchise.overseasCount >= room.config.maxOverseas) {
      return `Overseas limit (${room.config.maxOverseas}) reached`;
    }
    const remainingMandatory = Math.max(0, room.config.minSquadSize - (myFranchise.squadCount + 1));
    const reserveNeeded = remainingMandatory * 30;
    if (amountLakhs > myFranchise.remainingPurseLakhs) return 'Insufficient purse';
    if (myFranchise.remainingPurseLakhs - amountLakhs < reserveNeeded) {
      return `Need ₹${reserveNeeded}L reserve for ${remainingMandatory} slots`;
    }
    return null;
  };

  const nextBid = player
    ? getNextLegalBid(
        room.currentBidLakhs,
        player.basePriceLakhs,
        room.highestBidderFranchiseId !== null,
        room.config.bidSlabs
      )
    : 0;

  const executeBid = async (amountLakhs: number) => {
    if (!myFranchiseId || biddingBusy) return;
    soundEngine.unlockAndStartAmbience();
    soundEngine.playUiClick();
    setBiddingBusy(true);
    setPendingHighBidLakhs(null);
    const clientBidId = `bid-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await socketClient.emit('BID_SUBMITTED', {
      roomId: room.roomId,
      franchiseId: myFranchiseId,
      amountLakhs,
      clientBidId,
    });
    setBiddingBusy(false);
  };

  const requestBidWithGuard = (amountLakhs: number, isJump = false) => {
    // Protect mobile/touch users against accidental huge jump bids >= ₹5Cr when jumping
    if (isJump && amountLakhs >= 500 && amountLakhs - nextBid >= 50) {
      setPendingHighBidLakhs(amountLakhs);
      return;
    }
    void executeBid(amountLakhs);
  };

  const handleCustomBid = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(customBidLakhs));
    if (!Number.isFinite(val) || val < nextBid || val % 5 !== 0) {
      showToast(`Enter a multiple of ₹5L at least ₹${nextBid}L`, 'error');
      return;
    }
    requestBidWithGuard(val, val - nextBid >= 100);
    setCustomBidLakhs('');
  };

  const handleLeave = async () => {
    await socketClient.emit('ROOM_LEAVE', { roomId: room.roomId });
    socketClient.disconnect();
    setRoomSnapshot(null);
  };

  const togglePause = async () => {
    const ev = room.phase === 'PAUSED' ? 'AUCTION_RESUME' : 'AUCTION_PAUSE';
    const res = await socketClient.emit<{ ok: boolean; error?: string }>(ev, {
      roomId: room.roomId,
    });
    if (!res.ok && res.error) showToast(res.error, 'error');
  };

  const timerSec = (displayMs / 1000).toFixed(1);
  const timerPct = Math.min(100, (displayMs / (room.config.timerDurationSec * 1000)) * 100);
  const highestMeta = room.highestBidderFranchiseId
    ? FRANCHISES[room.highestBidderFranchiseId]
    : null;
  const isWatched = player ? watchlistIds.includes(player.id) : false;

  const reasonNext = getBidDisabledReason(nextBid);
  const jump50 = nextBid + 50;
  const reason50 = getBidDisabledReason(jump50);
  const jump100 = nextBid + 100;
  const reason100 = getBidDisabledReason(jump100);

  return (
    <div className="pointer-events-none relative z-10 flex h-[100dvh] w-screen flex-col justify-between overflow-hidden p-2 sm:p-3 lg:p-4">
      {/* TOP BROADCAST BAR (Responsive across Mobile, Tablet, Desktop) */}
      <header className="pointer-events-auto shrink-0 flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#070d1e]/92 px-2.5 sm:px-3.5 py-2 backdrop-blur-md shadow-lg">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {myFranchiseId && <FranchiseLogo franchiseId={myFranchiseId} size="sm" />}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="hidden sm:inline font-display text-lg font-extrabold tracking-wider text-white">
                {room.roomName}
              </span>
              <span className="sm:hidden font-display text-sm font-extrabold tracking-wider text-white">
                {myFranchiseId ?? 'SPEC'}
              </span>
              <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                {room.roomCode}
              </span>
              {room.currentCategory && (
                <span className="hidden lg:inline-block rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  {room.currentPlayer?.setCode ? `${room.currentPlayer.setCode} • ` : ''}
                  {CATEGORY_LABELS[room.currentCategory]}
                  {room.isAcceleratedRound ? ' • ACCELERATED' : ''}
                  {room.config.simulationMode === 'HISTORICAL_REPLAY' ? ' • OFFICIAL REPLAY' : ''}
                </span>
              )}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
              Lot {Math.min(room.currentLotIndex + 1, Math.max(1, room.totalLots))}/{room.totalLots}
              {' • '}
              {myFranchise
                ? `${formatCroresFull(myFranchise.remainingPurseLakhs)} (${myFranchise.squadCount}/${room.config.maxSquadSize})`
                : 'Spectator'}
            </div>
          </div>
        </div>

        {/* Camera Selector + Tools */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Desktop Camera Strip */}
          <div className="hidden xl:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1">
            <Camera className="w-3.5 h-3.5 text-amber-400 mx-1" />
            {CAMERA_OPTIONS.map((c) => (
              <button
                key={c.mode}
                type="button"
                onClick={() => setCameraMode(c.mode)}
                className={`rounded px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
                  cameraMode === c.mode
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Compact Camera Dropdown for Tablet / Mobile */}
          <select
            aria-label="Camera angle"
            value={cameraMode}
            onChange={(e) => setCameraMode(e.target.value as CameraMode)}
            className="xl:hidden rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[10px] sm:text-xs font-semibold text-slate-200 max-w-[104px] sm:max-w-none"
          >
            {CAMERA_OPTIONS.map((c) => (
              <option key={c.mode} value={c.mode}>
                Cam: {c.label}
              </option>
            ))}
          </select>

          {isHost && room.phase !== 'COMPLETED' && (
            <button
              type="button"
              onClick={() => void togglePause()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 sm:px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
              title={room.phase === 'PAUSED' ? 'Resume Auction' : 'Pause Auction'}
            >
              {room.phase === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Pause</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setSquadModalOpen(true)}
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-amber-400" />
            Squads
          </button>

          <button
            type="button"
            onClick={() => setScoutingOpen(true, player?.id ?? null)}
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            Scout
          </button>

          <button
            type="button"
            onClick={() => setRecorderOpen(true)}
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-red-400/50 cursor-pointer"
            title="Record 3D Canvas or Screen"
          >
            <Video className="w-3.5 h-3.5 text-red-400" />
            Record
          </button>

          {!audioUnlocked && (
            <button
              type="button"
              onClick={() => {
                unlockArenaAudio();
                soundEngine.playUiClick();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-bold text-slate-950 transition cursor-pointer shadow"
              title="Enable Arena Audio, Broadcast Music & Crowd Ambience"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Enable Audio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              unlockArenaAudio();
              setAudioSetting({ isMuted: !isMuted });
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
            title="Graphics & Audio Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRightDrawerOpen(!rightDrawerOpen)}
            className="hidden lg:inline-flex rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
            title="Toggle Comms & Chat"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <div className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[10px]">
            {connectionStatus === 'connected' ? (
              <Wifi className="w-3 h-3 text-emerald-400" />
            ) : (
              <WifiOff className="w-3 h-3 text-amber-400" />
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleLeave()}
            className="rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
            title="Leave Auction"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MIDDLE ROW */}
      <div className="flex flex-1 items-stretch justify-between gap-3 my-1.5 sm:my-2 min-h-0 overflow-hidden">
        {/* DESKTOP LEFT 10-FRANCHISE STRIP */}
        <aside className="pointer-events-auto hidden lg:flex w-60 shrink-0 flex-col gap-1 rounded-xl border border-slate-800/90 bg-[#070c18]/86 p-2 backdrop-blur-md h-full max-h-full overflow-y-auto">
          <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Franchises • Purse & Squad
          </div>
          {FRANCHISE_IDS.map((id) => {
            const f = room.franchises[id];
            const meta = FRANCHISES[id];
            const isHighest = room.highestBidderFranchiseId === id;
            const isMine = myFranchiseId === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFocusedFranchiseId(id);
                  setCameraMode('FRANCHISE_REACTION');
                }}
                className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                  isHighest
                    ? 'border-amber-400 bg-amber-500/15 shadow'
                    : isMine
                      ? 'border-sky-500/50 bg-sky-500/10'
                      : 'border-slate-800/70 bg-slate-900/55 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FranchiseLogo franchiseId={id} size="xs" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-bold text-white">
                      <span>{meta.shortName}</span>
                      {f.isAI ? (
                        <span className="text-[9px] font-normal text-slate-400">AI</span>
                      ) : (
                        <span className="text-[9px] font-semibold text-emerald-400">LIVE</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {f.squadCount}/{room.config.maxSquadSize} • OS {f.overseasCount}/{room.config.maxOverseas}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num text-xs font-bold text-amber-300">
                  {formatLakhs(f.remainingPurseLakhs)}
                </div>
              </button>
            );
          })}
        </aside>

        {/* CENTER STAGE VIEWPORT (or Mobile Switchable Panel) */}
        <div className="flex-1 flex flex-col items-center justify-center min-w-0 min-h-0">
          {/* MOBILE SUB-PANELS WHEN TEAMS OR COMMS SELECTED */}
          {mobilePanel === 'TEAMS' && (
            <div className="lg:hidden pointer-events-auto w-full h-full overflow-y-auto rounded-2xl border border-slate-700 bg-[#070d1e]/95 p-3 space-y-2 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  All 10 Franchises • Live Purse & Squads
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryModalOpen(true)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    History
                  </button>
                  <button
                    type="button"
                    onClick={() => setSquadModalOpen(true)}
                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                  >
                    Full Squads
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FRANCHISE_IDS.map((id) => {
                  const f = room.franchises[id];
                  const meta = FRANCHISES[id];
                  const isHighest = room.highestBidderFranchiseId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setFocusedFranchiseId(id);
                        setCameraMode('FRANCHISE_REACTION');
                        setMobilePanel('ARENA');
                      }}
                      className={`flex items-center justify-between rounded-xl border p-2.5 text-left ${
                        isHighest
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FranchiseLogo franchiseId={id} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{meta.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {f.squadCount}/{room.config.maxSquadSize} Players • {f.overseasCount}/{room.config.maxOverseas} OS
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num text-xs font-extrabold text-amber-300 shrink-0 ml-2">
                        {formatLakhs(f.remainingPurseLakhs)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mobilePanel === 'COMMS' && (
            <div className="lg:hidden pointer-events-auto w-full h-full overflow-y-auto rounded-2xl border border-slate-700 bg-[#070d1e]/95 p-3 space-y-3 backdrop-blur-md">
              <VoiceChatPanel />
              <RoomChat compact />
            </div>
          )}

          {/* MAIN AUCTION BANNERS (Visible on Desktop OR Mobile Arena Tab) */}
          {(mobilePanel === 'ARENA' || typeof window === 'undefined') && (
            <AnimatePresence mode="wait">
              {room.phase === 'INTRODUCING' && player && (
                <motion.div
                  key={`intro-${player.id}`}
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  className="pointer-events-auto rounded-2xl border border-sky-300/40 bg-gradient-to-br from-[#091c46]/95 via-[#0d2760]/95 to-[#06122e]/95 p-3.5 sm:p-5 shadow-2xl backdrop-blur-md max-w-3xl w-full max-h-full overflow-y-auto"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
                    <span className="rounded bg-white px-2 py-0.5 text-[10px] font-black tracking-widest uppercase text-[#091c46]">
                      Lot {Math.min(room.currentLotIndex + 1, Math.max(1, room.totalLots))} • Player Introduction
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                      {player.setCode ?? 'AUCTION'} • {player.isCapped ? 'Capped' : 'Uncapped'} •{' '}
                      {player.isOverseas ? 'Overseas' : 'Indian'}
                    </span>
                  </div>

                  {/* 3-Column Broadcast Showcase Layout: Left Photo/Identity, Center Rating/Key Stats, Right Base/Team */}
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
                    {/* LEFT: Verified Portrait + Identity */}
                    <div className="md:col-span-5 flex items-center gap-3 min-w-0">
                      <PlayerPortrait player={player} size="lg" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-sky-200 flex items-center gap-1">
                          <span>{getCountryMeta(player.nationality).flag}</span>
                          <span className="truncate">{player.nationality}</span>
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white truncate">
                          {player.fullName}
                        </h2>
                        <div className="text-xs font-bold text-amber-300">
                          {player.role.replace('_', ' ')} • Age {player.ageAtAuction ?? 'N/A'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-300 truncate">
                          {[player.battingStyle, player.bowlingStyle].filter(Boolean).join(' • ') || 'Cricket Specialist'}
                        </div>
                        {player.stateAssociation && (
                          <div className="text-[10px] text-sky-300/90 mt-0.5 truncate">
                            {player.stateAssociation}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* CENTER: Circular Rating / 100 + Role Metrics */}
                    <div className="md:col-span-4 flex flex-col gap-2 border-y md:border-y-0 md:border-x border-white/15 py-2.5 md:py-0 md:px-3">
                      <PlayerRatingBadge
                        rating={player.rating}
                        size="md"
                        onClick={() => setPlayerProfileOpen(true)}
                      />
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          [
                            player.role === 'BOWLER' ? 'Bowling' : 'Batting',
                            player.role === 'BOWLER'
                              ? (player.rating?.bowlingSubRating ?? '-')
                              : (player.rating?.battingSubRating ?? '-'),
                          ],
                          ['Form', player.rating?.recentFormScore ?? 'N/A'],
                          ['Impact', player.rating?.matchImpactScore ?? '-'],
                        ].map(([lbl, val]) => (
                          <div key={String(lbl)} className="rounded-lg bg-white/8 px-1.5 py-1 border border-white/10">
                            <div className="text-[9px] uppercase text-sky-300">{lbl}</div>
                            <div className="font-mono-num text-xs font-extrabold text-white">{val}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* RIGHT: Auction Reserve Price & Franchise Context */}
                    <div className="md:col-span-3 flex md:flex-col justify-between md:justify-center gap-2 text-left md:text-right">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          Reserve Price
                        </div>
                        <div className="font-mono-num text-xl sm:text-2xl font-black text-white">
                          {formatLakhs(player.basePriceLakhs)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          Prev. Team
                        </div>
                        <div className="font-mono-num text-xs font-bold text-amber-300">
                          {player.recentStats?.team ?? (player.previousTeams[0] || 'New / N/A')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* BOTTOM: Competition-Isolated Career & Recent Form Strip */}
                  <div className="mt-3 pt-2.5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                    {[
                      [
                        'IPL Matches',
                        player.careerStats.matches ?? player.iplCaps ?? 'Unavailable',
                      ],
                      player.role === 'BOWLER'
                        ? ['IPL Wickets', player.careerStats.wickets ?? 'Unavailable']
                        : ['IPL Runs', player.careerStats.runs ?? 'Unavailable'],
                      player.role === 'BOWLER'
                        ? ['IPL Economy', player.careerStats.economy ?? 'Unavailable']
                        : [
                            'Bat Avg / SR',
                            player.careerStats.runs !== null
                              ? `${player.careerStats.battingAvg ?? '-'} / ${player.careerStats.strikeRate ?? '-'}`
                              : 'Unavailable',
                          ],
                      [
                        player.t20iStats?.matches
                          ? 'T20I Matches'
                          : player.domesticT20Stats?.competitionLabel ?? 'Domestic T20',
                        player.t20iStats?.matches ??
                          player.domesticT20Stats?.matches ??
                          'Unavailable',
                      ],
                      [
                        'Recent Form',
                        player.recentForm?.trend
                          ? player.recentForm.trend.replace('_', ' ')
                          : 'Unavailable',
                      ],
                    ].map(([k, v]) => (
                      <div key={String(k)} className="rounded-lg border border-white/15 bg-white/5 py-1.5 px-2">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-sky-300 truncate">{k}</div>
                        <div className="font-mono-num text-xs font-extrabold text-white mt-0.5 truncate">{v}</div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {room.phase === 'RTM_DECISION' && room.rtmPending && player && (
                <motion.div
                  key={`rtm-${player.id}`}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="pointer-events-auto rounded-2xl border-2 border-amber-400/80 bg-[#0b1222]/95 px-5 py-4 text-center shadow-2xl backdrop-blur-md max-w-md w-full"
                >
                  <div className="text-xs font-bold tracking-[0.2em] uppercase text-amber-400">
                    Right To Match (RTM) • {room.rtmPending.eligibleFranchiseId}
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white">
                    {player.fullName} @ {formatCroresFull(room.rtmPending.matchedAmountLakhs)}
                  </div>
                  <div className="mt-1 text-xs text-slate-300">
                    {room.rtmPending.stage === 'AWAITING_RTM'
                      ? `Highest bidder: ${room.rtmPending.highestBidderFranchiseId}. Waiting for ${room.rtmPending.eligibleFranchiseId} RTM call...`
                      : `${room.rtmPending.eligibleFranchiseId} exercised RTM! ${room.rtmPending.highestBidderFranchiseId} may make one final counter-bid.`}
                  </div>
                  {room.rtmPending.stage === 'AWAITING_RTM' &&
                    myFranchiseId === room.rtmPending.eligibleFranchiseId && (
                      <div className="mt-3 flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void socketClient.emit('RTM_DECISION', {
                              roomId: room.roomId,
                              accept: true,
                            })
                          }
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                        >
                          Use RTM Card
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void socketClient.emit('RTM_DECISION', {
                              roomId: room.roomId,
                              accept: false,
                            })
                          }
                          className="rounded-lg border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  {room.rtmPending.stage === 'AWAITING_COUNTER' &&
                    myFranchiseId === room.rtmPending.highestBidderFranchiseId && (
                      <div className="mt-3 flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void socketClient.emit('RTM_DECISION', {
                              roomId: room.roomId,
                              accept: true,
                              counterAmountLakhs: room.rtmPending!.matchedAmountLakhs + 50,
                            })
                          }
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                        >
                          Raise +₹50L
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void socketClient.emit('RTM_DECISION', {
                              roomId: room.roomId,
                              accept: false,
                            })
                          }
                          className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          Concede
                        </button>
                      </div>
                    )}
                </motion.div>
              )}

              {room.phase === 'SOLD' && player && highestMeta && (
                <motion.div
                  key={`sold-${player.id}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="pointer-events-auto rounded-2xl border-2 border-emerald-400/70 bg-[#07111a]/92 px-6 sm:px-8 py-4 sm:py-5 text-center shadow-2xl backdrop-blur-md"
                >
                  <div className="text-[11px] font-bold tracking-[0.25em] uppercase text-emerald-400">
                    Hammer Down • Confirmed Sale
                  </div>
                  <div className="mt-1 font-display text-2xl sm:text-4xl font-extrabold text-white">
                    SOLD TO {highestMeta.name.toUpperCase()}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-3">
                    <FranchiseLogo franchiseId={highestMeta.id} size="md" />
                    <span className="font-mono-num text-2xl sm:text-3xl font-extrabold text-amber-400">
                      {formatCroresFull(room.currentBidLakhs)}
                    </span>
                  </div>
                </motion.div>
              )}

              {room.phase === 'UNSOLD' && player && (
                <motion.div
                  key={`unsold-${player.id}`}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-auto rounded-2xl border border-red-500/50 bg-[#140a0e]/90 px-8 py-4 text-center shadow-2xl backdrop-blur-md"
                >
                  <div className="font-display text-3xl font-extrabold tracking-wider text-red-400">
                    UNSOLD
                  </div>
                  <div className="text-xs text-slate-300 mt-1">{player.fullName}</div>
                </motion.div>
              )}

              {room.phase === 'COMPLETED' && (
                <motion.div
                  key="completed"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="pointer-events-auto rounded-2xl border border-amber-500/50 bg-[#080d1a]/95 p-6 text-center max-w-md shadow-2xl"
                >
                  <div className="font-display text-3xl font-extrabold text-amber-400">
                    AUCTION COMPLETED
                  </div>
                  <p className="mt-2 text-xs text-slate-300">
                    All lots have been processed and persisted in the database. Open Squads to inspect all 10 final rosters.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSquadModalOpen(true)}
                    className="mt-4 rounded-lg bg-amber-500 hover:bg-amber-400 px-5 py-2 text-xs font-bold uppercase text-slate-950 cursor-pointer"
                  >
                    View Final Squads
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>

        {/* DESKTOP RIGHT COMMS DRAWER */}
        {rightDrawerOpen && (
          <aside className="pointer-events-auto hidden lg:flex w-72 shrink-0 flex-col gap-2.5 h-full max-h-full overflow-y-auto">
            <VoiceChatPanel />
            <RoomChat compact />
          </aside>
        )}
      </div>

      {/* BOTTOM DOCK: CAPTIONS + LIVE PLAYER & TOUCH BIDDING CONSOLE + MOBILE NAV */}
      <div className="shrink-0 space-y-1.5 sm:space-y-2 pb-safe">
        {auctioneerCaption && (
          <div className="mx-auto max-w-2xl rounded-full border border-amber-500/25 bg-[#060a14]/88 px-3.5 py-1 text-center text-[11px] sm:text-xs text-amber-200/95 backdrop-blur-md truncate">
            <span className="font-semibold text-amber-400 mr-1.5">Auctioneer:</span>
            {auctioneerCaption}
          </div>
        )}

        {/* High Jump Bid Confirmation Prompt */}
        {pendingHighBidLakhs !== null && player && (
          <div className="pointer-events-auto mx-auto max-w-md rounded-xl border border-amber-400/70 bg-[#0b1327]/95 p-3 shadow-2xl flex items-center justify-between gap-3">
            <div className="text-xs text-white">
              Confirm high jump bid <span className="font-mono-num font-bold text-amber-300">{formatCroresFull(pendingHighBidLakhs)}</span> for {player.fullName}?
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void executeBid(pendingHighBidLakhs)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setPendingHighBidLakhs(null)}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {player && room.phase !== 'COMPLETED' && (
          <div className="pointer-events-auto mx-auto w-full max-w-7xl rounded-2xl border border-slate-800/95 bg-[#070c18]/92 px-3 sm:px-4 py-2.5 sm:py-3 backdrop-blur-md shadow-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4 items-center">
              {/* Left 5 cols: Portrait, Name, Rating Ring & Quick Profile Button */}
              <div className="lg:col-span-5 flex items-center justify-between gap-2.5 min-w-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <PlayerPortrait player={player} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display text-lg sm:text-2xl font-extrabold tracking-wide text-white truncate">
                        {player.fullName}
                      </h2>
                      <button
                        type="button"
                        onClick={() => void toggleWatchlist(player.id)}
                        className="text-slate-400 hover:text-amber-400 cursor-pointer shrink-0"
                        title={isWatched ? 'Remove from watchlist' : 'Add to watchlist'}
                      >
                        <Star className={`w-4 h-4 ${isWatched ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] sm:text-xs text-slate-300">
                      <span>{player.nationality}</span>
                      <span>• {player.role.replace('_', ' ')}</span>
                      <span>• Base {formatLakhs(player.basePriceLakhs)}</span>
                    </div>
                    <div className="hidden sm:flex flex-wrap gap-2.5 font-mono-num text-[11px] text-slate-400 mt-0.5">
                      <span>
                        IPL: {player.careerStats.matches ?? player.iplCaps ?? 'N/A'}M
                        {player.role === 'BOWLER'
                          ? player.careerStats.wickets !== null
                            ? ` / ${player.careerStats.wickets}W`
                            : ''
                          : player.careerStats.runs !== null
                            ? ` / ${player.careerStats.runs}R`
                            : ''}
                      </span>
                      <span>• {player.rating?.evaluatedCompetition ?? 'Verified'}</span>
                    </div>
                  </div>
                </div>

                {/* Clickable Rating Badge + Full Stats Trigger */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <PlayerRatingBadge
                    rating={player.rating}
                    size="sm"
                    onClick={() => setPlayerProfileOpen(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setPlayerProfileOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-1.5 text-[10px] sm:text-xs font-bold text-sky-300 cursor-pointer"
                    title="Inspect Full Cricket Stats, Recent Form & Rating Breakdown"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Stats & Rating</span>
                  </button>
                </div>
              </div>

              {/* Center 3 cols: Live Bid, Highest Bidder & Countdown */}
              <div className="lg:col-span-3 border-y lg:border-y-0 lg:border-x border-slate-800 py-1.5 lg:py-0 lg:px-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {room.highestBidderFranchiseId ? 'Current Highest Bid' : 'Opening Base Price'}
                    </div>
                    <div className="font-mono-num text-xl sm:text-2xl font-extrabold text-amber-400 leading-tight">
                      {formatCroresFull(room.currentBidLakhs)}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {highestMeta ? (
                      <div className="flex items-center gap-1.5">
                        <FranchiseLogo franchiseId={highestMeta.id} size="xs" />
                        <span className="text-xs font-bold text-white hidden sm:inline">
                          {highestMeta.shortName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-500">No bids</span>
                    )}
                    <div className="text-right">
                      <div
                        className={`font-mono-num text-base sm:text-lg font-extrabold leading-tight ${
                          displayMs <= 3500 && canBidPhase ? 'text-red-400' : 'text-slate-100'
                        }`}
                      >
                        {room.phase === 'INTRODUCING'
                          ? 'INTRO'
                          : room.phase === 'PAUSED'
                            ? 'PAUSED'
                            : `${timerSec}s`}
                      </div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                        {room.phase.replace('_', ' ')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      displayMs <= 3500 ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${canBidPhase ? timerPct : 100}%` }}
                  />
                </div>
              </div>

              {/* Right 4 cols: Touch-Friendly Legal Bidding Controls */}
              <div className="lg:col-span-4 space-y-1.5 sm:space-y-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={Boolean(reasonNext) || biddingBusy}
                    onClick={() => requestBidWithGuard(nextBid, false)}
                    title={reasonNext ?? `Bid ${formatLakhs(nextBid)}`}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] disabled:bg-slate-800 disabled:text-slate-500 py-2 px-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-950 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Gavel className="w-4 h-4" />
                    Bid {formatLakhs(nextBid)}
                  </button>

                  {room.config.allowCustomBid && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(reason50) || biddingBusy}
                        onClick={() => requestBidWithGuard(jump50, true)}
                        title={reason50 ?? `Jump bid ${formatLakhs(jump50)}`}
                        className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 hover:border-amber-500 disabled:opacity-40 px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {formatLakhs(jump50)}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(reason100) || biddingBusy}
                        onClick={() => requestBidWithGuard(jump100, true)}
                        title={reason100 ?? `Jump bid ${formatLakhs(jump100)}`}
                        className="hidden sm:inline-flex items-center min-h-[44px] rounded-xl border border-slate-700 bg-slate-900 hover:border-amber-500 disabled:opacity-40 px-2.5 py-2 text-xs font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {formatLakhs(jump100)}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  {room.config.allowCustomBid && (
                    <form onSubmit={handleCustomBid} className="hidden sm:flex gap-1.5 flex-1">
                      <input
                        type="number"
                        min={nextBid}
                        step={5}
                        value={customBidLakhs}
                        onChange={(e) => setCustomBidLakhs(e.target.value)}
                        placeholder={`Custom ≥ ${nextBid}L`}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-mono-num text-white focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={Boolean(reasonNext) || biddingBusy}
                        className="rounded-md bg-slate-200 hover:bg-white disabled:opacity-40 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                      >
                        Go
                      </button>
                    </form>
                  )}
                  <div className="text-[11px] text-right truncate flex-1 sm:flex-initial sm:max-w-[200px]">
                    {bidError ? (
                      <span className="text-red-400">{bidError}</span>
                    ) : reasonNext ? (
                      <span className="text-slate-400">{reasonNext}</span>
                    ) : (
                      <span className="text-emerald-400">Ready to bid</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MOBILE & TABLET DEDICATED BOTTOM NAVIGATION (< lg) */}
        <nav className="pointer-events-auto lg:hidden grid grid-cols-6 gap-1 rounded-xl border border-slate-800 bg-[#070d1e]/95 p-1 backdrop-blur-md">
          {[
            { id: 'ARENA', label: 'Arena', icon: Gavel, active: mobilePanel === 'ARENA', onClick: () => setMobilePanel('ARENA') },
            { id: 'PROFILE', label: 'Stats', icon: UserCheck, active: playerProfileOpen, onClick: () => setPlayerProfileOpen(true) },
            { id: 'TEAMS', label: 'Teams', icon: Users, active: mobilePanel === 'TEAMS', onClick: () => setMobilePanel('TEAMS') },
            { id: 'SCOUT', label: 'Scout', icon: Compass, active: false, onClick: () => setScoutingOpen(true, player?.id ?? null) },
            { id: 'COMMS', label: 'Chat', icon: MessageSquare, active: mobilePanel === 'COMMS', onClick: () => setMobilePanel('COMMS') },
            { id: 'RECORD', label: 'Record', icon: Video, active: recorderOpen, onClick: () => setRecorderOpen(true) },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-bold transition cursor-pointer ${
                  item.active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
