import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  CameraOff,
  Eye,
  Move,
  Pause,
  Play,
  Square,
  Crosshair,
  ShieldCheck,
  ScanLine,
} from 'lucide-react';
import { playChime } from '../utils/speech';

/**
 * Accessible Hands-Free Controller supporting:
 * - Switch Scanning ('switch')
 * - Head Tracking ('head') via local in-memory webcam tracking + dwell selection
 * - Eye/Gaze Tracking ('eye') via FaceDetector landmarks / upper-face centroid + dwell selection
 * Privacy Guarantee: Camera frames are processed strictly in memory on an ephemeral canvas,
 * never recorded, saved, or transmitted. Pausing or stopping immediately releases the camera stream.
 */
export function HandsFreeController({
  accessMethod = 'touch',
  scanIntervalMs = 2200,
  dwellTimeMs = 1400,
  onChangeAccessMethod,
  onUserActivity,
}) {
  const [paused, setPaused] = useState(false);
  const [cameraGranted, setCameraGranted] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [trackingBackend, setTrackingBackend] = useState('pointer'); // face-detector | optical | pointer
  const [cursorPos, setCursorPos] = useState({ x: 300, y: 300 });
  const [dwellProgress, setDwellProgress] = useState(0);
  const [scanIndex, setScanIndex] = useState(0);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const calibrationRef = useRef({ cx: 0.5, cy: 0.45 });
  const lastCentroidRef = useRef({ cx: 0.5, cy: 0.45 });
  const dwellTargetRef = useRef(null);
  const dwellStartRef = useRef(0);
  const lastHighlightedRef = useRef(null);

  const isCameraMode = accessMethod === 'head' || accessMethod === 'eye';
  const isActive = accessMethod !== 'touch';

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraGranted(false);
  }, []);

  const clearScanHighlight = useCallback(() => {
    if (lastHighlightedRef.current) {
      lastHighlightedRef.current.classList.remove('handsfree-scan-active');
      lastHighlightedRef.current = null;
    }
  }, []);

  // Reset pause state whenever access method changes
  useEffect(() => {
    setPaused(false);
    setDwellProgress(0);
    setCameraError('');
    if (accessMethod === 'touch') {
      stopCamera();
      clearScanHighlight();
    }
  }, [accessMethod, stopCamera, clearScanHighlight]);

  // ---------- 1. Switch Scanning Engine ----------
  const activateCurrentScanItem = useCallback(() => {
    const items = Array.from(document.querySelectorAll('[data-scan-item="true"]')).filter(
      (el) => el.offsetParent !== null
    );
    if (!items.length) return;
    const target = items[scanIndex % items.length];
    if (target) {
      playChime('confirm');
      onUserActivity?.('switch');
      target.click();
    }
  }, [scanIndex, onUserActivity]);

  useEffect(() => {
    if (accessMethod !== 'switch' || paused) {
      clearScanHighlight();
      return;
    }

    const highlightNext = () => {
      const items = Array.from(document.querySelectorAll('[data-scan-item="true"]')).filter(
        (el) => el.offsetParent !== null
      );
      clearScanHighlight();
      if (!items.length) return;
      setScanIndex((prev) => {
        const nextIdx = (prev + 1) % items.length;
        const el = items[nextIdx];
        if (el) {
          el.classList.add('handsfree-scan-active');
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          lastHighlightedRef.current = el;
        }
        return nextIdx;
      });
    };

    // Initial highlight immediately
    const initialItems = Array.from(document.querySelectorAll('[data-scan-item="true"]')).filter(
      (el) => el.offsetParent !== null
    );
    if (initialItems.length) {
      const idx = scanIndex % initialItems.length;
      clearScanHighlight();
      initialItems[idx].classList.add('handsfree-scan-active');
      lastHighlightedRef.current = initialItems[idx];
    }

    const timer = setInterval(highlightNext, scanIntervalMs);
    return () => {
      clearInterval(timer);
      clearScanHighlight();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessMethod, paused, scanIntervalMs, clearScanHighlight]);

  useEffect(() => {
    if (accessMethod !== 'switch' || paused) return;

    const handleKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        activateCurrentScanItem();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [accessMethod, paused, activateCurrentScanItem]);

  // ---------- 2. Head & Eye Tracking Camera Permission + In-Memory Loop ----------
  const requestCameraPermission = useCallback(async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. Using pointer dwell fallback.');
      setTrackingBackend('pointer');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 320, height: 240 },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraGranted(true);
      setTrackingBackend('FaceDetector' in window ? 'face-detector' : 'optical');
    } catch {
      setCameraError('Camera permission not granted. Pointer dwell mode remains active.');
      setCameraGranted(false);
      setTrackingBackend('pointer');
    }
  }, []);

  useEffect(() => {
    if (!isCameraMode || paused) {
      stopCamera();
      return;
    }
    // Start camera only when user selected head/eye mode; stop automatically on pause/unmount
    requestCameraPermission();
    return () => stopCamera();
  }, [isCameraMode, paused, requestCameraPermission, stopCamera]);

  // Camera tracking loop (runs strictly in-memory, zero storage)
  useEffect(() => {
    if (!isCameraMode || paused || !cameraGranted) return;

    let rafId = null;
    let cancelled = false;
    const faceDetector =
      'FaceDetector' in window ? new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }) : null;

    const updateFromNormalized = (nx, ny) => {
      lastCentroidRef.current = { cx: nx, cy: ny };
      const sensitivity = accessMethod === 'eye' ? 3.8 : 2.9;
      // Mirror horizontally for natural webcam feel
      const dx = (calibrationRef.current.cx - nx) * sensitivity;
      const dy = (ny - calibrationRef.current.cy) * sensitivity;
      const targetX = Math.max(24, Math.min(window.innerWidth - 24, (0.5 + dx) * window.innerWidth));
      const targetY = Math.max(24, Math.min(window.innerHeight - 24, (0.5 + dy) * window.innerHeight));

      setCursorPos((prev) => ({
        x: prev.x * 0.72 + targetX * 0.28,
        y: prev.y * 0.72 + targetY * 0.28,
      }));
    };

    const tick = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        if (faceDetector) {
          try {
            const faces = await faceDetector.detect(video);
            if (faces.length > 0) {
              const box = faces[0].boundingBox;
              const vw = video.videoWidth || 320;
              const vh = video.videoHeight || 240;
              const nx = (box.x + box.width / 2) / vw;
              // For eye mode focus upper 35% of face bounding box
              const ny = (box.y + box.height * (accessMethod === 'eye' ? 0.32 : 0.48)) / vh;
              updateFromNormalized(nx, ny);
            }
          } catch {
            // Fall through to optical centroid
          }
        } else if (canvasRef.current) {
          const canvas = canvasRef.current;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, 64, 48);
            const frame = ctx.getImageData(0, 0, 64, 48).data;
            let sumX = 0;
            let sumY = 0;
            let weight = 0;
            const startY = accessMethod === 'eye' ? 8 : 6;
            const endY = accessMethod === 'eye' ? 28 : 42;
            for (let y = startY; y < endY; y++) {
              for (let x = 10; x < 54; x++) {
                const i = (y * 64 + x) * 4;
                const r = frame[i];
                const g = frame[i + 1];
                const b = frame[i + 2];
                // Warm skin/face region weighting in center frame
                if (r > 70 && g > 45 && r > b && r - b > 12) {
                  sumX += x;
                  sumY += y;
                  weight += 1;
                }
              }
            }
            if (weight > 25) {
              updateFromNormalized(sumX / weight / 64, sumY / weight / 48);
            }
          }
        }
      }
      rafId = setTimeout(() => requestAnimationFrame(tick), 60);
    };

    tick();
    return () => {
      cancelled = true;
      if (rafId) clearTimeout(rafId);
    };
  }, [isCameraMode, paused, cameraGranted, accessMethod]);

  // Pointer fallback for dwell testing when camera isn't active
  useEffect(() => {
    if (!isCameraMode || paused || cameraGranted) return;
    setTrackingBackend('pointer');
    const onMove = (e) => {
      setCursorPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [isCameraMode, paused, cameraGranted]);

  // ---------- 3. Dwell-to-Click Selection Engine ----------
  useEffect(() => {
    if (!isCameraMode || paused) {
      setDwellProgress(0);
      dwellTargetRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      const el = document.elementFromPoint(cursorPos.x, cursorPos.y);
      const scanTarget = el?.closest?.('[data-scan-item="true"]');
      if (!scanTarget) {
        dwellTargetRef.current = null;
        dwellStartRef.current = 0;
        setDwellProgress(0);
        return;
      }

      if (dwellTargetRef.current !== scanTarget) {
        dwellTargetRef.current = scanTarget;
        dwellStartRef.current = Date.now();
        setDwellProgress(5);
      } else {
        const elapsed = Date.now() - dwellStartRef.current;
        const pct = Math.min(100, Math.round((elapsed / dwellTimeMs) * 100));
        setDwellProgress(pct);
        if (elapsed >= dwellTimeMs) {
          dwellStartRef.current = Date.now() + 900; // cooldown to avoid double triggers
          setDwellProgress(0);
          playChime('confirm');
          onUserActivity?.(accessMethod);
          scanTarget.click();
        }
      }
    }, 60);

    return () => clearInterval(interval);
  }, [isCameraMode, paused, cursorPos, dwellTimeMs, accessMethod, onUserActivity]);

  if (!isActive) return null;

  return (
    <>
      {/* Hidden ephemeral elements for local-only in-memory processing */}
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas ref={canvasRef} width={64} height={48} className="hidden" />

      {/* Floating Hands-Free Control Bar */}
      <div
        data-scan-ignore="true"
        className="sticky top-[62px] z-20 bg-slate-900 text-white border-b border-teal-500/40 px-3 sm:px-6 py-2.5 shadow-lg"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-600 text-white text-xs font-extrabold uppercase">
              {accessMethod === 'switch' ? (
                <ScanLine className="w-3.5 h-3.5" />
              ) : accessMethod === 'eye' ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <Move className="w-3.5 h-3.5" />
              )}
              {accessMethod === 'switch'
                ? 'Switch Scanning'
                : accessMethod === 'eye'
                ? 'Eye Gaze Tracking'
                : 'Head Tracking'}
            </span>

            {isCameraMode && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-emerald-300">
                {cameraGranted ? (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      Camera Local In-Memory Only • Not Recorded (
                      {trackingBackend === 'face-detector' ? 'FaceDetector' : 'Optical'})
                    </span>
                  </>
                ) : (
                  <>
                    <CameraOff className="w-3.5 h-3.5 text-amber-300" />
                    <span className="text-amber-200">
                      {cameraError || 'Pointer Dwell Active (Camera Off)'}
                    </span>
                  </>
                )}
              </span>
            )}

            {accessMethod === 'switch' && !paused && (
              <span className="text-xs text-teal-200 font-semibold">
                Press <strong>Space / Enter</strong> or tap <strong>Select</strong> when highlighted
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {accessMethod === 'switch' && !paused && (
              <button
                type="button"
                onClick={activateCurrentScanItem}
                className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs sm:text-sm shadow"
              >
                Select Highlighted
              </button>
            )}

            {isCameraMode && cameraGranted && !paused && (
              <button
                type="button"
                onClick={() => {
                  calibrationRef.current = { ...lastCentroidRef.current };
                  playChime('confirm');
                }}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1"
              >
                <Crosshair className="w-3.5 h-3.5" /> Center Head
              </button>
            )}

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1.5 ${
                paused
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              }`}
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{paused ? 'Resume Tracking' : 'Pause Tracking'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                clearScanHighlight();
                onChangeAccessMethod('touch');
              }}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
          </div>
        </div>
      </div>

      {/* Floating Dwell Cursor for Head / Eye Tracking */}
      {isCameraMode && !paused && (
        <div
          style={{
            left: `${cursorPos.x}px`,
            top: `${cursorPos.y}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="fixed z-50 pointer-events-none"
        >
          <div className="relative w-14 h-14 flex items-center justify-center">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="rgba(13, 148, 136, 0.14)"
                stroke="rgba(255,255,255,0.8)"
                strokeWidth="3"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#14b8a6"
                strokeWidth="4"
                strokeDasharray={125.6}
                strokeDashoffset={125.6 - (125.6 * dwellProgress) / 100}
                strokeLinecap="round"
              />
            </svg>
            <div className="w-3 h-3 rounded-full bg-teal-600 border-2 border-white shadow absolute" />
          </div>
        </div>
      )}
    </>
  );
}
