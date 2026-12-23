import React, { useEffect, useRef, useState, useCallback } from 'react';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CameraOff,
  Eye,
  Move,
  Layers,
  Pause,
  Play,
  Square,
  Crosshair,
  ShieldCheck,
  ScanLine,
  Mic,
  MicOff,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Cpu,
  AlertCircle,
  FlipHorizontal2,
  RefreshCw,
  Target,
} from 'lucide-react';
import { playChime, speakText } from '../utils/speech';
import {
  GamepadSwitchAdapter,
  WebSerialSwitchAdapter,
  FutureBCIHardwareAdapter,
} from './assistiveHardwareAdapter';

// ---------- Calibration Constants & Pure Vision/Math Functions ----------

export const CALIBRATION_POINTS = [
  { id: 'center', label: 'Center', xPct: 0.5, yPct: 0.5 },
  { id: 'top-left', label: 'Top Left', xPct: 0.16, yPct: 0.22 },
  { id: 'top-right', label: 'Top Right', xPct: 0.84, yPct: 0.22 },
  { id: 'bottom-left', label: 'Bottom Left', xPct: 0.16, yPct: 0.78 },
  { id: 'bottom-right', label: 'Bottom Right', xPct: 0.84, yPct: 0.78 },
];

export function createInitialCalibrations() {
  return {
    eye: { cx: 0.5, cy: 0.5, scaleX: 1, scaleY: 1, calibrated: false, pointCount: 0 },
    head: { cx: 0.5, cy: 0.5, scaleX: 1, scaleY: 1, calibrated: false, pointCount: 0 },
    combined: { cx: 0.5, cy: 0.5, scaleX: 1, scaleY: 1, calibrated: false, pointCount: 0 },
  };
}

export function isFiniteCoord(x, y) {
  return Number.isFinite(x) && Number.isFinite(y);
}

export function applyDeadzone(delta, deadzone) {
  if (!Number.isFinite(delta) || Math.abs(delta) <= deadzone) return 0;
  return delta - Math.sign(delta) * deadzone;
}

export function getDirectionLabel(effDx, effDy) {
  const horiz = effDx < -0.002 ? 'Left' : effDx > 0.002 ? 'Right' : '';
  const vert = effDy < -0.002 ? 'Up' : effDy > 0.002 ? 'Down' : '';
  if (!horiz && !vert) return 'Center';
  return [vert, horiz].filter(Boolean).join(' • ');
}

/**
 * Extracts distance-invariant left & right iris gaze + blink state from MediaPipe 478 landmarks.
 */
export function extractEyeMetricsFromLandmarks(landmarks, blendshapes = [], mirrorX = true) {
  if (!landmarks || landmarks.length < 478) {
    return { valid: false, reason: 'EYE_LANDMARKS_UNAVAILABLE' };
  }

  const blinkLeftScore =
    blendshapes.find((b) => b.categoryName === 'eyeBlinkLeft')?.score ?? 0;
  const blinkRightScore =
    blendshapes.find((b) => b.categoryName === 'eyeBlinkRight')?.score ?? 0;

  const measureSingleEye = (outerIdx, innerIdx, upperIdx, lowerIdx, irisIdx) => {
    const outer = landmarks[outerIdx];
    const inner = landmarks[innerIdx];
    const upper = landmarks[upperIdx];
    const lower = landmarks[lowerIdx];
    const iris = landmarks[irisIdx];
    if (!outer || !inner || !upper || !lower || !iris) return null;

    const minX = Math.min(outer.x, inner.x);
    const maxX = Math.max(outer.x, inner.x);
    const minY = Math.min(upper.y, lower.y);
    const maxY = Math.max(upper.y, lower.y);
    const eyeW = maxX - minX;
    const eyeH = maxY - minY;

    if (eyeW < 0.008) return null;

    const ear = eyeH / eyeW;
    const rawRelX = (iris.x - minX) / eyeW;
    const relX = mirrorX ? 1 - rawRelX : rawRelX;
    const relY = eyeH > 0.002 ? (iris.y - minY) / eyeH : 0.5;

    if (!isFiniteCoord(relX, relY)) return null;
    return {
      relX: Math.max(-0.2, Math.min(1.2, relX)),
      relY: Math.max(-0.2, Math.min(1.2, relY)),
      ear,
      irisX: mirrorX ? 1 - iris.x : iris.x,
      irisY: iris.y,
    };
  };

  const leftEye = measureSingleEye(33, 133, 159, 145, 468);
  const rightEye = measureSingleEye(362, 263, 386, 374, 473);

  if (!leftEye && !rightEye) {
    return { valid: false, reason: 'EYE_LANDMARKS_UNAVAILABLE' };
  }

  const earLeft = leftEye?.ear ?? 0;
  const earRight = rightEye?.ear ?? 0;
  const avgEar =
    leftEye && rightEye ? (earLeft + earRight) / 2 : leftEye ? earLeft : earRight;

  const isBlinking =
    blinkLeftScore > 0.48 || blinkRightScore > 0.48 || avgEar < 0.16;

  // Average open eyes so partial visibility (one eye occluded) still works smoothly
  const openEyes = [leftEye, rightEye].filter(Boolean);
  const nx = openEyes.reduce((s, e) => s + e.relX, 0) / openEyes.length;
  const ny = openEyes.reduce((s, e) => s + e.relY, 0) / openEyes.length;

  return {
    valid: true,
    isBlinking,
    nx,
    ny,
    earLeft,
    earRight,
    avgEar,
    leftEye,
    rightEye,
  };
}

/**
 * Extracts normalized 3D head position and Yaw / Pitch / Roll rotation from MediaPipe landmarks.
 */
export function extractHeadMetricsFromLandmarks(landmarks, mirrorX = true) {
  if (!landmarks || landmarks.length < 455) {
    return { valid: false, reason: 'FACE_NOT_DETECTED' };
  }

  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];

  if (!nose || !leftCheek || !rightCheek || !forehead || !chin || !leftEyeOuter || !rightEyeOuter) {
    return { valid: false, reason: 'FACE_NOT_DETECTED' };
  }

  const faceMidX = (leftCheek.x + rightCheek.x) / 2;
  const faceWidth = Math.max(0.04, Math.abs(rightCheek.x - leftCheek.x));
  const faceHeight = Math.max(0.05, Math.abs(chin.y - forehead.y));
  const eyeMidY = (leftEyeOuter.y + rightEyeOuter.y) / 2;

  // Yaw: nose offset relative to cheek midpoint, mirrored cleanly to screen space
  const rawYawRatio = (nose.x - faceMidX) / faceWidth;
  const screenYawRatio = mirrorX ? -rawYawRatio : rawYawRatio;
  const yawDeg = Math.max(-45, Math.min(45, screenYawRatio * 115));

  // Pitch: vertical nose position between eye line and chin (neutral ~0.26)
  const noseVertRatio = (nose.y - eyeMidY) / faceHeight;
  const pitchDeg = Math.max(-35, Math.min(35, (noseVertRatio - 0.26) * 145));

  // Roll: angle between outer eye corners
  const rawRollRad = Math.atan2(rightEyeOuter.y - leftEyeOuter.y, rightEyeOuter.x - leftEyeOuter.x);
  const rollDeg = Math.max(-45, Math.min(45, rawRollRad * (180 / Math.PI) * (mirrorX ? -1 : 1)));

  const screenNoseX = mirrorX ? 1 - nose.x : nose.x;
  const nx = 0.5 + (yawDeg / 45) * 0.65 + (screenNoseX - 0.5) * 0.35;
  const ny = 0.5 + (pitchDeg / 35) * 0.65 + (nose.y - 0.5) * 0.35;

  if (!isFiniteCoord(nx, ny)) {
    return { valid: false, reason: 'INVALID_COORDS' };
  }

  return {
    valid: true,
    nx,
    ny,
    yawDeg,
    pitchDeg,
    rollDeg,
    noseX: screenNoseX,
    noseY: nose.y,
  };
}

/**
 * Combines Eye Gaze and Head Pose predictably with configurable weights.
 */
export function combineEyeAndHeadGaze(eyeCoords, headCoords, eyeWeight = 0.55) {
  const clampedW = Math.max(0.1, Math.min(0.9, eyeWeight));
  if (eyeCoords?.valid && !eyeCoords.isBlinking && headCoords?.valid) {
    return {
      valid: true,
      nx: eyeCoords.nx * clampedW + headCoords.nx * (1 - clampedW),
      ny: eyeCoords.ny * clampedW + headCoords.ny * (1 - clampedW),
      source: 'combined',
    };
  }
  if (headCoords?.valid) {
    return { valid: true, nx: headCoords.nx, ny: headCoords.ny, source: 'head-fallback' };
  }
  if (eyeCoords?.valid && !eyeCoords.isBlinking) {
    return { valid: true, nx: eyeCoords.nx, ny: eyeCoords.ny, source: 'eye-fallback' };
  }
  return { valid: false, reason: 'FACE_NOT_DETECTED' };
}

/**
 * Validates and computes multi-point calibration parameters.
 * Rejects outlier samples and NEVER marks calibration valid if range/stability checks fail.
 */
export function validateAndBuildMultiPointCalibration(pointSamplesMap) {
  const statsByPoint = {};
  for (const pt of CALIBRATION_POINTS) {
    const raw = pointSamplesMap?.[pt.id] || [];
    const finite = raw.filter((s) => isFiniteCoord(s.nx, s.ny));
    if (finite.length < 6) {
      return {
        valid: false,
        reason: `Not enough stable samples at "${pt.label}" (${finite.length}/6 required). Keep your face visible and try again.`,
      };
    }

    const xs = finite.map((s) => s.nx).sort((a, b) => a - b);
    const ys = finite.map((s) => s.ny).sort((a, b) => a - b);
    const medX = xs[Math.floor(xs.length / 2)];
    const medY = ys[Math.floor(ys.length / 2)];

    // Reject outlier spikes far from median
    const filtered = finite.filter(
      (s) => Math.abs(s.nx - medX) <= 0.09 && Math.abs(s.ny - medY) <= 0.09
    );
    if (filtered.length < 5) {
      return {
        valid: false,
        reason: `Unstable movement detected at "${pt.label}". Hold steady while looking at the target.`,
      };
    }

    const meanX = filtered.reduce((acc, s) => acc + s.nx, 0) / filtered.length;
    const meanY = filtered.reduce((acc, s) => acc + s.ny, 0) / filtered.length;
    const varX =
      filtered.reduce((acc, s) => acc + (s.nx - meanX) ** 2, 0) / filtered.length;
    const varY =
      filtered.reduce((acc, s) => acc + (s.ny - meanY) ** 2, 0) / filtered.length;

    if (Math.sqrt(varX) > 0.055 || Math.sqrt(varY) > 0.055) {
      return {
        valid: false,
        reason: `High jitter during "${pt.label}" sampling. Try better lighting or steady posture.`,
      };
    }

    statsByPoint[pt.id] = { meanX, meanY };
  }

  const leftMeanX = (statsByPoint['top-left'].meanX + statsByPoint['bottom-left'].meanX) / 2;
  const rightMeanX = (statsByPoint['top-right'].meanX + statsByPoint['bottom-right'].meanX) / 2;
  const topMeanY = (statsByPoint['top-left'].meanY + statsByPoint['top-right'].meanY) / 2;
  const bottomMeanY = (statsByPoint['bottom-left'].meanY + statsByPoint['bottom-right'].meanY) / 2;

  const spanX = rightMeanX - leftMeanX;
  const spanY = bottomMeanY - topMeanY;

  if (spanX < 0.025 || spanY < 0.02) {
    return {
      valid: false,
      reason:
        'Insufficient left/right/up/down range detected during calibration. Please look clearly toward each target.',
    };
  }

  const expectedSpanX = 0.84 - 0.16; // 0.68
  const expectedSpanY = 0.78 - 0.22; // 0.56

  return {
    valid: true,
    calibration: {
      cx: statsByPoint.center.meanX,
      cy: statsByPoint.center.meanY,
      scaleX: Math.max(0.6, Math.min(3.5, expectedSpanX / spanX)),
      scaleY: Math.max(0.6, Math.min(3.5, expectedSpanY / spanY)),
      calibrated: true,
      pointCount: CALIBRATION_POINTS.length,
      validatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Maps screen-mirrored normalized coordinates into bounded viewport cursor coordinates.
 */
export function mapPoseToCursor({
  nx,
  ny,
  calibration,
  sensitivity = 3.2,
  deadzone = 0.018,
  viewportWidth = 1280,
  viewportHeight = 720,
  mirrorX = true,
  invertY = false,
  alreadyMirrored = true,
  gainMultiplier = 2.0,
}) {
  if (!isFiniteCoord(nx, ny)) {
    return {
      targetX: viewportWidth / 2,
      targetY: viewportHeight / 2,
      effDx: 0,
      effDy: 0,
      direction: 'Center',
      invalid: true,
    };
  }

  const screenNx = alreadyMirrored ? nx : mirrorX ? 1 - nx : nx;
  const screenNy = invertY ? 1 - ny : ny;

  const rawDx = (screenNx - (calibration?.cx ?? 0.5)) * (calibration?.scaleX ?? 1);
  const rawDy = (screenNy - (calibration?.cy ?? 0.5)) * (calibration?.scaleY ?? 1);

  const effDx = applyDeadzone(rawDx, deadzone);
  const effDy = applyDeadzone(rawDy, deadzone);

  const centerX = viewportWidth / 2;
  const centerY = viewportHeight / 2;
  const effectiveSens = calibration?.pointCount >= 5 ? sensitivity * 0.52 : sensitivity * gainMultiplier;

  const targetX =
    effDx === 0
      ? centerX
      : Math.max(24, Math.min(viewportWidth - 24, (0.5 + effDx * effectiveSens) * viewportWidth));

  const targetY =
    effDy === 0
      ? centerY
      : Math.max(24, Math.min(viewportHeight - 24, (0.5 + effDy * effectiveSens) * viewportHeight));

  return {
    targetX,
    targetY,
    screenNx,
    screenNy,
    effDx,
    effDy,
    direction: getDirectionLabel(effDx, effDy),
    invalid: false,
  };
}

export function smoothCursorPosition(prevPos, targetX, targetY, alpha = 0.28) {
  const nextX = prevPos.x + (targetX - prevPos.x) * alpha;
  const nextY = prevPos.y + (targetY - prevPos.y) * alpha;
  return {
    x: Math.abs(targetX - nextX) < 0.5 ? targetX : nextX,
    y: Math.abs(targetY - nextY) < 0.5 ? targetY : nextY,
  };
}

// Singleton MediaPipe loader so model loads once across mode switches
let sharedLandmarkerPromise = null;
async function getSharedFaceLandmarker() {
  if (!sharedLandmarkerPromise) {
    sharedLandmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: true,
      });
    })().catch(async () => {
      // Fallback to CPU delegate if WebGL GPU delegate fails on low-end device
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/face_landmarker.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: true,
      });
    });
  }
  return sharedLandmarkerPromise;
}

const CAMERA_MODES = new Set(['eye', 'head', 'combined']);

export function AdaptiveAccessibilityEngine({
  accessMethod = 'touch',
  currentPage = 'patient-home',
  lang = 'te',
  scanIntervalMs = 2200,
  dwellTimeMs = 1400,
  eyeSensitivity = 3.8,
  headSensitivity = 2.9,
  combinedEyeWeight = 0.55,
  onChangeAccessMethod,
  onUserActivity,
  onOpenHelp,
}) {
  const getViewportCenter = () => ({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 640,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 360,
  });

  const [paused, setPaused] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('idle'); // idle | initializing | ready | error
  const [trackingBackend, setTrackingBackend] = useState('mediapipe'); // mediapipe | optical | pointer
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [trackingError, setTrackingError] = useState(null);
  const [directionHint, setDirectionHint] = useState('Center');
  const [poseSummary, setPoseSummary] = useState({ yaw: 0, pitch: 0, roll: 0, blinking: false, faceFound: false });
  const [scanIndex, setScanIndex] = useState(0);

  // Multi-point calibration UI state
  const [calibrationUi, setCalibrationUi] = useState({
    active: false,
    mode: 'eye',
    pointIdx: 0,
    progressPct: 0,
    statusMessage: '',
    error: '',
  });
  const [centerCalStatus, setCenterCalStatus] = useState(0); // 0=idle, 1=sampling, 2=done

  // Voice Control state
  const [voiceListening, setVoiceListening] = useState(false);
  const [lastVoiceCmd, setLastVoiceCmd] = useState('');
  const [voiceError, setVoiceError] = useState('');

  // External switch hardware state
  const [externalSwitchConnected, setExternalSwitchConnected] = useState(false);
  const [hardwareNotice, setHardwareNotice] = useState('');

  // High-frequency Refs (updated at 60fps with ZERO React re-renders!)
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const cameraLockRef = useRef(false);
  const activeLoopIdRef = useRef(0);
  const rafIdRef = useRef(null);

  const cursorElRef = useRef(null);
  const dwellCircleRef = useRef(null);
  const dwellBadgeRef = useRef(null);

  const calibrationsRef = useRef(createInitialCalibrations());
  const centerCalSamplingRef = useRef({ active: false, mode: 'head', samples: [] });
  const multiPointCalRef = useRef({
    active: false,
    mode: 'eye',
    pointIdx: 0,
    samplesByPoint: {},
  });

  const smoothedPoseRef = useRef({ nx: 0.5, ny: 0.5, initialized: false });
  const lastValidCoordsRef = useRef({ eye: null, head: null });
  const lastFaceSeenAtRef = useRef(0);
  const cursorPosRef = useRef(getViewportCenter());
  const lastDirectionRef = useRef('Center');
  const lastPoseUiUpdateRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);

  const dwellTargetRef = useRef(null);
  const dwellStartRef = useRef(0);
  const lastViewedTextRef = useRef('');
  const lastHighlightedRef = useRef(null);

  const recognitionRef = useRef(null);
  const gamepadAdapterRef = useRef(null);
  const serialAdapterRef = useRef(null);

  const isCameraMode = CAMERA_MODES.has(accessMethod);
  const isSwitchMode = accessMethod === 'switch';
  const isVoiceMode = accessMethod === 'voice';
  const isActive = accessMethod !== 'touch';

  // Direct DOM cursor transform helper (no React setState per frame!)
  const applyCursorDom = useCallback((x, y) => {
    cursorPosRef.current = { x, y };
    if (cursorElRef.current) {
      cursorElRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    }
  }, []);

  const updateDwellDom = useCallback((pct, labelText) => {
    if (dwellCircleRef.current) {
      const offset = 125.6 - (125.6 * pct) / 100;
      dwellCircleRef.current.style.strokeDashoffset = String(offset);
    }
    if (dwellBadgeRef.current) {
      if (labelText) {
        dwellBadgeRef.current.style.display = 'flex';
        dwellBadgeRef.current.textContent = `${labelText} ${pct}%`;
      } else {
        dwellBadgeRef.current.style.display = 'none';
      }
    }
  }, []);

  const getScanItems = useCallback(() => {
    return Array.from(document.querySelectorAll('[data-scan-item="true"]')).filter(
      (el) => el.offsetParent !== null
    );
  }, []);

  const clearScanHighlight = useCallback(() => {
    if (lastHighlightedRef.current) {
      lastHighlightedRef.current.classList.remove('handsfree-scan-active');
      lastHighlightedRef.current = null;
    }
  }, []);

  const highlightAtIndex = useCallback(
    (idx) => {
      const items = getScanItems();
      clearScanHighlight();
      if (!items.length) return;
      const safeIdx = ((idx % items.length) + items.length) % items.length;
      const el = items[safeIdx];
      if (el) {
        el.classList.add('handsfree-scan-active');
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        lastHighlightedRef.current = el;
      }
      setScanIndex(safeIdx);
    },
    [getScanItems, clearScanHighlight]
  );

  const stepScan = useCallback(
    (delta = 1) => {
      const items = getScanItems();
      if (!items.length) return;
      const next = (((scanIndex + delta) % items.length) + items.length) % items.length;
      highlightAtIndex(next);
    },
    [getScanItems, scanIndex, highlightAtIndex]
  );

  const activateCurrentScanItem = useCallback(() => {
    const items = getScanItems();
    if (!items.length) return;
    const safeIdx = ((scanIndex % items.length) + items.length) % items.length;
    const target = items[safeIdx];
    if (target) {
      playChime('confirm');
      onUserActivity?.(accessMethod);
      target.click();
    }
  }, [getScanItems, scanIndex, accessMethod, onUserActivity]);

  const stopCamera = useCallback(() => {
    activeLoopIdRef.current += 1;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    cameraLockRef.current = false;
    setCameraStatus('idle');
  }, []);

  // Reset mode-transient states cleanly when accessMethod changes (without tearing down camera across eye<->head<->combined!)
  useEffect(() => {
    setPaused(false);
    setVoiceError('');
    setHardwareNotice('');
    setTrackingError(null);
    setCenterCalStatus(0);
    centerCalSamplingRef.current.active = false;
    multiPointCalRef.current.active = false;
    setCalibrationUi((prev) => ({ ...prev, active: false, error: '' }));
    smoothedPoseRef.current.initialized = false;
    lastDirectionRef.current = 'Center';
    setDirectionHint('Center');
    const c = getViewportCenter();
    applyCursorDom(c.x, c.y);
    updateDwellDom(0, '');

    if (!CAMERA_MODES.has(accessMethod)) {
      stopCamera();
      clearScanHighlight();
    }
  }, [accessMethod, stopCamera, clearScanHighlight, applyCursorDom, updateDwellDom]);

  // Re-sync scan highlight immediately on page change
  useEffect(() => {
    if ((isSwitchMode || isVoiceMode) && !paused) {
      const t = setTimeout(() => highlightAtIndex(0), 60);
      return () => clearTimeout(t);
    }
  }, [currentPage, isSwitchMode, isVoiceMode, paused, highlightAtIndex]);

  // ---------- 1. Switch Scanning + External Switch Adapters ----------
  useEffect(() => {
    if (!isSwitchMode || paused) {
      if (!isVoiceMode) clearScanHighlight();
      return;
    }
    highlightAtIndex(scanIndex);
    const timer = setInterval(() => {
      setScanIndex((prev) => {
        const items = getScanItems();
        if (!items.length) return 0;
        const next = (prev + 1) % items.length;
        clearScanHighlight();
        items[next].classList.add('handsfree-scan-active');
        items[next].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        lastHighlightedRef.current = items[next];
        return next;
      });
    }, scanIntervalMs);
    return () => {
      clearInterval(timer);
      clearScanHighlight();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSwitchMode, paused, scanIntervalMs]);

  useEffect(() => {
    if (!isSwitchMode || paused) return;
    const handleKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        activateCurrentScanItem();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepScan(1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepScan(-1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isSwitchMode, paused, activateCurrentScanItem, stepScan]);

  useEffect(() => {
    if (!isSwitchMode || paused) {
      gamepadAdapterRef.current?.disconnect();
      return;
    }
    const gp = new GamepadSwitchAdapter();
    gamepadAdapterRef.current = gp;
    const unsub = gp.subscribe((ev) => {
      if (ev.action === 'select') activateCurrentScanItem();
      if (ev.action === 'next') stepScan(1);
    });
    gp.connect().then((ok) => setExternalSwitchConnected(ok));
    return () => {
      unsub();
      gp.disconnect();
    };
  }, [isSwitchMode, paused, activateCurrentScanItem, stepScan]);

  // ---------- 2. Phase 2: Single-Stream Reliable Camera Initialization ----------
  const initializeCamera = useCallback(async () => {
    if (cameraLockRef.current || streamRef.current) return;
    cameraLockRef.current = true;
    setTrackingError(null);
    setCameraStatus('initializing');

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setTrackingError({
        code: 'INSECURE_CONTEXT',
        title: 'Secure Context Required',
        message: 'Camera access requires HTTPS or localhost / 127.0.0.1.',
        recoverable: false,
      });
      setCameraStatus('error');
      cameraLockRef.current = false;
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setTrackingError({
        code: 'UNSUPPORTED_BROWSER',
        title: 'Camera API Unsupported',
        message: 'This browser does not support webcam access. Using pointer dwell fallback.',
        recoverable: false,
      });
      setCameraStatus('error');
      setTrackingBackend('pointer');
      cameraLockRef.current = false;
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });

      if (!CAMERA_MODES.has(accessMethod) || paused) {
        stream.getTracks().forEach((t) => t.stop());
        cameraLockRef.current = false;
        return;
      }

      // Listen for unexpected camera unplug / interruption
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          setTrackingError({
            code: 'TRACKING_INTERRUPTED',
            title: 'Camera Disconnected',
            message: 'The webcam stream ended unexpectedly. Click Retry Camera to reconnect.',
            recoverable: true,
          });
          stopCamera();
        };
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await new Promise((resolve, reject) => {
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Video metadata failed to load'));
          };
          const cleanup = () => {
            videoEl.removeEventListener('loadedmetadata', onLoaded);
            videoEl.removeEventListener('error', onErr);
          };
          if (videoEl.readyState >= 1 && videoEl.videoWidth > 0) {
            resolve();
          } else {
            videoEl.addEventListener('loadedmetadata', onLoaded);
            videoEl.addEventListener('error', onErr);
          }
        });
        await videoEl.play();
      }

      setCameraStatus('ready');
    } catch (err) {
      const name = err?.name || '';
      const mappedErr =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? {
              code: 'PERMISSION_DENIED',
              title: 'Camera Permission Denied',
              message: 'Allow webcam access in your browser bar or use Switch Scanning / Touch instead.',
              recoverable: true,
            }
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
          ? {
              code: 'CAMERA_NOT_FOUND',
              title: 'No Camera Found',
              message: 'No webcam device was detected. Pointer dwell fallback or Switch Scanning is available.',
              recoverable: true,
            }
          : name === 'NotReadableError' || name === 'TrackStartError'
          ? {
              code: 'CAMERA_IN_USE',
              title: 'Camera Busy',
              message: 'Your webcam is being used by another application. Close it and click Retry Camera.',
              recoverable: true,
            }
          : {
              code: 'CAMERA_INIT_FAILED',
              title: 'Camera Initialization Failed',
              message: err?.message || 'Unable to start webcam stream.',
              recoverable: true,
            };
      setTrackingError(mappedErr);
      setCameraStatus('error');
      setTrackingBackend('pointer');
    } finally {
      cameraLockRef.current = false;
    }
  }, [accessMethod, paused, stopCamera]);

  useEffect(() => {
    if (!isCameraMode || paused) {
      stopCamera();
      return;
    }
    initializeCamera();
  }, [isCameraMode, paused, initializeCamera, stopCamera]);

  // Cleanup camera on unmount
  useEffect(() => () => stopCamera(), [stopCamera]);

  // ---------- 3. Calibration Triggers (Quick Center & 5-Point Screen Calibration) ----------
  const startQuickCenterCalibration = useCallback(() => {
    if (!isCameraMode) return;
    setCenterCalStatus(1);
    centerCalSamplingRef.current = {
      active: true,
      mode: accessMethod,
      samples: [],
    };
    const c = getViewportCenter();
    applyCursorDom(c.x, c.y);
    setDirectionHint('Calibrating Center...');
  }, [isCameraMode, accessMethod, applyCursorDom]);

  const startMultiPointCalibration = useCallback(() => {
    if (!isCameraMode || cameraStatus !== 'ready') {
      setCalibrationUi({
        active: false,
        mode: accessMethod,
        pointIdx: 0,
        progressPct: 0,
        statusMessage: '',
        error: 'Camera must be active before running 5-point calibration.',
      });
      return;
    }
    multiPointCalRef.current = {
      active: true,
      mode: accessMethod,
      pointIdx: 0,
      samplesByPoint: { center: [] },
    };
    setCalibrationUi({
      active: true,
      mode: accessMethod,
      pointIdx: 0,
      progressPct: 0,
      statusMessage: `Look / point toward "${CALIBRATION_POINTS[0].label}"`,
      error: '',
    });
  }, [isCameraMode, cameraStatus, accessMethod]);

  useEffect(() => {
    const onCalEvent = () => startQuickCenterCalibration();
    const onMultiCalEvent = () => startMultiPointCalibration();
    window.addEventListener('speakeasy:calibrate_tracking', onCalEvent);
    window.addEventListener('speakeasy:start_multipoint_calibration', onMultiCalEvent);
    return () => {
      window.removeEventListener('speakeasy:calibrate_tracking', onCalEvent);
      window.removeEventListener('speakeasy:start_multipoint_calibration', onMultiCalEvent);
    };
  }, [startQuickCenterCalibration, startMultiPointCalibration]);

  // ---------- 4. Unified Single rAF Landmark + Optical Fallback Pipeline ----------
  useEffect(() => {
    if (!isCameraMode || paused || cameraStatus !== 'ready') return;

    const loopId = ++activeLoopIdRef.current;
    let landmarker = null;
    let useOpticalFallback = false;

    const loadLandmarker = async () => {
      try {
        landmarker = await getSharedFaceLandmarker();
        if (activeLoopIdRef.current === loopId) {
          setTrackingBackend('mediapipe');
        }
      } catch (err) {
        useOpticalFallback = true;
        if (activeLoopIdRef.current === loopId) {
          setTrackingBackend('optical');
          setTrackingError({
            code: 'MODEL_LOAD_FAILED',
            title: 'Using Optical Fallback',
            message: `Landmark model unavailable (${err?.message || 'load error'}). Optical tracking is active.`,
            recoverable: true,
          });
        }
      }
    };
    loadLandmarker();

    const W = 96;
    const H = 72;

    const opticalSkinEstimate = (ctx) => {
      ctx.save();
      if (mirrorCamera) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoRef.current, 0, 0, W, H);
      ctx.restore();

      const frame = ctx.getImageData(0, 0, W, H).data;
      let sumX = 0;
      let sumY = 0;
      let weight = 0;
      for (let y = 6; y < H - 6; y++) {
        for (let x = 8; x < W - 8; x++) {
          const i = (y * W + x) * 4;
          const r = frame[i];
          const g = frame[i + 1];
          const b = frame[i + 2];
          if (r > 60 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15) {
            sumX += x;
            sumY += y;
            weight += 1;
          }
        }
      }
      if (weight < 30) return null;
      return { valid: true, nx: sumX / weight / W, ny: sumY / weight / H };
    };

    const runDwellCheck = () => {
      if (multiPointCalRef.current.active) {
        updateDwellDom(0, '');
        return;
      }
      const pos = cursorPosRef.current;
      const el = document.elementFromPoint(pos.x, pos.y);
      const scanTarget = el?.closest?.('[data-scan-item="true"]');
      if (!scanTarget) {
        if (dwellTargetRef.current) {
          dwellTargetRef.current.classList.remove('handsfree-scan-active');
        }
        dwellTargetRef.current = null;
        dwellStartRef.current = 0;
        lastViewedTextRef.current = '';
        updateDwellDom(0, '');
        return;
      }

      if (dwellTargetRef.current !== scanTarget) {
        if (dwellTargetRef.current) {
          dwellTargetRef.current.classList.remove('handsfree-scan-active');
        }
        dwellTargetRef.current = scanTarget;
        scanTarget.classList.add('handsfree-scan-active');
        dwellStartRef.current = Date.now();
        const txt = (scanTarget.innerText || '').split('\n')[0].slice(0, 26);
        lastViewedTextRef.current = txt;
        updateDwellDom(5, txt);
      } else {
        const elapsed = Date.now() - dwellStartRef.current;
        const pct = Math.min(100, Math.round((elapsed / dwellTimeMs) * 100));
        updateDwellDom(pct, lastViewedTextRef.current);
        if (elapsed >= dwellTimeMs) {
          dwellStartRef.current = Date.now() + 1100; // prevent accidental double click
          updateDwellDom(0, lastViewedTextRef.current);
          playChime('confirm');
          onUserActivity?.(accessMethod);
          scanTarget.click();
        }
      }
    };

    const frameLoop = (nowMs) => {
      if (activeLoopIdRef.current !== loopId) return;
      const video = videoRef.current;

      if (video && video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        let poseCoords = null;
        let eyeRes = null;
        let headRes = null;

        if (landmarker && !useOpticalFallback) {
          try {
            const result = landmarker.detectForVideo(video, nowMs);
            const landmarks = result?.faceLandmarks?.[0];
            const blendshapes = result?.faceBlendshapes?.[0]?.categories || [];

            if (landmarks) {
              lastFaceSeenAtRef.current = nowMs;
              headRes = extractHeadMetricsFromLandmarks(landmarks, mirrorCamera);
              eyeRes = extractEyeMetricsFromLandmarks(landmarks, blendshapes, mirrorCamera);

              if (headRes.valid) lastValidCoordsRef.current.head = headRes;
              if (eyeRes.valid && !eyeRes.isBlinking) lastValidCoordsRef.current.eye = eyeRes;

              if (accessMethod === 'head') {
                poseCoords = headRes.valid ? headRes : lastValidCoordsRef.current.head;
              } else if (accessMethod === 'eye') {
                if (eyeRes.valid && eyeRes.isBlinking) {
                  // Freeze smoothly during a blink instead of failing or jumping
                  poseCoords = lastValidCoordsRef.current.eye;
                } else {
                  poseCoords = eyeRes.valid ? eyeRes : lastValidCoordsRef.current.eye;
                }
              } else if (accessMethod === 'combined') {
                poseCoords = combineEyeAndHeadGaze(
                  eyeRes.valid && !eyeRes.isBlinking ? eyeRes : lastValidCoordsRef.current.eye,
                  headRes.valid ? headRes : lastValidCoordsRef.current.head,
                  combinedEyeWeight
                );
              }
            }
          } catch {
            // Keep tracking resilient on transient frame exception
          }
        } else if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            const opt = opticalSkinEstimate(ctx);
            if (opt) {
              lastFaceSeenAtRef.current = nowMs;
              poseCoords = opt;
            }
          }
        }

        // Handle face detection loss gracefully (auto-recovers on next detected frame)
        if (!poseCoords?.valid) {
          if (lastFaceSeenAtRef.current > 0 && nowMs - lastFaceSeenAtRef.current > 1400) {
            if (nowMs - lastPoseUiUpdateRef.current > 350) {
              lastPoseUiUpdateRef.current = nowMs;
              setPoseSummary((p) => ({ ...p, faceFound: false }));
              if (lastDirectionRef.current !== 'Searching for face...') {
                lastDirectionRef.current = 'Searching for face...';
                setDirectionHint('Searching for face...');
              }
            }
          }
        } else {
          // Reject sudden spike jumps > 0.35 in a single frame
          const prevPose = smoothedPoseRef.current;
          const jumpDist = prevPose.initialized
            ? Math.hypot(poseCoords.nx - prevPose.nx, poseCoords.ny - prevPose.ny)
            : 0;

          if (jumpDist < 0.38 && isFiniteCoord(poseCoords.nx, poseCoords.ny)) {
            // Adaptive smoothing: calm alpha when still, responsive alpha during fast turns
            const alpha = jumpDist > 0.04 ? 0.42 : 0.22;
            if (!prevPose.initialized) {
              smoothedPoseRef.current = { nx: poseCoords.nx, ny: poseCoords.ny, initialized: true };
            } else {
              smoothedPoseRef.current = {
                nx: prevPose.nx * (1 - alpha) + poseCoords.nx * alpha,
                ny: prevPose.ny * (1 - alpha) + poseCoords.ny * alpha,
                initialized: true,
              };
            }

            const snx = smoothedPoseRef.current.nx;
            const sny = smoothedPoseRef.current.ny;
            const modeKey = accessMethod;

            // Auto-capture initial neutral pose on first detection if uncalibrated
            if (!calibrationsRef.current[modeKey].calibrated) {
              calibrationsRef.current[modeKey] = {
                ...calibrationsRef.current[modeKey],
                cx: snx,
                cy: sny,
                calibrated: true,
              };
            }

            // Handle Multi-Point 5-Point Calibration Sampling
            if (multiPointCalRef.current.active) {
              const mp = multiPointCalRef.current;
              const currentPt = CALIBRATION_POINTS[mp.pointIdx];
              if (!eyeRes?.isBlinking) {
                mp.samplesByPoint[currentPt.id] = mp.samplesByPoint[currentPt.id] || [];
                mp.samplesByPoint[currentPt.id].push({ nx: snx, ny: sny });
              }
              const count = (mp.samplesByPoint[currentPt.id] || []).length;
              const pct = Math.min(100, Math.round((count / 14) * 100));
              setCalibrationUi((prev) => ({ ...prev, progressPct: pct }));

              if (count >= 14) {
                if (mp.pointIdx < CALIBRATION_POINTS.length - 1) {
                  const nextIdx = mp.pointIdx + 1;
                  mp.pointIdx = nextIdx;
                  mp.samplesByPoint[CALIBRATION_POINTS[nextIdx].id] = [];
                  playChime('confirm');
                  setCalibrationUi((prev) => ({
                    ...prev,
                    pointIdx: nextIdx,
                    progressPct: 0,
                    statusMessage: `Look / point toward "${CALIBRATION_POINTS[nextIdx].label}"`,
                  }));
                } else {
                  const validation = validateAndBuildMultiPointCalibration(mp.samplesByPoint);
                  mp.active = false;
                  if (validation.valid) {
                    calibrationsRef.current[modeKey] = validation.calibration;
                    playChime('success');
                    setCalibrationUi({
                      active: false,
                      mode: modeKey,
                      pointIdx: 0,
                      progressPct: 100,
                      statusMessage: '5-point calibration validated and saved!',
                      error: '',
                    });
                  } else {
                    setCalibrationUi({
                      active: false,
                      mode: modeKey,
                      pointIdx: 0,
                      progressPct: 0,
                      statusMessage: '',
                      error: validation.reason,
                    });
                  }
                }
              }
            } else if (centerCalSamplingRef.current.active && centerCalSamplingRef.current.mode === modeKey) {
              // Quick 1-click neutral center calibration
              if (!eyeRes?.isBlinking) {
                centerCalSamplingRef.current.samples.push({ nx: snx, ny: sny });
              }
              if (centerCalSamplingRef.current.samples.length >= 10) {
                const samples = centerCalSamplingRef.current.samples;
                const avgX = samples.reduce((s, p) => s + p.nx, 0) / samples.length;
                const avgY = samples.reduce((s, p) => s + p.ny, 0) / samples.length;
                calibrationsRef.current[modeKey] = {
                  ...calibrationsRef.current[modeKey],
                  cx: avgX,
                  cy: avgY,
                  calibrated: true,
                };
                centerCalSamplingRef.current.active = false;
                playChime('success');
                setCenterCalStatus(2);
                setTimeout(() => setCenterCalStatus(0), 1800);
              }
            } else {
              // Normal Cursor Mapping
              const activeSens =
                modeKey === 'eye'
                  ? eyeSensitivity
                  : modeKey === 'head'
                  ? headSensitivity
                  : (eyeSensitivity + headSensitivity) / 2;
              const deadzone = modeKey === 'eye' ? 0.015 : 0.020;

              const mapped = mapPoseToCursor({
                nx: snx,
                ny: sny,
                calibration: calibrationsRef.current[modeKey],
                sensitivity: activeSens,
                deadzone,
                viewportWidth: window.innerWidth,
                viewportHeight: window.innerHeight,
                alreadyMirrored: true,
                gainMultiplier: modeKey === 'eye' ? 2.3 : modeKey === 'combined' ? 2.2 : 2.0,
              });

              const nextPos = smoothCursorPosition(
                cursorPosRef.current,
                mapped.targetX,
                mapped.targetY,
                0.28
              );
              applyCursorDom(nextPos.x, nextPos.y);

              if (mapped.direction !== lastDirectionRef.current) {
                lastDirectionRef.current = mapped.direction;
                setDirectionHint(mapped.direction);
                window.dispatchEvent(
                  new CustomEvent('speakeasy:tracking_direction', {
                    detail: {
                      mode: modeKey,
                      direction: mapped.direction,
                      calibrated: calibrationsRef.current[modeKey].calibrated,
                    },
                  })
                );
              }
            }
          }

          // Throttle telemetry HUD state updates to ~4Hz to keep UI ultra-responsive
          if (nowMs - lastPoseUiUpdateRef.current > 240) {
            lastPoseUiUpdateRef.current = nowMs;
            setPoseSummary({
              yaw: Math.round(headRes?.yawDeg ?? 0),
              pitch: Math.round(headRes?.pitchDeg ?? 0),
              roll: Math.round(headRes?.rollDeg ?? 0),
              blinking: Boolean(eyeRes?.isBlinking),
              faceFound: true,
            });
          }
        }
      }

      runDwellCheck();
      rafIdRef.current = requestAnimationFrame(frameLoop);
    };

    rafIdRef.current = requestAnimationFrame(frameLoop);
    return () => {
      activeLoopIdRef.current += 1;
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (dwellTargetRef.current) {
        dwellTargetRef.current.classList.remove('handsfree-scan-active');
        dwellTargetRef.current = null;
      }
    };
  }, [
    isCameraMode,
    paused,
    cameraStatus,
    accessMethod,
    eyeSensitivity,
    headSensitivity,
    combinedEyeWeight,
    mirrorCamera,
    dwellTimeMs,
    onUserActivity,
    applyCursorDom,
    updateDwellDom,
  ]);

  // Pointer fallback when camera errored / unsupported
  useEffect(() => {
    if (!isCameraMode || paused || cameraStatus !== 'error') return;
    setTrackingBackend('pointer');
    const onMove = (e) => {
      applyCursorDom(e.clientX, e.clientY);
      const dx = (e.clientX - window.innerWidth / 2) / window.innerWidth;
      const dy = (e.clientY - window.innerHeight / 2) / window.innerHeight;
      const dir = getDirectionLabel(applyDeadzone(dx, 0.04), applyDeadzone(dy, 0.04));
      if (dir !== lastDirectionRef.current) {
        lastDirectionRef.current = dir;
        setDirectionHint(dir);
      }
    };
    const dwellTimer = setInterval(() => {
      const pos = cursorPosRef.current;
      const el = document.elementFromPoint(pos.x, pos.y);
      const scanTarget = el?.closest?.('[data-scan-item="true"]');
      if (!scanTarget) {
        if (dwellTargetRef.current) dwellTargetRef.current.classList.remove('handsfree-scan-active');
        dwellTargetRef.current = null;
        updateDwellDom(0, '');
        return;
      }
      if (dwellTargetRef.current !== scanTarget) {
        if (dwellTargetRef.current) dwellTargetRef.current.classList.remove('handsfree-scan-active');
        dwellTargetRef.current = scanTarget;
        scanTarget.classList.add('handsfree-scan-active');
        dwellStartRef.current = Date.now();
        lastViewedTextRef.current = (scanTarget.innerText || '').split('\n')[0].slice(0, 26);
        updateDwellDom(5, lastViewedTextRef.current);
      } else {
        const pct = Math.min(100, Math.round(((Date.now() - dwellStartRef.current) / dwellTimeMs) * 100));
        updateDwellDom(pct, lastViewedTextRef.current);
        if (pct >= 100) {
          dwellStartRef.current = Date.now() + 1100;
          updateDwellDom(0, lastViewedTextRef.current);
          playChime('confirm');
          onUserActivity?.(accessMethod);
          scanTarget.click();
        }
      }
    }, 60);
    window.addEventListener('mousemove', onMove);
    return () => {
      clearInterval(dwellTimer);
      window.removeEventListener('mousemove', onMove);
      if (dwellTargetRef.current) dwellTargetRef.current.classList.remove('handsfree-scan-active');
    };
  }, [isCameraMode, paused, cameraStatus, dwellTimeMs, accessMethod, onUserActivity, applyCursorDom, updateDwellDom]);

  // ---------- 5. Optional Voice Control Mode ----------
  const handleVoiceCommandText = useCallback(
    (transcript) => {
      const clean = (transcript || '').toLowerCase().trim();
      if (!clean) return;
      setLastVoiceCmd(clean);
      onUserActivity?.('voice');

      if (/(next|forward|తదుపరి|आगे)/.test(clean)) {
        stepScan(1);
        speakText('Next', 'en');
      } else if (/(previous|prev|back|వెనక్కి|पीछे)/.test(clean)) {
        stepScan(-1);
        speakText('Previous', 'en');
      } else if (/(select|open|choose|confirm|ఎంచుకో|चुनें)/.test(clean)) {
        activateCurrentScanItem();
      } else if (/(help|guide|సహాయం|मदद)/.test(clean)) {
        onOpenHelp?.();
      } else if (/(stop|pause|ఆపు|रुको)/.test(clean)) {
        setPaused(true);
        speakText('Stopped', 'en');
      }
    },
    [stepScan, activateCurrentScanItem, onOpenHelp, onUserActivity]
  );

  useEffect(() => {
    if (!isVoiceMode || paused) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setVoiceListening(false);
      if (!isSwitchMode) clearScanHighlight();
      return;
    }

    highlightAtIndex(scanIndex);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError('Browser Speech Recognition is unavailable here. Use Next / Select buttons below.');
      return;
    }

    const rec = new SR();
    rec.lang = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;

    rec.onstart = () => setVoiceListening(true);
    rec.onresult = (ev) => {
      const last = ev.results?.[ev.results.length - 1]?.[0]?.transcript || '';
      handleVoiceCommandText(last);
    };
    rec.onerror = (ev) => {
      if (ev.error !== 'no-speech') {
        setVoiceError(`Voice recognition: ${ev.error}. Optional command buttons remain active.`);
      }
      setVoiceListening(false);
    };
    rec.onend = () => setVoiceListening(false);

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {
      setVoiceError('Microphone speech recognition could not start.');
    }

    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVoiceMode, paused, lang]);

  const handleConnectSerialSwitch = async () => {
    const adapter = serialAdapterRef.current || new WebSerialSwitchAdapter();
    serialAdapterRef.current = adapter;
    const ok = await adapter.connect();
    setHardwareNotice(
      ok
        ? 'External Serial Assistive Switch connected.'
        : 'WebSerial switch cancelled or not supported in this browser.'
    );
  };

  const handleProbeBCI = async () => {
    const bci = new FutureBCIHardwareAdapter();
    const res = await bci.connect();
    setHardwareNotice(res.reason);
  };

  if (!isActive) return null;

  const activeCalPt = CALIBRATION_POINTS[calibrationUi.pointIdx] || CALIBRATION_POINTS[0];

  return (
    <>
      {/* Rendered off-screen elements (opacity-0, NOT display:none) so Chrome decodes live video frames */}
      <video ref={videoRef} playsInline muted className="fixed top-0 left-0 w-1 h-1 opacity-0 pointer-events-none" />
      <canvas ref={canvasRef} width={96} height={72} className="fixed top-0 left-0 w-1 h-1 opacity-0 pointer-events-none" />

      {/* Persistent Adaptive Engine Bar */}
      <div
        data-scan-ignore="true"
        className="sticky top-[62px] z-20 bg-slate-900 text-white border-b border-teal-500/40 px-3 sm:px-6 py-2.5 shadow-lg"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-600 text-white text-xs font-extrabold uppercase">
              {isSwitchMode ? (
                <ScanLine className="w-3.5 h-3.5" />
              ) : accessMethod === 'eye' ? (
                <Eye className="w-3.5 h-3.5" />
              ) : accessMethod === 'combined' ? (
                <Layers className="w-3.5 h-3.5" />
              ) : accessMethod === 'head' ? (
                <Move className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              {accessMethod === 'switch'
                ? 'Switch Scanning'
                : accessMethod === 'eye'
                ? 'Eye Tracking'
                : accessMethod === 'combined'
                ? 'Eye + Head Combined'
                : accessMethod === 'head'
                ? 'Head Movement'
                : 'Voice Control'}
            </span>

            {isCameraMode && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-emerald-300">
                {cameraStatus === 'ready' ? (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      Local In-Memory ({trackingBackend === 'mediapipe' ? 'MediaPipe 478-pt' : 'Optical'})
                    </span>
                  </>
                ) : cameraStatus === 'initializing' ? (
                  <span>Starting camera...</span>
                ) : (
                  <>
                    <CameraOff className="w-3.5 h-3.5 text-amber-300" />
                    <span className="text-amber-200">Pointer Dwell Fallback</span>
                  </>
                )}
              </span>
            )}

            {isCameraMode && !paused && (
              <span className="px-2.5 py-1 rounded-full bg-sky-900/80 border border-sky-500 text-xs font-bold text-sky-200">
                Direction: {directionHint}
              </span>
            )}

            {isCameraMode && cameraStatus === 'ready' && !paused && (accessMethod === 'head' || accessMethod === 'combined') && (
              <span className="hidden md:inline-block px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300">
                Yaw {poseSummary.yaw}° • Pitch {poseSummary.pitch}° • Roll {poseSummary.roll}°
              </span>
            )}

            {isCameraMode && cameraStatus === 'ready' && poseSummary.blinking && accessMethod === 'eye' && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-900 text-indigo-200 text-[11px] font-bold">
                Blink Held
              </span>
            )}

            {isSwitchMode && (
              <span className="text-xs text-teal-200 font-semibold">
                {externalSwitchConnected
                  ? 'External Gamepad Switch Active'
                  : 'Space / Enter or Select Highlighted'}
              </span>
            )}

            {isVoiceMode && (
              <span className="text-xs text-teal-200 font-semibold flex items-center gap-1.5">
                {voiceListening ? (
                  <Mic className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                ) : (
                  <MicOff className="w-3.5 h-3.5 text-amber-300" />
                )}
                {lastVoiceCmd ? `Heard: "${lastVoiceCmd}"` : voiceError || 'Say: Next, Previous, Select, Help, Stop'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(isSwitchMode || isVoiceMode) && !paused && (
              <>
                <button
                  type="button"
                  onClick={() => stepScan(-1)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => stepScan(1)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={activateCurrentScanItem}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs"
                >
                  Select
                </button>
              </>
            )}

            {isCameraMode && !paused && (
              <>
                <button
                  type="button"
                  onClick={() => setMirrorCamera((m) => !m)}
                  className={`px-2.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 border ${
                    mirrorCamera
                      ? 'bg-slate-800 border-teal-500 text-teal-200'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  <span>Mirror: {mirrorCamera ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={startQuickCenterCalibration}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center gap-1"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>
                    {centerCalStatus === 1
                      ? 'Hold Straight...'
                      : centerCalStatus === 2
                      ? 'Centered ✓'
                      : 'Quick Center'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={startMultiPointCalibration}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>5-Point Calibrate</span>
                </button>
              </>
            )}

            {isSwitchMode && (
              <>
                <button
                  type="button"
                  onClick={handleConnectSerialSwitch}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1"
                >
                  <Cpu className="w-3.5 h-3.5" /> Ext Switch
                </button>
                <button
                  type="button"
                  onClick={handleProbeBCI}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                >
                  BCI Port
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className={`px-3 py-1.5 rounded-xl font-extrabold text-xs flex items-center gap-1 ${
                paused
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              }`}
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{paused ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                clearScanHighlight();
                onChangeAccessMethod('touch');
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center gap-1"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
          </div>
        </div>

        {/* Centralized Error & Recovery Banner */}
        {trackingError && (
          <div className="max-w-7xl mx-auto mt-2 px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-500 text-xs text-rose-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>
                <strong>{trackingError.title}:</strong> {trackingError.message}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {trackingError.recoverable && (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    initializeCamera();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white text-rose-950 font-extrabold text-xs flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Retry Camera
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onChangeAccessMethod('switch');
                }}
                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-extrabold text-xs"
              >
                Use Switch Scan
              </button>
            </div>
          </div>
        )}

        {/* Calibration Result / Failure Banner */}
        {(calibrationUi.statusMessage || calibrationUi.error) && !calibrationUi.active && (
          <div
            className={`max-w-7xl mx-auto mt-2 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 ${
              calibrationUi.error
                ? 'bg-amber-950 border border-amber-400 text-amber-100'
                : 'bg-emerald-950 border border-emerald-400 text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{calibrationUi.error || calibrationUi.statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setCalibrationUi((p) => ({ ...p, statusMessage: '', error: '' }))}
              className="underline text-xs"
            >
              Dismiss
            </button>
          </div>
        )}

        {hardwareNotice && (
          <div className="max-w-7xl mx-auto mt-2 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{hardwareNotice}</span>
          </div>
        )}
      </div>

      {/* 5-Point Calibration Overlay */}
      {calibrationUi.active && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm text-white">
          <div className="max-w-lg mx-auto mt-8 bg-slate-900 border border-teal-500/40 rounded-3xl p-5 text-center space-y-2 shadow-2xl">
            <div className="text-xs uppercase font-extrabold tracking-wider text-teal-300">
              5-Point {calibrationUi.mode.toUpperCase()} Calibration • Point {calibrationUi.pointIdx + 1} /{' '}
              {CALIBRATION_POINTS.length}
            </div>
            <div className="text-lg font-extrabold">{calibrationUi.statusMessage}</div>
            <div className="text-xs text-slate-300">
              Hold steady while sampling ({calibrationUi.progressPct}%)
            </div>
            <button
              type="button"
              onClick={() => {
                multiPointCalRef.current.active = false;
                setCalibrationUi((p) => ({ ...p, active: false, error: 'Calibration cancelled.' }));
              }}
              className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
            >
              Cancel Calibration
            </button>
          </div>

          <div
            style={{
              left: `${activeCalPt.xPct * 100}%`,
              top: `${activeCalPt.yPct * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="fixed flex flex-col items-center gap-2"
          >
            <div className="w-16 h-16 rounded-full bg-teal-500/30 border-4 border-teal-400 flex items-center justify-center animate-pulse shadow-2xl">
              <div className="w-5 h-5 rounded-full bg-white shadow" />
            </div>
            <span className="px-3 py-1 rounded-full bg-black/75 text-xs font-extrabold">
              {activeCalPt.label} ({calibrationUi.progressPct}%)
            </span>
          </div>
        </div>
      )}

      {/* Zero-Re-Render Floating Dwell Cursor */}
      {isCameraMode && !paused && !calibrationUi.active && (
        <div
          ref={cursorElRef}
          style={{
            left: '0px',
            top: '0px',
            transform: `translate3d(${cursorPosRef.current.x}px, ${cursorPosRef.current.y}px, 0) translate(-50%, -50%)`,
          }}
          className="fixed z-50 pointer-events-none flex flex-col items-center will-change-transform"
        >
          <div className="relative w-16 h-16 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="rgba(13, 148, 136, 0.14)"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth="3"
              />
              <circle
                ref={dwellCircleRef}
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#14b8a6"
                strokeWidth="4.5"
                strokeDasharray={125.6}
                strokeDashoffset={125.6}
                strokeLinecap="round"
              />
            </svg>
            <div className="w-3 h-3 rounded-full bg-teal-600 border-2 border-white shadow absolute" />
          </div>
          <div
            ref={dwellBadgeRef}
            style={{ display: 'none' }}
            className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-900/90 text-white text-[10px] font-extrabold shadow items-center gap-1"
          />
        </div>
      )}
    </>
  );
}
