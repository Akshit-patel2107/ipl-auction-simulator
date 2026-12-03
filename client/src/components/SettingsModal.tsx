import { useEffect, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import type { GraphicsQuality } from '@shared/types';
import { useGameStore } from '../store/useGameStore';
import { auctioneerVoice, type RankedVoiceOption } from '../audio/auctioneerVoice';

export function SettingsModal() {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    graphicsQuality,
    setGraphicsQuality,
    masterVolume,
    sfxVolume,
    ambienceVolume,
    musicVolume,
    voiceVolume,
    voiceEnabled,
    musicEnabled,
    sfxEnabled,
    ambienceEnabled,
    isMuted,
    audioUnlocked,
    voiceLanguage,
    selectedVoiceUri,
    speechRate,
    speechPitch,
    setAudioSetting,
    unlockArenaAudio,
  } = useGameStore();

  const [voices, setVoices] = useState<RankedVoiceOption[]>([]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    setVoices(auctioneerVoice.getRankedVoices(voiceLanguage));
    return auctioneerVoice.subscribeVoices(() => {
      setVoices(auctioneerVoice.getRankedVoices(voiceLanguage));
    });
  }, [settingsModalOpen, voiceLanguage]);

  if (!settingsModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#080d19] p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="font-display text-2xl font-extrabold text-white">
            GRAPHICS & AUDIO SETTINGS
          </h2>
          <button
            type="button"
            aria-label="Close settings modal"
            onClick={() => setSettingsModalOpen(false)}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Graphics Tier */}
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            3D Venue Graphics Quality
          </div>
          <p className="text-[11px] text-slate-400">
            Adjusts shadow resolution, DPR scaling, volumetric lights, secondary analysts, and Bloom/Vignette post-processing.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {(
              [
                ['LOW', 'Performance (Mobile)'],
                ['MEDIUM', 'Balanced'],
                ['HIGH', 'High Quality'],
                ['ULTRA', 'Ultra Cinema'],
              ] as Array<[GraphicsQuality, string]>
            ).map(([tier, label]) => (
              <button
                key={tier}
                type="button"
                onClick={() => setGraphicsQuality(tier)}
                className={`rounded-lg border py-2 px-2 text-xs font-bold transition cursor-pointer ${
                  graphicsQuality === tier
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Audio & Human Auctioneer Voice Controls */}
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Broadcast Audio & Human Auctioneer
            </span>
            <div className="flex items-center gap-3">
              {!audioUnlocked && (
                <button
                  type="button"
                  onClick={() => unlockArenaAudio()}
                  className="rounded-md bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 cursor-pointer"
                >
                  Enable Arena Audio
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMuted}
                  onChange={(e) => setAudioSetting({ isMuted: e.target.checked })}
                  className="accent-amber-500"
                />
                Mute All
              </label>
            </div>
          </div>

          {/* Channel Enable/Disable Switches */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
            {[
              ['Voice', voiceEnabled, (v: boolean) => setAudioSetting({ voiceEnabled: v })],
              ['Music', musicEnabled, (v: boolean) => setAudioSetting({ musicEnabled: v })],
              ['Gavel & SFX', sfxEnabled, (v: boolean) => setAudioSetting({ sfxEnabled: v })],
              ['Ambience', ambienceEnabled, (v: boolean) => setAudioSetting({ ambienceEnabled: v })],
            ].map(([lbl, active, toggle]) => (
              <button
                key={String(lbl)}
                type="button"
                onClick={() => (toggle as (v: boolean) => void)(!(active as boolean))}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-500'
                }`}
              >
                {active ? 'ON • ' : 'OFF • '}
                {lbl as string}
              </button>
            ))}
          </div>

          {[
            ['Master Volume', masterVolume, 0, 1, 0.05, (v: number) => setAudioSetting({ masterVolume: v }), `${Math.round(masterVolume * 100)}%`],
            ['Auctioneer Voice', voiceVolume, 0, 1, 0.05, (v: number) => setAudioSetting({ voiceVolume: v }), `${Math.round(voiceVolume * 100)}%`],
            ['Broadcast Music', musicVolume, 0, 1, 0.05, (v: number) => setAudioSetting({ musicVolume: v }), `${Math.round(musicVolume * 100)}%`],
            ['SFX & Gavel', sfxVolume, 0, 1, 0.05, (v: number) => setAudioSetting({ sfxVolume: v }), `${Math.round(sfxVolume * 100)}%`],
            ['Venue Ambience', ambienceVolume, 0, 1, 0.05, (v: number) => setAudioSetting({ ambienceVolume: v }), `${Math.round(ambienceVolume * 100)}%`],
            ['Voice Cadence', speechRate, 0.8, 1.25, 0.05, (v: number) => setAudioSetting({ speechRate: v }), `${speechRate.toFixed(2)}x`],
            ['Voice Tone', speechPitch, 0.85, 1.2, 0.05, (v: number) => setAudioSetting({ speechPitch: v }), `${speechPitch.toFixed(2)}`],
          ].map(([label, val, min, max, step, setter, display]) => (
            <div key={String(label)} className="flex items-center justify-between gap-4 text-xs">
              <span className="w-32 text-slate-300">{label as string}</span>
              <input
                type="range"
                min={min as number}
                max={max as number}
                step={step as number}
                value={val as number}
                onChange={(e) => (setter as (v: number) => void)(Number(e.target.value))}
                className="flex-1 accent-amber-500"
              />
              <span className="w-12 text-right font-mono-num text-slate-400">
                {display as string}
              </span>
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Language Accent</label>
              <select
                value={voiceLanguage}
                onChange={(e) => {
                  const lang = e.target.value as 'en-IN' | 'en-GB' | 'hi-IN';
                  setAudioSetting({ voiceLanguage: lang, selectedVoiceUri: null });
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="en-IN">English (India)</option>
                <option value="en-GB">English (UK)</option>
                <option value="hi-IN">Hindi (हिन्दी)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Auctioneer Human Voice (Natural HD ranked first)
              </label>
              <select
                value={selectedVoiceUri ?? ''}
                onChange={(e) =>
                  setAudioSetting({ selectedVoiceUri: e.target.value || null })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="">Auto-Pick Best Natural Human Voice</option>
                {voices.map((opt) => (
                  <option key={opt.voice.voiceURI} value={opt.voice.voiceURI}>
                    {opt.isNatural ? '★ ' : ''}{opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-400">
              Tip: Microsoft Edge & Chrome include ★ Natural HD Neural voices (e.g. Neerja, Prabhat, Ryan, Swara).
            </span>
            <button
              type="button"
              onClick={() => {
                unlockArenaAudio();
                auctioneerVoice.previewVoice(selectedVoiceUri, voiceLanguage);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Test Voice
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
