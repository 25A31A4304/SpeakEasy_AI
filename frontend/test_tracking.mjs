import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const entry = path.resolve('src/engine/AdaptiveAccessibilityEngine.jsx');
const outFile = path.resolve('node_modules/.cache/test-adaptive-engine.mjs');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

await esbuild.build({
  entryPoints: [entry],
  outfile: outFile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['react', 'lucide-react', '@mediapipe/tasks-vision'],
});

const mod = await import(pathToFileURL(outFile).href);
const {
  CALIBRATION_POINTS,
  createInitialCalibrations,
  isFiniteCoord,
  applyDeadzone,
  extractEyeMetricsFromLandmarks,
  extractHeadMetricsFromLandmarks,
  combineEyeAndHeadGaze,
  validateAndBuildMultiPointCalibration,
  mapPoseToCursor,
  smoothCursorPosition,
} = mod;

const VP_W = 1280;
const VP_H = 720;
const CENTER_X = VP_W / 2;
const CENTER_Y = VP_H / 2;

// Helper to build a synthetic 478-point MediaPipe FaceLandmarker array
function makeFaceLandmarks({
  irisOffsetX = 0, // raw camera x offset inside eye socket (- = camera left / user right, + = camera right / user left)
  irisOffsetY = 0, // (- = up, + = down)
  noseOffsetX = 0, // raw camera x offset from cheek midpoint (+ = head turned left in raw cam)
  noseOffsetY = 0, // (- = head tilted up, + = head tilted down)
  eyeOpenScale = 1, // < 0.35 simulates blink
  faceScale = 1,
} = {}) {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const cx = 0.5;
  const cy = 0.5;
  const s = faceScale;

  // Head landmarks (raw camera frame: viewer left = 0, viewer right = 1)
  lm[234] = { x: cx - 0.14 * s, y: cy, z: 0 }; // person's right cheek (camera left)
  lm[454] = { x: cx + 0.14 * s, y: cy, z: 0 }; // person's left cheek (camera right)
  lm[10] = { x: cx, y: cy - 0.18 * s, z: 0 }; // forehead
  lm[152] = { x: cx, y: cy + 0.18 * s, z: 0 }; // chin
  // Neutral nose at eyeMidY + 0.26 * faceHeight
  const eyeMidY = cy - 0.05 * s;
  const faceH = 0.36 * s;
  lm[1] = {
    x: cx + noseOffsetX * s,
    y: eyeMidY + (0.26 + noseOffsetY) * faceH,
    z: -0.05,
  };

  // Left eye in raw camera frame (33 outer, 133 inner, 159 top, 145 bottom, 468 iris)
  const eyeH = 0.018 * s * eyeOpenScale;
  lm[33] = { x: cx + 0.09 * s, y: eyeMidY, z: 0 };
  lm[133] = { x: cx + 0.03 * s, y: eyeMidY, z: 0 };
  lm[159] = { x: cx + 0.06 * s, y: eyeMidY - eyeH, z: 0 };
  lm[145] = { x: cx + 0.06 * s, y: eyeMidY + eyeH, z: 0 };
  lm[468] = {
    x: cx + (0.06 + irisOffsetX * 0.04) * s,
    y: eyeMidY + irisOffsetY * 0.03 * s,
    z: 0,
  };

  // Right eye in raw camera frame (362 inner, 263 outer, 386 top, 374 bottom, 473 iris)
  lm[362] = { x: cx - 0.03 * s, y: eyeMidY, z: 0 };
  lm[263] = { x: cx - 0.09 * s, y: eyeMidY, z: 0 };
  lm[386] = { x: cx - 0.06 * s, y: eyeMidY - eyeH, z: 0 };
  lm[374] = { x: cx - 0.06 * s, y: eyeMidY + eyeH, z: 0 };
  lm[473] = {
    x: cx + (-0.06 + irisOffsetX * 0.04) * s,
    y: eyeMidY + irisOffsetY * 0.03 * s,
    z: 0,
  };

  return lm;
}

// 1. Separate Eye, Head, and Combined Calibrations
const cals = createInitialCalibrations();
assert.ok(cals.eye && cals.head && cals.combined);
cals.eye.cx = 0.44;
assert.equal(cals.head.cx, 0.5, 'Calibrations must remain isolated per mode');

// 2. Eye Landmark Extraction & All 4 Directions + Center + Distance Invariance
const eyeNeutral = extractEyeMetricsFromLandmarks(makeFaceLandmarks(), [], true);
assert.equal(eyeNeutral.valid, true);
assert.equal(eyeNeutral.isBlinking, false);
assert.ok(Math.abs(eyeNeutral.nx - 0.5) < 0.01 && Math.abs(eyeNeutral.ny - 0.5) < 0.01);

// Scaled face (distance invariance: 0.6x smaller face)
const eyeFar = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ faceScale: 0.6 }), [], true);
assert.ok(Math.abs(eyeFar.nx - eyeNeutral.nx) < 0.01, 'Normalized iris gaze must be distance-invariant');

// Look LEFT in mirrored camera (iris shifts right in raw cam -> irisOffsetX > 0 -> screen nx < 0.5)
const eyeLeft = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ irisOffsetX: +0.55 }), [], true);
const mapEyeLeft = mapPoseToCursor({
  nx: eyeLeft.nx,
  ny: eyeLeft.ny,
  calibration: { cx: eyeNeutral.nx, cy: eyeNeutral.ny, scaleX: 1, scaleY: 1, calibrated: true },
  sensitivity: 3.8,
  deadzone: 0.015,
  viewportWidth: VP_W,
  viewportHeight: VP_H,
});
assert.ok(mapEyeLeft.targetX < CENTER_X, `Eye look left must move left (${mapEyeLeft.targetX})`);
assert.equal(mapEyeLeft.direction, 'Left');

// Look RIGHT
const eyeRight = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ irisOffsetX: -0.55 }), [], true);
const mapEyeRight = mapPoseToCursor({
  nx: eyeRight.nx,
  ny: eyeRight.ny,
  calibration: { cx: eyeNeutral.nx, cy: eyeNeutral.ny, scaleX: 1, scaleY: 1, calibrated: true },
  sensitivity: 3.8,
  deadzone: 0.015,
  viewportWidth: VP_W,
  viewportHeight: VP_H,
});
assert.ok(mapEyeRight.targetX > CENTER_X, `Eye look right must move right (${mapEyeRight.targetX})`);
assert.equal(mapEyeRight.direction, 'Right');

// Look UP & DOWN
const eyeUp = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ irisOffsetY: -0.45 }), [], true);
const mapEyeUp = mapPoseToCursor({
  nx: eyeUp.nx,
  ny: eyeUp.ny,
  calibration: { cx: eyeNeutral.nx, cy: eyeNeutral.ny, scaleX: 1, scaleY: 1, calibrated: true },
  sensitivity: 3.8,
  deadzone: 0.015,
  viewportWidth: VP_W,
  viewportHeight: VP_H,
});
assert.ok(mapEyeUp.targetY < CENTER_Y, 'Eye look up must move up');
assert.equal(mapEyeUp.direction, 'Up');

const eyeDown = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ irisOffsetY: +0.45 }), [], true);
const mapEyeDown = mapPoseToCursor({
  nx: eyeDown.nx,
  ny: eyeDown.ny,
  calibration: { cx: eyeNeutral.nx, cy: eyeNeutral.ny, scaleX: 1, scaleY: 1, calibrated: true },
  sensitivity: 3.8,
  deadzone: 0.015,
  viewportWidth: VP_W,
  viewportHeight: VP_H,
});
assert.ok(mapEyeDown.targetY > CENTER_Y, 'Eye look down must move down');
assert.equal(mapEyeDown.direction, 'Down');

// 3. Blink Detection (both EAR and blendshape) + Partial Visibility (1 eye missing)
const blinkByEar = extractEyeMetricsFromLandmarks(makeFaceLandmarks({ eyeOpenScale: 0.2 }), [], true);
assert.equal(blinkByEar.isBlinking, true, 'Low EAR must detect blink');
const blinkByBlendshape = extractEyeMetricsFromLandmarks(
  makeFaceLandmarks(),
  [{ categoryName: 'eyeBlinkLeft', score: 0.72 }],
  true
);
assert.equal(blinkByBlendshape.isBlinking, true, 'Blendshape must detect blink');

const partialLm = makeFaceLandmarks({ irisOffsetX: -0.5 });
partialLm[473] = null; // occlude right iris
const partialEye = extractEyeMetricsFromLandmarks(partialLm, [], true);
assert.equal(partialEye.valid, true, 'Should recover smoothly when one eye is occluded');

// 4. 3D Head Pose Estimation (Yaw, Pitch, Roll & 4 Directions + Center)
const headCenter = extractHeadMetricsFromLandmarks(makeFaceLandmarks(), true);
assert.equal(headCenter.valid, true);
assert.ok(Math.abs(headCenter.yawDeg) < 1 && Math.abs(headCenter.pitchDeg) < 1);

const headLeft = extractHeadMetricsFromLandmarks(makeFaceLandmarks({ noseOffsetX: +0.05 }), true);
assert.ok(headLeft.yawDeg < -10 && headLeft.nx < headCenter.nx, 'Head yaw left must move left');
const headRight = extractHeadMetricsFromLandmarks(makeFaceLandmarks({ noseOffsetX: -0.05 }), true);
assert.ok(headRight.yawDeg > 10 && headRight.nx > headCenter.nx, 'Head yaw right must move right');
const headUp = extractHeadMetricsFromLandmarks(makeFaceLandmarks({ noseOffsetY: -0.08 }), true);
assert.ok(headUp.pitchDeg < -5 && headUp.ny < headCenter.ny, 'Head pitch up must move up');
const headDown = extractHeadMetricsFromLandmarks(makeFaceLandmarks({ noseOffsetY: +0.08 }), true);
assert.ok(headDown.pitchDeg > 5 && headDown.ny > headCenter.ny, 'Head pitch down must move down');

// 5. Combined Eye + Head Mode Blending & Blink Fallback
const combined = combineEyeAndHeadGaze(eyeRight, headCenter, 0.7);
assert.equal(combined.valid, true);
assert.equal(combined.source, 'combined');
assert.ok(combined.nx > headCenter.nx, 'Combined gaze reflects eye shift when weighted');

const combinedDuringBlink = combineEyeAndHeadGaze({ ...eyeRight, isBlinking: true }, headLeft, 0.7);
assert.equal(combinedDuringBlink.source, 'head-fallback', 'Should fall back cleanly to head pose during blink');

// 6. 5-Point Multi-Point Calibration Validation (Rejects invalid, Accepts valid with outlier rejection)
const badSamples = { center: [{ nx: 0.5, ny: 0.5 }] };
assert.equal(validateAndBuildMultiPointCalibration(badSamples).valid, false, 'Must reject incomplete calibration');

const zeroRangeSamples = {};
for (const pt of CALIBRATION_POINTS) {
  zeroRangeSamples[pt.id] = Array.from({ length: 10 }, () => ({ nx: 0.5, ny: 0.5 }));
}
assert.equal(validateAndBuildMultiPointCalibration(zeroRangeSamples).valid, false, 'Must reject zero-span calibration');

const validSamples = {
  center: [...Array.from({ length: 9 }, () => ({ nx: 0.50, ny: 0.50 })), { nx: 0.95, ny: 0.95 }], // includes 1 spike outlier!
  'top-left': Array.from({ length: 10 }, () => ({ nx: 0.36, ny: 0.38 })),
  'top-right': Array.from({ length: 10 }, () => ({ nx: 0.64, ny: 0.38 })),
  'bottom-left': Array.from({ length: 10 }, () => ({ nx: 0.36, ny: 0.62 })),
  'bottom-right': Array.from({ length: 10 }, () => ({ nx: 0.64, ny: 0.62 })),
};
const calResult = validateAndBuildMultiPointCalibration(validSamples);
assert.equal(calResult.valid, true, `Valid 5-point calibration should succeed: ${calResult.reason}`);
assert.equal(calResult.calibration.pointCount, 5);
assert.ok(Math.abs(calResult.calibration.cx - 0.5) < 0.01, 'Outlier spike must be rejected');

// 7. Invalid NaN coordinate protection & smoothing
const invalidMapped = mapPoseToCursor({ nx: NaN, ny: 0.5, calibration: calResult.calibration });
assert.equal(invalidMapped.invalid, true);
assert.equal(isFiniteCoord(NaN, 0.5), false);
assert.equal(applyDeadzone(0.01, 0.02), 0);

let pos = { x: CENTER_X, y: CENTER_Y };
for (let i = 0; i < 10; i++) pos = smoothCursorPosition(pos, mapEyeRight.targetX, mapEyeUp.targetY, 0.28);
assert.ok(pos.x > CENTER_X && pos.y < CENTER_Y);

console.log('ALL MEDIAPIPE LANDMARK, 3D HEAD POSE, COMBINED, AND 5-POINT CALIBRATION TESTS PASSED!');
