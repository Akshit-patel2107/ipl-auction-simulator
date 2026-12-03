import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Crown,
  LogOut,
  Play,
  Shield,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FRANCHISE_LIST } from '@shared/franchises';
import { formatLakhs } from '@shared/rules';
import type { FranchiseId } from '@shared/types';
import { socketClient } from '../network/socket';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';
import { RoomChat } from './RoomChat';
import { VoiceChatPanel } from './VoiceChatPanel';

export function RoomLobby() {
  const { room, user, connectionStatus, setRoomSnapshot, showToast } = useGameStore();
  const [starting, setStarting] = useState(false);

  if (!room || !user) return null;

  const myParticipant = room.participants.find((p) => p.userId === user.id);
  const isHost = room.hostUserId === user.id;

  const copyCode = () => {
    void navigator.clipboard?.writeText(room.roomCode);
    showToast(`Room code ${room.roomCode} copied`, 'success');
  };

  const selectFranchise = async (franchiseId: FranchiseId | null) => {
    const res = await socketClient.emit<{ ok: boolean; error?: string }>('FRANCHISE_SELECT', {
      roomId: room.roomId,
      franchiseId,
    });
    if (!res.ok && res.error) showToast(res.error, 'error');
  };

  const toggleReady = async () => {
    if (!myParticipant) return;
    const res = await socketClient.emit<{ ok: boolean; error?: string }>('PLAYER_READY', {
      roomId: room.roomId,
      isReady: !myParticipant.isReady,
    });
    if (!res.ok && res.error) showToast(res.error, 'error');
  };

  const startAuction = async () => {
    setStarting(true);
    const res = await socketClient.emit<{ ok: boolean; error?: string }>('AUCTION_START', {
      roomId: room.roomId,
    });
    setStarting(false);
    if (!res.ok && res.error) showToast(res.error, 'error');
  };

  const leaveRoom = async () => {
    await socketClient.emit('ROOM_LEAVE', { roomId: room.roomId });
    socketClient.disconnect();
    setRoomSnapshot(null);
  };

  const humanParticipants = room.participants.filter((p) => !p.isAI);

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-between p-4 lg:p-6 bg-gradient-to-b from-[#050811]/85 via-[#050811]/65 to-[#050811]/90 backdrop-blur-[2px]">
      {/* Top Bar */}
      <div className="mx-auto w-full max-w-7xl flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/90 bg-[#080d1a]/90 px-5 py-3.5 shadow-xl">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-display text-2xl font-extrabold tracking-wide text-white">
              {room.roomName}
            </span>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono-num text-xs font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
            >
              {room.roomCode}
              <Copy className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span>{room.config.seasonMode.replace(/_/g, ' ')}</span>
            <span>• {room.config.simulationMode === 'HISTORICAL_REPLAY' ? 'Historical Replay' : 'Custom Simulation'}</span>
            <span>• Cap: {formatLakhs(room.config.startingPurseLakhs)}</span>
            <span>• Squad: {room.config.minSquadSize}–{room.config.maxSquadSize}</span>
            <span>• Max OS: {room.config.maxOverseas}</span>
            <span>• {room.config.aiFill ? `AI Fill (${room.config.aiDifficulty})` : 'Humans Only'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs">
            {connectionStatus === 'connected' ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300 capitalize">{connectionStatus}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Room
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mx-auto w-full max-w-7xl my-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 cols: 10 IPL Franchise Seats */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-800/90 bg-[#080d1a]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white tracking-wide">
                SELECT YOUR IPL FRANCHISE TABLE
              </h2>
              <p className="text-xs text-slate-400">
                Duplicate franchises are locked server-side. Unclaimed seats will be managed by AI if enabled.
              </p>
            </div>
            {myParticipant?.franchiseId && (
              <button
                type="button"
                onClick={() => void selectFranchise(null)}
                className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
              >
                Release Seat
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FRANCHISE_LIST.map((f) => {
              const owner = room.participants.find((p) => p.franchiseId === f.id && !p.isAI);
              const fs = room.franchises[f.id];
              const isMine = owner?.userId === user.id;
              const takenByOther = Boolean(owner && !isMine);

              return (
                <button
                  key={f.id}
                  type="button"
                  disabled={takenByOther}
                  onClick={() => void selectFranchise(f.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                    isMine
                      ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/10 cursor-pointer'
                      : takenByOther
                        ? 'border-slate-800 bg-slate-900/40 opacity-65 cursor-not-allowed'
                        : 'border-slate-800 bg-slate-900/75 hover:border-slate-600 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FranchiseLogo franchiseId={f.id} size="md" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-white truncate">{f.name}</div>
                      <div className="text-[11px] text-amber-300/90 font-mono-num">
                        Purse {formatLakhs(fs.remainingPurseLakhs)} • {fs.retainedCount}/{room.config.maxSquadSize} Ret • {room.config.maxOverseas - fs.overseasCount} OS Left
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{f.strategyLabel}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {isMine ? (
                      <span className="inline-block rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-950">
                        Your Seat
                      </span>
                    ) : owner ? (
                      <span className="inline-block rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {owner.displayName}
                      </span>
                    ) : (
                      <span className="inline-block rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400">
                        {room.config.aiFill ? 'Open / AI' : 'Open'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 4 cols: Participants, Ready/Start, Voice & Chat */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-800/90 bg-[#080d1a]/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-200">
                <Users className="w-3.5 h-3.5 text-amber-400" />
                Managers ({humanParticipants.length}/{room.config.maxHumans})
              </span>
              <span className="text-[11px] text-slate-400">
                {isHost ? 'You are Host' : 'Waiting for Host'}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {humanParticipants.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {p.franchiseId ? (
                      <FranchiseLogo franchiseId={p.franchiseId} size="xs" />
                    ) : (
                      <Shield className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-medium text-white truncate">
                        {p.displayName}
                        {p.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.isSpectator
                          ? 'Spectator'
                          : p.franchiseId
                            ? p.franchiseId
                            : 'Selecting franchise...'}
                      </div>
                    </div>
                  </div>
                  <div>
                    {!p.isConnected ? (
                      <span className="text-[10px] text-amber-400">Reconnecting</span>
                    ) : p.isHost ? (
                      <span className="text-[10px] font-semibold text-amber-300">HOST</span>
                    ) : p.isReady ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Ready
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">Not Ready</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex gap-2">
              {!isHost && !myParticipant?.isSpectator && (
                <button
                  type="button"
                  onClick={() => void toggleReady()}
                  className={`flex-1 rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    myParticipant?.isReady
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-200 text-slate-950 hover:bg-white'
                  }`}
                >
                  {myParticipant?.isReady ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void startAuction()}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-950 transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {starting ? 'Launching Hall...' : 'Start Live Auction'}
                </button>
              )}
            </div>
          </div>

          <VoiceChatPanel />
          <RoomChat compact />
        </div>
      </div>
    </div>
  );
}
