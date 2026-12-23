import React from 'react';
import {
  Settings,
  Globe,
  Volume2,
  Eye,
  Wifi,
  WifiOff,
  UserCog,
  Stethoscope,
  LogOut,
  Trash2,
  Database,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { LANGUAGES } from '../data/communications';

export function SettingsPage({
  user,
  profile,
  lang,
  isOnline,
  simulateOffline,
  offlineQueueCount,
  speechRate,
  accessMethod = 'touch',
  onChangeAccessMethod,
  onTriggerCheckInTest,
  onChangeSpeechRate,
  onToggleSimulateOffline,
  onClearOfflineQueue,
  onUpdateProfile,
  onOpenLanguage,
  onOpenCaregiver,
  onOpenDoctorLogin,
  onLogout,
}) {
  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 pb-28 space-y-5">
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-6 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">Settings & Personalization</h2>
              <p className="text-sm text-slate-500">
                Signed in as <strong>{user?.full_name}</strong> ({user?.username})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-sm flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>

        {/* Display & Accessibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-extrabold text-slate-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600" /> Voice Language
            </div>
            <div className="flex gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => onUpdateProfile(user.id, { preferred_language: l.code })}
                  className={`flex-1 py-2.5 rounded-xl font-extrabold text-sm border transition ${
                    lang === l.code
                      ? 'bg-teal-600 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {l.nativeName}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenLanguage}
              className="text-xs font-bold text-teal-700 hover:underline"
            >
              Open Full Language Welcome Screen
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-extrabold text-slate-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-teal-600" /> Touch Size & Contrast
            </div>
            <div className="flex gap-2">
              {['standard', 'large', 'xlarge'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onUpdateProfile(user.id, { button_size: sz })}
                  className={`flex-1 py-2 rounded-xl text-xs font-extrabold capitalize border ${
                    profile?.button_size === sz
                      ? 'bg-teal-600 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(profile?.high_contrast)}
                onChange={(e) => onUpdateProfile(user.id, { high_contrast: e.target.checked })}
                className="w-4 h-4 accent-teal-600"
              />
              High Contrast Mode
            </label>
          </div>
        </div>

        {/* Speech & Offline Testing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="font-extrabold text-slate-900 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-teal-600" /> Voice Speed ({speechRate.toFixed(2)}x)
            </div>
            <input
              type="range"
              min="0.7"
              max="1.2"
              step="0.05"
              value={speechRate}
              onChange={(e) => onChangeSpeechRate(Number(e.target.value))}
              className="w-full accent-teal-600"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-semibold">
              <span>Slower (Clearer)</span>
              <span>Normal</span>
              <span>Faster</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="font-extrabold text-slate-900 flex items-center gap-2">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-600" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-600" />
              )}
              Offline Mode & Queue ({offlineQueueCount} queued)
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateOffline}
                onChange={(e) => onToggleSimulateOffline(e.target.checked)}
                className="w-4 h-4 accent-amber-600"
              />
              Simulate Offline Mode (for Demo Testing)
            </label>
            {offlineQueueCount > 0 && (
              <button
                type="button"
                onClick={onClearOfflineQueue}
                className="text-xs font-bold text-rose-700 flex items-center gap-1 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Offline Queue
              </button>
            )}
          </div>
        </div>

        {/* Hands-Free & Independent Check-In Settings */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-extrabold text-indigo-950 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600" /> Hands-Free Access & Privacy
            </div>
            <button
              type="button"
              onClick={onTriggerCheckInTest}
              className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-900 text-xs font-extrabold flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" /> Test Inactivity Check-In
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            {[
              { id: 'touch', label: 'Touch / Tap' },
              { id: 'switch', label: 'Switch Scan' },
              { id: 'head', label: 'Head Tracking' },
              { id: 'eye', label: 'Eye Tracking' },
              { id: 'combined', label: 'Eye + Head' },
              { id: 'voice', label: 'Voice Control' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChangeAccessMethod?.(m.id);
                  if (user?.id) onUpdateProfile(user.id, { access_method: m.id });
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition ${
                  accessMethod === m.id
                    ? 'bg-indigo-600 text-white border-indigo-700'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-indigo-900">
            <strong>Privacy Guarantee:</strong> Head and eye tracking access the camera only with explicit
            browser permission, process frames strictly in-memory, never record or save video, and can be
            paused or stopped at any time.
          </p>
        </div>

        {/* Role Switchers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onOpenCaregiver}
            className="p-4 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-extrabold flex items-center justify-center gap-2"
          >
            <UserCog className="w-5 h-5" /> Open Caregiver Setup Mode
          </button>
          <button
            type="button"
            onClick={onOpenDoctorLogin}
            className="p-4 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-extrabold flex items-center justify-center gap-2"
          >
            <Stethoscope className="w-5 h-5" /> Switch to Doctor Portal
          </button>
        </div>

        {/* Architecture / Integration Mode */}
        <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-start gap-2.5">
          <Database className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <strong>Storage & Real-time Status:</strong> Active local Python FastAPI + SQLite + WebSocket
            real-time backend with browser localStorage offline queue. Ready for Firebase Firestore/FCM
            credentials when deploying externally.
          </div>
        </div>
      </div>
    </div>
  );
}
