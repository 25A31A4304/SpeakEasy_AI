import React from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  AlertTriangle,
  Wifi,
  WifiOff,
  LogOut,
  Globe,
  RefreshCw,
  Stethoscope,
  UserCog,
} from 'lucide-react';
import { LANGUAGES, UI_LABELS } from '../data/communications';

export function TopBar({
  user,
  lang,
  isOnline,
  offlineQueueCount,
  isSpeaking,
  onPlayInstructions,
  onRepeatAudio,
  onStopAudio,
  onOpenLanguage,
  onOpenEmergency,
  onOpenCaregiver,
  onSyncOffline,
  onNavigate,
  onLogout,
  currentPage,
}) {
  const t = (key) => UI_LABELS[key]?.[lang] || UI_LABELS[key]?.en || key;
  const activeLangMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-teal-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() =>
              onNavigate(
                user?.role === 'doctor'
                  ? 'doctor-dashboard'
                  : user?.role === 'caregiver'
                  ? 'caregiver-dashboard'
                  : 'patient-home'
              )
            }
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 flex items-center justify-center text-white font-extrabold text-lg shadow">
              SE
            </div>
            <div>
              <div className="font-extrabold text-slate-900 leading-tight text-base sm:text-lg">
                SpeakEasy <span className="text-teal-600">AI</span>
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <span className="truncate max-w-[140px] sm:max-w-xs font-medium">
                  {user ? user.full_name : 'Assistive Voice'}
                </span>
                {user?.role && (
                  <span className="px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 font-semibold uppercase text-[10px]">
                    {user.role}
                  </span>
                )}
                {user?.is_demo && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold uppercase text-[10px]">
                    Demo Account
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>

        {/* Status & Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Online / Offline Badge */}
          <button
            type="button"
            onClick={offlineQueueCount > 0 ? onSyncOffline : undefined}
            title={isOnline ? 'Connected' : 'Offline Mode - messages queued locally'}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
            {offlineQueueCount > 0 && (
              <span className="ml-1 inline-flex items-center gap-1 bg-amber-500 text-white px-1.5 py-0.5 rounded-full text-[10px]">
                <RefreshCw className="w-3 h-3" /> {offlineQueueCount}
              </span>
            )}
          </button>

          {/* Audio Controls for Patient / Guidance */}
          {(!user || user.role === 'patient') && (
            <>
              <button
                type="button"
                onClick={onPlayInstructions}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs sm:text-sm border border-teal-200 transition"
              >
                <Volume2 className={`w-4 h-4 ${isSpeaking ? 'animate-pulse text-teal-600' : ''}`} />
                <span className="hidden md:inline">{t('playInstructions')}</span>
              </button>

              <button
                type="button"
                onClick={onRepeatAudio}
                title={t('repeatAudio')}
                className="p-2 sm:px-2.5 sm:py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 font-bold text-xs flex items-center gap-1"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden lg:inline">{t('repeatAudio')}</span>
              </button>

              <button
                type="button"
                onClick={onStopAudio}
                title={t('stopAudio')}
                className="p-2 sm:px-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs flex items-center gap-1"
              >
                <VolumeX className="w-4 h-4" />
                <span className="hidden lg:inline">{t('stopAudio')}</span>
              </button>

              <button
                type="button"
                onClick={onOpenLanguage}
                className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm"
              >
                <Globe className="w-4 h-4 text-teal-600" />
                <span>{activeLangMeta.nativeName}</span>
              </button>

              {/* Emergency SOS Button */}
              <button
                type="button"
                onClick={onOpenEmergency}
                className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm shadow-md transition ${
                  currentPage === 'emergency'
                    ? 'bg-red-700 text-white ring-4 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>{t('emergency')}</span>
              </button>
            </>
          )}

          {/* Quick Role Shortcuts on non-patient dashboards or settings */}
          {user?.role === 'caregiver' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('caregiver-dashboard')}
                className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs sm:text-sm font-bold hover:bg-emerald-100"
              >
                Caregiver Setup
              </button>
              <button
                type="button"
                onClick={() => onNavigate('patient-home')}
                className="px-3 py-2 rounded-xl bg-teal-600 text-white text-xs sm:text-sm font-bold hover:bg-teal-700"
              >
                Patient View
              </button>
            </>
          )}
          {user?.role === 'patient' && (
            <div className="hidden xl:flex items-center gap-1">
              <button
                type="button"
                onClick={() => (onOpenCaregiver ? onOpenCaregiver() : onNavigate('caregiver-dashboard'))}
                className="px-2.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1 hover:bg-emerald-100"
              >
                <UserCog className="w-3.5 h-3.5" /> Caregiver
              </button>
              <button
                type="button"
                onClick={() => onNavigate('doctor-login')}
                className="px-2.5 py-2 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1 hover:bg-sky-100"
              >
                <Stethoscope className="w-3.5 h-3.5" /> Doctor Portal
              </button>
            </div>
          )}

          {user && (
            <button
              type="button"
              onClick={onLogout}
              title="Logout"
              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 border border-slate-200 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
