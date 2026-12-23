import React, { useEffect, useState } from 'react';
import {
  Hand,
  Eye,
  Move,
  ScanLine,
  Mic,
  AlertTriangle,
  ShieldCheck,
  ArrowLeft,
  Cpu,
  Crosshair,
  Target,
  Layers,
} from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';

const MODE_INFO = {
  'touch-mode': {
    modeId: 'touch',
    title: 'Touch Communication Mode',
    subtitle: 'Large, high-contrast rounded picture cards designed for finger or stylus touch.',
    icon: Hand,
    badge: 'Standard Accessible Touch',
    experimental: false,
    accent: 'from-teal-600 to-emerald-600',
  },
  'eye-tracking': {
    modeId: 'eye',
    title: 'Eye Tracking Mode',
    subtitle:
      'Look at any picture card and hold steady until the dwell ring fills 100%. Use the top bar to Calibrate or Pause anytime.',
    icon: Eye,
    badge: 'Experimental Webcam Gaze Feature',
    experimental: true,
    accent: 'from-indigo-600 to-sky-600',
  },
  'head-tracking': {
    modeId: 'head',
    title: 'Head Movement Mode',
    subtitle:
      'Use 3D head yaw & pitch to steer smoothly across cards, and hold steady on a picture to select.',
    icon: Move,
    badge: 'MediaPipe 3D Head-Pose Navigation',
    experimental: true,
    accent: 'from-sky-600 to-cyan-600',
  },
  'combined-tracking': {
    modeId: 'combined',
    title: 'Combined Eye + Head Tracking',
    subtitle:
      'Combines iris gaze and 3D head movement smoothly with configurable weights and 5-point calibration.',
    icon: Layers,
    badge: 'Combined Gaze + Head Pose',
    experimental: true,
    accent: 'from-teal-600 to-indigo-600',
  },
  'switch-scanning': {
    modeId: 'switch',
    title: 'Switch Scanning Mode',
    subtitle:
      'Pictures highlight one by one automatically. Press Spacebar, Enter, or an external adaptive switch to select.',
    icon: ScanLine,
    badge: 'Single-Switch & External Hardware Ready',
    experimental: false,
    accent: 'from-emerald-600 to-teal-600',
  },
  'voice-control': {
    modeId: 'voice',
    title: 'Voice Control Mode (Optional)',
    subtitle:
      'Optional spoken commands: "Next", "Previous", "Select", "Help", or "Stop". Touch and switch buttons always remain available.',
    icon: Mic,
    badge: 'Optional Speech Recognition',
    experimental: false,
    accent: 'from-violet-600 to-indigo-600',
  },
};

export function AccessibilityModeView({
  screenId,
  cards,
  lang,
  profile,
  combinedEyeWeight = 0.55,
  onChangeCombinedEyeWeight,
  onSelectCard,
  onUpdateSettings,
  onSwitchFallbackMode,
  onOpenEmergency,
  onBackHome,
}) {
  const meta = MODE_INFO[screenId] || MODE_INFO['touch-mode'];
  const Icon = meta.icon;
  const [liveDirection, setLiveDirection] = useState('Center');

  useEffect(() => {
    const onDir = (ev) => {
      if (ev.detail?.direction) setLiveDirection(ev.detail.direction);
    };
    window.addEventListener('speakeasy:tracking_direction', onDir);
    return () => window.removeEventListener('speakeasy:tracking_direction', onDir);
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-5">
      {/* Mode Header Banner */}
      <div className={`rounded-[2rem] bg-gradient-to-r ${meta.accent} text-white p-5 sm:p-6 shadow-lg space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
              <Icon className="w-7 h-7" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                Adaptive Accessibility Engine • {meta.badge}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold">{meta.title}</h1>
            </div>
          </div>

          <button
            type="button"
            data-scan-item="true"
            onClick={onBackHome}
            className="px-4 py-2.5 rounded-2xl bg-white text-slate-900 font-extrabold text-sm flex items-center gap-1.5 shadow"
          >
            <ArrowLeft className="w-4 h-4" /> Home
          </button>
        </div>

        <p className="text-sm text-white/95 max-w-3xl">{meta.subtitle}</p>

        {meta.experimental && (
          <div className="p-3 rounded-2xl bg-black/25 border border-white/25 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                <strong>Experimental Notice:</strong> Standard webcams estimate gaze/head movement locally
                in-memory (never recorded). Switch anytime if accuracy varies:
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSwitchFallbackMode('switch-scanning', 'switch')}
                className="px-3 py-1 rounded-xl bg-white text-slate-900 font-extrabold text-xs"
              >
                Use Switch Scan
              </button>
              <button
                type="button"
                onClick={() => onSwitchFallbackMode('touch-mode', 'touch')}
                className="px-3 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white font-extrabold text-xs"
              >
                Use Touch
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Mode Calibration & Sensitivity Controls */}
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        {screenId === 'eye-tracking' && (
          <>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Eye Sensitivity ({Number(profile?.eye_sensitivity || 3.8).toFixed(1)}x)
              </label>
              <input
                type="range"
                min="1.5"
                max="6.0"
                step="0.2"
                value={profile?.eye_sensitivity || 3.8}
                onChange={(e) => onUpdateSettings({ eye_sensitivity: Number(e.target.value) })}
                className="w-full accent-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Dwell Selection Countdown ({profile?.dwell_time_ms || 1400} ms)
              </label>
              <input
                type="range"
                min="600"
                max="3200"
                step="200"
                value={profile?.dwell_time_ms || 1400}
                onChange={(e) => onUpdateSettings({ dwell_time_ms: Number(e.target.value) })}
                className="w-full accent-indigo-600"
              />
            </div>
            <div className="text-xs text-slate-500 font-semibold flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:calibrate_tracking'))}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Crosshair className="w-3.5 h-3.5" /> Quick Center
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:start_multipoint_calibration'))}
                className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Target className="w-3.5 h-3.5" /> 5-Point Calibrate
              </button>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-900 font-extrabold">
                Gaze: {liveDirection}
              </span>
            </div>
          </>
        )}

        {screenId === 'head-tracking' && (
          <>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Head Sensitivity ({Number(profile?.head_sensitivity || 2.9).toFixed(1)}x)
              </label>
              <input
                type="range"
                min="1.5"
                max="5.5"
                step="0.2"
                value={profile?.head_sensitivity || 2.9}
                onChange={(e) => onUpdateSettings({ head_sensitivity: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Dwell Confirm Delay ({profile?.dwell_time_ms || 1400} ms)
              </label>
              <input
                type="range"
                min="800"
                max="3200"
                step="200"
                value={profile?.dwell_time_ms || 1400}
                onChange={(e) => onUpdateSettings({ dwell_time_ms: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </div>
            <div className="text-xs text-slate-500 font-semibold flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:calibrate_tracking'))}
                className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Crosshair className="w-3.5 h-3.5" /> Quick Center
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:start_multipoint_calibration'))}
                className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Target className="w-3.5 h-3.5" /> 5-Point Calibrate
              </button>
              <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-900 font-extrabold">
                Head: {liveDirection}
              </span>
            </div>
          </>
        )}

        {screenId === 'combined-tracking' && (
          <>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Eye vs Head Blend ({Math.round(combinedEyeWeight * 100)}% Eye / {Math.round((1 - combinedEyeWeight) * 100)}% Head)
              </label>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.05"
                value={combinedEyeWeight}
                onChange={(e) => onChangeCombinedEyeWeight?.(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Dwell Selection Delay ({profile?.dwell_time_ms || 1400} ms)
              </label>
              <input
                type="range"
                min="600"
                max="3200"
                step="200"
                value={profile?.dwell_time_ms || 1400}
                onChange={(e) => onUpdateSettings({ dwell_time_ms: Number(e.target.value) })}
                className="w-full accent-teal-600"
              />
            </div>
            <div className="text-xs text-slate-500 font-semibold flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:calibrate_tracking'))}
                className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Crosshair className="w-3.5 h-3.5" /> Quick Center
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('speakeasy:start_multipoint_calibration'))}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow"
              >
                <Target className="w-3.5 h-3.5" /> 5-Point Calibrate
              </button>
              <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-900 font-extrabold">
                Combined: {liveDirection}
              </span>
            </div>
          </>
        )}

        {screenId === 'switch-scanning' && (
          <>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                Scanning Speed ({((profile?.scan_interval_ms || 2200) / 1000).toFixed(1)}s per item)
              </label>
              <input
                type="range"
                min="800"
                max="5000"
                step="200"
                value={profile?.scan_interval_ms || 2200}
                onChange={(e) => onUpdateSettings({ scan_interval_ms: Number(e.target.value) })}
                className="w-full accent-emerald-600"
              />
            </div>
            <div className="sm:col-span-2 text-xs text-slate-600 font-semibold flex items-center gap-2">
              <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Supports keyboard demo (<strong>Space / Enter</strong>), USB Gamepad switches, and
                WebSerial assistive switches. Extensible for future certified BCI hardware.
              </span>
            </div>
          </>
        )}

        {screenId === 'voice-control' && (
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 font-semibold">
            <div>
              Supported Commands: <code className="bg-slate-100 px-2 py-0.5 rounded">Next</code>,{' '}
              <code className="bg-slate-100 px-2 py-0.5 rounded">Previous</code>,{' '}
              <code className="bg-slate-100 px-2 py-0.5 rounded">Select</code>,{' '}
              <code className="bg-slate-100 px-2 py-0.5 rounded">Help</code>,{' '}
              <code className="bg-slate-100 px-2 py-0.5 rounded">Stop</code> (plus Telugu/Hindi equivalents)
            </div>
            <span className="px-2.5 py-1 rounded-full bg-violet-50 text-violet-800 border border-violet-200 font-extrabold">
              Voice Control is Optional
            </span>
          </div>
        )}

        {screenId === 'touch-mode' && (
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-700">Button Touch Size:</span>
            <div className="flex gap-2">
              {['standard', 'large', 'xlarge'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onUpdateSettings({ button_size: sz })}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold capitalize border ${
                    profile?.button_size === sz
                      ? 'bg-teal-600 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Picture Grid (All items tagged with data-scan-item="true" for Adaptive Engine) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            data-scan-item="true"
            onClick={() => onSelectCard(card)}
            className={`rounded-[2rem] border-4 p-5 flex flex-col items-center justify-center text-center gap-3 shadow-md hover:shadow-xl active:scale-95 transition min-h-[180px] ${
              card.bgClass || 'bg-teal-50 border-teal-300'
            } ${card.badgeClass || 'text-slate-900'}`}
          >
            <PictureIllustration
              name={card.illustration || card.icon_name}
              imageData={card.image_data}
              className="w-20 h-20 sm:w-24 sm:h-24"
            />
            <div className="text-base sm:text-lg font-extrabold leading-tight">
              {card[lang] || card.en}
            </div>
          </button>
        ))}

        <button
          type="button"
          data-scan-item="true"
          onClick={onOpenEmergency}
          className="rounded-[2rem] border-4 border-red-600 bg-red-600 hover:bg-red-700 text-white p-5 flex flex-col items-center justify-center text-center gap-3 shadow-lg min-h-[180px]"
        >
          <AlertTriangle className="w-16 h-16" />
          <div className="text-lg font-extrabold">EMERGENCY SOS</div>
        </button>
      </div>
    </div>
  );
}
