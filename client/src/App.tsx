import { useEffect } from 'react';
import { useGameStore } from './store/useGameStore';
import { AuthScreen } from './components/AuthScreen';
import { LobbyHub } from './components/LobbyHub';
import { RoomLobby } from './components/RoomLobby';
import { AuctionHUD } from './components/AuctionHUD';
import { AuctionScene3D } from './three/AuctionScene3D';
import { ScoutingModal } from './components/ScoutingModal';
import { SquadDashboardModal } from './components/SquadDashboardModal';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { ArenaRecorderModal } from './components/ArenaRecorder';

export function App() {
  const {
    user,
    authLoading,
    room,
    toastMessage,
    playerProfileOpen,
    recorderOpen,
    setPlayerProfileOpen,
    setRecorderOpen,
    initAuth,
  } = useGameStore();

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  return (
    <div className="relative min-h-screen bg-[#060a14] text-slate-100">
      {authLoading ? (
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-center space-y-2">
            <div className="font-display text-3xl font-extrabold tracking-wider text-amber-400">
              IPL AUCTION ARENA
            </div>
            <div className="text-xs text-slate-400">Restoring authenticated session...</div>
          </div>
        </div>
      ) : !user ? (
        <AuthScreen />
      ) : !room ? (
        <LobbyHub />
      ) : (
        <div className="relative min-h-screen w-screen overflow-hidden">
          {/* Persistent 3D AAA Venue rendered behind both Lobby & Live Auction */}
          <AuctionScene3D />

          {room.status === 'WAITING' ? <RoomLobby /> : <AuctionHUD />}
        </div>
      )}

      {/* Shared Modals */}
      <ScoutingModal />
      <SquadDashboardModal />
      <SettingsModal />
      <HistoryModal />
      {playerProfileOpen && room?.currentPlayer && (
        <PlayerProfileModal
          player={room.currentPlayer}
          initialTab="OVERVIEW"
          onClose={() => setPlayerProfileOpen(false)}
        />
      )}
      <ArenaRecorderModal open={recorderOpen} onClose={() => setRecorderOpen(false)} />

      {/* Global Toast Feedback */}
      {toastMessage && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-[60]">
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${
              toastMessage.tone === 'error'
                ? 'border-red-500/50 bg-red-950/90 text-red-200'
                : toastMessage.tone === 'success'
                  ? 'border-emerald-500/50 bg-emerald-950/90 text-emerald-200'
                  : 'border-amber-500/40 bg-slate-900/95 text-slate-100'
            }`}
          >
            {toastMessage.text}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
