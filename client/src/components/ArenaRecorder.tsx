import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CircleDot, Download, Monitor, Smartphone, Square, Video, X } from 'lucide-react';

type CaptureMode = 'CANVAS' | 'SCREEN';

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

export function ArenaRecorderModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [captureMode, setCaptureMode] = useState<CaptureMode>('CANVAS');
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadExt, setDownloadExt] = useState<'webm' | 'mp4'>('webm');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const supportsMediaRecorder = typeof window !== 'undefined' && 'MediaRecorder' in window;
  const supportsDisplayMedia =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices);

  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (typeof window !== 'undefined' && window.innerWidth < 768));

  useEffect(() => {
    if (!isRecording) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  if (!open) return null;

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setIsRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (!supportsMediaRecorder) {
      setErrorMsg('Video MediaRecorder API is not supported by this browser version.');
      return;
    }

    try {
      let stream: MediaStream;

      if (captureMode === 'SCREEN') {
        if (!supportsDisplayMedia) {
          setErrorMsg(
            'Screen sharing capture is restricted on this mobile browser. Switch to 3D Canvas Video Capture above.'
          );
          return;
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: true,
        });
      } else {
        const canvas = document.querySelector('canvas') as (HTMLCanvasElement & {
          captureStream?: (fps?: number) => MediaStream;
        }) | null;
        if (!canvas || typeof canvas.captureStream !== 'function') {
          setErrorMsg(
            '3D canvas video stream could not be acquired on this device/browser. Try Full Screen Capture on desktop.'
          );
          return;
        }
        stream = canvas.captureStream(30);
      }

      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
        setDownloadUrl(null);
      }

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;
      streamRef.current = stream;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const type = mimeType ?? recorder.mimeType ?? 'video/webm';
        const blob = new Blob(chunksRef.current, { type });
        const url = URL.createObjectURL(blob);
        setDownloadExt(type.includes('mp4') ? 'mp4' : 'webm');
        setDownloadUrl(url);
        setIsRecording(false);
      };

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopRecording();
      });

      setElapsedSec(0);
      recorder.start(500);
      setIsRecording(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Recording permission was denied or cancelled.';
      setErrorMsg(msg);
      setIsRecording(false);
    }
  };

  const fmtTime = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-700 bg-[#080f20] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-xl font-extrabold text-white">
              AUCTION BROADCAST RECORDER
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close recorder"
            onClick={onClose}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Capture Mode Selector */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isRecording}
            onClick={() => setCaptureMode('CANVAS')}
            className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              captureMode === 'CANVAS'
                ? 'border-sky-400 bg-sky-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400'
            }`}
          >
            <Smartphone className="w-4 h-4 text-sky-400" />
            <span>3D Arena Canvas</span>
            <span className="text-[10px] font-normal text-slate-400">Mobile & Desktop safe</span>
          </button>
          <button
            type="button"
            disabled={isRecording || !supportsDisplayMedia}
            onClick={() => setCaptureMode('SCREEN')}
            className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs font-semibold transition cursor-pointer disabled:opacity-45 ${
              captureMode === 'SCREEN'
                ? 'border-amber-400 bg-amber-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400'
            }`}
          >
            <Monitor className="w-4 h-4 text-amber-400" />
            <span>Screen + Audio</span>
            <span className="text-[10px] font-normal text-slate-400">
              {supportsDisplayMedia ? 'Requires share permission' : 'Unsupported on mobile'}
            </span>
          </button>
        </div>

        {(isMobileDevice || !supportsDisplayMedia) && (
          <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-[11px] text-sky-100">
            <AlertCircle className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Mobile Recording Note:</span> iOS Safari and Android Chrome restrict web pages from capturing the full device screen (`getDisplayMedia`). Use <span className="font-semibold">3D Arena Canvas</span> capture here or your phone&apos;s built-in Screen Recording control center for full UI + system audio.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <CircleDot
              className={`w-4 h-4 ${isRecording ? 'text-red-500 animate-pulse' : 'text-slate-500'}`}
            />
            <span className="font-mono-num text-sm font-bold text-white">
              {isRecording ? `REC ${fmtTime}` : 'READY TO RECORD'}
            </span>
          </div>

          {!isRecording ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="rounded-lg bg-red-500 hover:bg-red-400 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Start Recording
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-200 hover:bg-white px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-slate-950" />
              Stop
            </button>
          )}
        </div>

        {downloadUrl && (
          <a
            href={downloadUrl}
            download={`ipl-auction-highlight-${Date.now()}.${downloadExt}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-950"
          >
            <Download className="w-4 h-4" />
            Save Recorded Video (.{downloadExt})
          </a>
        )}
      </div>
    </div>
  );
}
