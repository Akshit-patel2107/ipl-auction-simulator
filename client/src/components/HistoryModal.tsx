import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatLakhs } from '@shared/rules';
import { api } from '../network/api';
import { useGameStore } from '../store/useGameStore';

interface HistoryItem {
  roomId: string;
  roomCode: string;
  roomName: string;
  myFranchiseId: string | null;
  totalPlayersSold: number;
  updatedAt: string;
  purchases: Array<{
    playerName: string;
    franchiseId: string;
    soldPriceLakhs: number;
  }>;
}

export function HistoryModal() {
  const { historyModalOpen, setHistoryModalOpen } = useGameStore();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!historyModalOpen) return;
    setLoading(true);
    api
      .getAuctionHistory()
      .then((res) => setItems((res as { history: HistoryItem[] }).history ?? []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [historyModalOpen]);

  if (!historyModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#080d19] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="font-display text-2xl font-extrabold text-white">
            COMPLETED AUCTION ARCHIVE
          </h2>
          <button
            type="button"
            aria-label="Close history modal"
            onClick={() => setHistoryModalOpen(false)}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="text-center text-xs text-slate-400 py-12">Loading database records...</div>
          ) : items.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-12">
              No completed auctions recorded for your account yet.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.roomId}
                className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-white">{item.roomName}</div>
                    <div className="text-[11px] text-slate-400">
                      Code {item.roomCode} • Your Franchise: {item.myFranchiseId ?? 'Spectator'} •{' '}
                      {item.totalPlayersSold} Players Sold
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {new Date(item.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                {item.purchases.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.purchases.slice(0, 8).map((p, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-300"
                      >
                        {p.playerName} → {p.franchiseId} ({formatLakhs(p.soldPriceLakhs)})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
