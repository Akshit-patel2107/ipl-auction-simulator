import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio, Users } from 'lucide-react';
import { socketClient } from '../network/socket';
import { useGameStore } from '../store/useGameStore';

/**
 * Modular WebRTC Peer-to-Peer Voice System using our Socket.IO WEBRTC_SIGNAL relay.
 * Note: Requires browser microphone permissions and works across separate clients;
 * audio is never faked when mic access is unavailable.
 */
export function VoiceChatPanel() {
  const { room, user, showToast } = useGameStore();
  const [micEnabled, setMicEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [connectedPeers, setConnectedPeers] = useState<string[]>([]);

  const streamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const humanPeers =
    room?.participants.filter((p) => !p.isAI && p.userId && p.userId !== user?.id && p.isConnected) ?? [];

  const cleanupVoice = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    audioElsRef.current.forEach((el) => {
      el.srcObject = null;
      el.remove();
    });
    audioElsRef.current.clear();
    setMicEnabled(false);
    setIsMuted(true);
    setConnectedPeers([]);
    setVoiceLevel(0);
  };

  useEffect(() => {
    return () => cleanupVoice();
  }, []);

  useEffect(() => {
    const socket = socketClient.getRawSocket();
    if (!socket || !room || !micEnabled) return;

    const createPeer = (targetUserId: string, initiator: boolean) => {
      let pc = peersRef.current.get(targetUserId);
      if (pc) return pc;

      pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      peersRef.current.set(targetUserId, pc);

      streamRef.current?.getTracks().forEach((track) => {
        pc!.addTrack(track, streamRef.current!);
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('WEBRTC_SIGNAL', {
            roomId: room.roomId,
            targetUserId,
            signal: { type: 'candidate', candidate: ev.candidate },
          });
        }
      };

      pc.ontrack = (ev) => {
        let audio = audioElsRef.current.get(targetUserId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audioElsRef.current.set(targetUserId, audio);
        }
        audio.srcObject = ev.streams[0];
        setConnectedPeers(Array.from(peersRef.current.keys()));
      };

      if (initiator) {
        void pc.createOffer().then(async (offer) => {
          await pc!.setLocalDescription(offer);
          socket.emit('WEBRTC_SIGNAL', {
            roomId: room.roomId,
            targetUserId,
            signal: { type: 'offer', sdp: offer },
          });
        });
      }
      return pc;
    };

    const onSignal = async (payload: {
      fromUserId: string;
      targetUserId?: string;
      signal: { type: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    }) => {
      if (payload.targetUserId && payload.targetUserId !== user?.id) return;
      const pc = createPeer(payload.fromUserId, false);
      if (payload.signal.type === 'offer' && payload.signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('WEBRTC_SIGNAL', {
          roomId: room.roomId,
          targetUserId: payload.fromUserId,
          signal: { type: 'answer', sdp: answer },
        });
      } else if (payload.signal.type === 'answer' && payload.signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.signal.sdp));
      } else if (payload.signal.type === 'candidate' && payload.signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(payload.signal.candidate)).catch(() => {});
      }
    };

    socket.on('WEBRTC_SIGNAL', onSignal);
    humanPeers.forEach((p) => {
      if (p.userId && user?.id && user.id < p.userId) {
        createPeer(p.userId, true);
      }
    });

    return () => {
      socket.off('WEBRTC_SIGNAL', onSignal);
    };
  }, [micEnabled, room, user?.id, humanPeers.length]);

  // Push-to-talk key listener ('V')
  useEffect(() => {
    if (!micEnabled || !pushToTalk) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'v' && document.activeElement?.tagName !== 'INPUT') {
        streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = true));
        setIsMuted(false);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'v') {
        streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = false));
        setIsMuted(true);
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [micEnabled, pushToTalk]);

  const enableMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      stream.getAudioTracks().forEach((t) => (t.enabled = !pushToTalk));
      setMicEnabled(true);
      setIsMuted(pushToTalk);

      // Voice activity meter
      const audioCtx = new AudioContext();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const poll = () => {
        if (!streamRef.current) {
          void audioCtx.close();
          return;
        }
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
        setVoiceLevel(Math.min(100, Math.round(avg * 2.2)));
        requestAnimationFrame(poll);
      };
      poll();
    } catch {
      showToast('Microphone permission denied or unavailable', 'error');
    }
  };

  const toggleMute = () => {
    if (!micEnabled) {
      void enableMic();
      return;
    }
    const nextMuted = !isMuted;
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !nextMuted));
    setIsMuted(nextMuted);
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#080d19]/90 p-3 text-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
          <Radio className="w-3.5 h-3.5 text-sky-400" />
          Voice Comms (WebRTC)
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
          <Users className="w-3 h-3" />
          {connectedPeers.length}/{humanPeers.length} Peers
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMute}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition cursor-pointer ${
            !micEnabled
              ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              : isMuted
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
          }`}
        >
          {!micEnabled || isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {!micEnabled ? 'Enable Mic' : isMuted ? 'Muted' : 'Mic Live'}
        </button>

        {micEnabled && (
          <button
            type="button"
            onClick={cleanupVoice}
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
          >
            Leave Voice
          </button>
        )}
      </div>

      {micEnabled && (
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-75"
              style={{ width: `${isMuted ? 0 : voiceLevel}%` }}
            />
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={pushToTalk}
              onChange={(e) => {
                const ptt = e.target.checked;
                setPushToTalk(ptt);
                streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !ptt));
                setIsMuted(ptt);
              }}
              className="accent-amber-500"
            />
            Push-to-Talk (Hold V key)
          </label>
        </div>
      )}
    </div>
  );
}
