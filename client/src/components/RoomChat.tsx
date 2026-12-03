import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, VolumeX, Volume2 } from 'lucide-react';
import { socketClient } from '../network/socket';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';

export function RoomChat({ compact = false }: { compact?: boolean }) {
  const { room, chatMessages, connectionStatus, showToast } = useGameStore();
  const [text, setText] = useState('');
  const [chatMuted, setChatMuted] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !text.trim()) return;
    const content = text.trim();
    setText('');
    const res = await socketClient.emit<{ ok: boolean; error?: string }>('CHAT_MESSAGE', {
      roomId: room.roomId,
      content,
    });
    if (!res.ok && res.error) {
      showToast(res.error, 'error');
    }
  };

  return (
    <div
      className={`flex flex-col rounded-xl border border-slate-800/90 bg-[#080d19]/90 backdrop-blur-md ${
        compact ? 'h-60' : 'h-80'
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
          Room Chat
          <span
            className={`h-2 w-2 rounded-full ${
              connectionStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            title={`Socket: ${connectionStatus}`}
          />
        </div>
        <button
          type="button"
          onClick={() => setChatMuted(!chatMuted)}
          className="text-slate-400 hover:text-white cursor-pointer"
          title={chatMuted ? 'Show messages' : 'Hide messages'}
        >
          {chatMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {chatMuted ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
          Chat hidden
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 text-xs">
          {chatMessages.length === 0 ? (
            <div className="text-slate-500 text-center py-6">
              No messages yet. Say hello to the table.
            </div>
          ) : (
            chatMessages.map((m) => (
              <div key={m.id} className="leading-snug">
                <div className="flex items-center gap-1.5">
                  {m.franchiseId && <FranchiseLogo franchiseId={m.franchiseId} size="xs" />}
                  <span className="font-semibold text-slate-200">{m.displayName}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-300 pl-1 break-words">{m.content}</p>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      )}

      <form onSubmit={sendMessage} className="flex gap-1.5 border-t border-slate-800 p-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message franchise room..."
          maxLength={360}
          className="flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-slate-950 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
