import { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Trophy, Users, Volume2 } from 'lucide-react';
import { FRANCHISE_LIST } from '@shared/franchises';
import type { FranchiseId } from '@shared/types';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';

export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [preferredFranchise, setPreferredFranchise] = useState<FranchiseId | null>('CSK');
  const [submitting, setSubmitting] = useState(false);

  const { login, register, authError } = useGameStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    if (mode === 'login') {
      await login(identifier, password);
    } else {
      await register({
        username,
        email,
        password,
        displayName: displayName || username,
        preferredFranchise,
      });
    }
    setSubmitting(false);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060a14] text-slate-100 flex items-center justify-center p-4 lg:p-8">
      {/* Subtle luxury venue atmospheric backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 20%, rgba(212, 175, 55, 0.12), transparent 45%), radial-gradient(circle at 80% 78%, rgba(30, 58, 138, 0.18), transparent 50%)',
        }}
      />

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Broadcast Editorial Intro */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold tracking-widest text-amber-300 uppercase">
            <Trophy className="w-3.5 h-3.5" />
            Authoritative Multiplayer 3D Auction
          </div>

          <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight leading-[0.95] text-white">
            IPL FRANCHISE
            <span className="block text-amber-400">AUCTION ARENA</span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-lg">
            Step onto the live auction floor with up to 10 human franchise managers and intelligent AI bidders. Built on verified IPL career data, official bid slabs, real-time Socket.IO synchronization, and a full 3D broadcast hall.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <Users className="w-4 h-4 text-amber-400 mb-1.5" />
              <div className="text-xs font-semibold text-white">2–10 Real Players</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Live rooms, codes & AI backfill</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-xs font-semibold text-white">Server Authority</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Race-safe serialized bidding</div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <Volume2 className="w-4 h-4 text-sky-400 mb-1.5" />
              <div className="text-xs font-semibold text-white">3D Hall & Voice</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Cinematic cameras & TTS gavel</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {FRANCHISE_LIST.map((f) => (
              <FranchiseLogo key={f.id} franchiseId={f.id} size="xs" />
            ))}
          </div>
        </motion.div>

        {/* Right: Sign In / Create Account Panel */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="lg:col-span-6"
        >
          <div className="rounded-2xl border border-slate-800 bg-[#0b1120]/95 p-6 sm:p-8 shadow-2xl">
            <div className="flex rounded-lg bg-slate-900/90 p-1 mb-6 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 rounded-md py-2 text-xs font-semibold tracking-wider uppercase transition ${
                  mode === 'login'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 rounded-md py-2 text-xs font-semibold tracking-wider uppercase transition ${
                  mode === 'register'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {authError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'login' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. strategist_01"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="captain_arjun"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Arjun Mehta"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="arjun@franchise.in"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Preferred Franchise
                    </label>
                    <div className="grid grid-cols-5 gap-2">
                      {FRANCHISE_LIST.map((f) => {
                        const selected = preferredFranchise === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPreferredFranchise(f.id)}
                            className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[10px] font-semibold transition ${
                              selected
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <FranchiseLogo franchiseId={f.id} size="xs" />
                            <span>{f.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-3 text-sm font-bold tracking-wider uppercase text-slate-950 transition shadow-lg shadow-amber-500/15 cursor-pointer"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? 'Enter Auction Arena'
                    : 'Create Franchise Profile'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
