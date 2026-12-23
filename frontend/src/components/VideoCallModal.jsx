import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  PhoneIncoming,
  User,
  MessageSquare,
} from 'lucide-react';

export function VideoCallModal({
  isOpen,
  peerName,
  peerId,
  isInitiator,
  incomingOffer,
  wsRef,
  onClose,
  onFallbackToChat,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);

  const [accepted, setAccepted] = useState(isInitiator);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [statusText, setStatusText] = useState(
    isInitiator ? 'Connecting camera & microphone...' : `Incoming video call from ${peerName}`
  );
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setAccepted(isInitiator);
    setErrorMsg('');
    setStatusText(
      isInitiator ? 'Connecting camera & microphone...' : `Incoming video call from ${peerName}`
    );
  }, [isOpen, isInitiator, peerName]);

  const sendSignal = (signalType, payload = {}) => {
    if (wsRef?.current && wsRef.current.readyState === WebSocket.OPEN && peerId) {
      wsRef.current.send(
        JSON.stringify({
          type: 'webrtc_signal',
          target_id: peerId,
          signal_type: signalType,
          payload,
        })
      );
    }
  };

  useEffect(() => {
    if (!isOpen || !accepted) return;

    let cancelled = false;

    const startCall = async () => {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });
        pcRef.current = pc;

        pc.onicecandidate = (e) => {
          if (e.candidate) sendSignal('ice-candidate', e.candidate);
        };
        pc.ontrack = (e) => {
          if (remoteVideoRef.current && e.streams[0]) {
            remoteVideoRef.current.srcObject = e.streams[0];
            setStatusText(`Connected with ${peerName}`);
          }
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setStatusText(`Live video call with ${peerName}`);
          } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
            setStatusText('Video connection interrupted. Text communication remains available.');
          }
        };

        let stream = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
            setCamOn(false);
            setErrorMsg('Camera permission unavailable — audio-only call active.');
          } catch {
            setErrorMsg(
              'Camera and microphone permissions were not granted. You can switch to text/picture chat anytime.'
            );
            setStatusText('Media permissions unavailable');
          }
        }

        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }

        if (stream) {
          streamRef.current = stream;
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }

        if (isInitiator) {
          setStatusText(`Calling ${peerName}...`);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendSignal('offer', offer);
        } else if (incomingOffer) {
          setStatusText(`Answering call from ${peerName}...`);
          await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal('answer', answer);
        }
      } catch (err) {
        setErrorMsg(err?.message || 'Unable to start WebRTC consultation');
      }
    };

    startCall();

    const handleSignalEvent = async (ev) => {
      const data = ev.detail;
      if (!data || data.from_id !== peerId) return;
      const pc = pcRef.current;
      if (!pc) return;
      try {
        if (data.signal_type === 'answer' && data.payload) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.payload));
          setStatusText(`Connected with ${peerName}`);
        } else if (data.signal_type === 'ice-candidate' && data.payload) {
          await pc.addIceCandidate(new RTCIceCandidate(data.payload));
        } else if (data.signal_type === 'call_rejected') {
          setErrorMsg(`${peerName} declined the video call. You can send a text or picture message.`);
          setStatusText('Call declined');
        } else if (data.signal_type === 'call_end') {
          onClose();
        }
      } catch {
        // ignore stale candidates
      }
    };

    window.addEventListener('speakeasy:webrtc_signal', handleSignalEvent);

    return () => {
      cancelled = true;
      window.removeEventListener('speakeasy:webrtc_signal', handleSignalEvent);
      sendSignal('call_end', {});
      streamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accepted, peerId, isInitiator, incomingOffer, peerName]);

  if (!isOpen) return null;

  const toggleMic = () => {
    const tracks = streamRef.current?.getAudioTracks() || [];
    tracks.forEach((t) => {
      t.enabled = !micOn;
    });
    setMicOn(!micOn);
  };

  const toggleCam = () => {
    const tracks = streamRef.current?.getVideoTracks() || [];
    tracks.forEach((t) => {
      t.enabled = !camOn;
    });
    setCamOn(!camOn);
  };

  const handleReject = () => {
    sendSignal('call_rejected', {});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl text-white">
        <div className="px-6 py-4 bg-slate-800/80 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-extrabold">Video Consultation</h3>
            <p className="text-xs text-teal-300 font-semibold">{statusText}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-teal-600/30 border border-teal-500 text-xs font-bold">
            WebRTC Live
          </span>
        </div>

        {/* Incoming Call Accept / Reject Screen */}
        {!accepted && !isInitiator ? (
          <div className="p-8 text-center space-y-6">
            <div className="w-20 h-20 rounded-full bg-teal-600/20 border-2 border-teal-400 text-teal-300 mx-auto flex items-center justify-center animate-pulse">
              <PhoneIncoming className="w-10 h-10" />
            </div>
            <div>
              <h4 className="text-2xl font-extrabold">{peerName} is calling...</h4>
              <p className="text-sm text-slate-400 mt-1">
                Accept to open your camera and microphone, or reject to continue using picture/text chat.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-4">
              <button
                type="button"
                data-scan-item="true"
                onClick={() => setAccepted(true)}
                className="px-8 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg flex items-center gap-2 shadow-lg"
              >
                <Video className="w-6 h-6" /> Accept Call
              </button>
              <button
                type="button"
                data-scan-item="true"
                onClick={handleReject}
                className="px-8 py-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-lg flex items-center gap-2 shadow-lg"
              >
                <PhoneOff className="w-6 h-6" /> Reject
              </button>
            </div>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div className="mx-6 mt-4 p-3.5 rounded-2xl bg-amber-500/20 border border-amber-400 text-amber-200 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>{errorMsg}</span>
                {onFallbackToChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onFallbackToChat();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Use Text / Picture Chat
                  </button>
                )}
              </div>
            )}

            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="relative aspect-video bg-slate-800 rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
                <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/60 text-xs font-bold flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> {peerName}
                </div>
              </div>

              <div className="relative aspect-video bg-slate-800 rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
                <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/60 text-xs font-bold">
                  You
                </div>
              </div>
            </div>

            <div className="px-6 py-5 bg-slate-800/60 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={toggleMic}
                className={`p-4 rounded-2xl font-bold transition ${
                  micOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-amber-600 text-white'
                }`}
              >
                {micOn ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                className={`p-4 rounded-2xl font-bold transition ${
                  camOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-amber-600 text-white'
                }`}
              >
                {camOn ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
              </button>
              {onFallbackToChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFallbackToChat();
                  }}
                  className="px-4 py-4 rounded-2xl bg-slate-700 hover:bg-slate-600 font-bold text-sm flex items-center gap-2"
                >
                  <MessageSquare className="w-5 h-5" /> Text Chat
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-4 rounded-2xl bg-red-600 hover:bg-red-700 font-extrabold flex items-center gap-2 shadow-lg"
              >
                <PhoneOff className="w-6 h-6" /> End Call
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
