import React from 'react';
import { Volume2, Sparkles, Stethoscope, AlertTriangle } from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';
import { LANGUAGES } from '../data/communications';

export function PatientHomeScreen({
  cards,
  lang,
  buttonSize = 'large',
  highContrast = false,
  assignedDoctor,
  onSelectCard,
  onPlayWelcome,
  onOpenZeroLiteracy,
  onOpenDoctorConnect,
  onOpenEmergency,
  onOpenAccessScreen,
}) {
  const langMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  const gridCols =
    buttonSize === 'xlarge'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-5'
      : buttonSize === 'standard'
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4';

  const iconBoxSize =
    buttonSize === 'xlarge'
      ? 'w-28 h-28 sm:w-32 sm:h-32'
      : buttonSize === 'standard'
      ? 'w-16 h-16 sm:w-20 sm:h-20'
      : 'w-20 h-20 sm:w-24 sm:h-24';

  const textSize =
    buttonSize === 'xlarge'
      ? 'text-xl sm:text-2xl'
      : buttonSize === 'standard'
      ? 'text-sm sm:text-base'
      : 'text-base sm:text-lg';

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-5">
      {/* Simple Audio & Mode Bar */}
      <div
        className={`rounded-3xl p-4 sm:p-5 border shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 ${
          highContrast
            ? 'bg-slate-900 border-yellow-400 text-white'
            : 'bg-white border-teal-100 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-3 text-center sm:text-left">
          <button
            type="button"
            onClick={onPlayWelcome}
            className="w-14 h-14 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center shadow shrink-0 active:scale-95 transition"
            aria-label="Play audio instructions"
          >
            <Volume2 className="w-7 h-7" />
          </button>
          <div>
            <div className="text-lg sm:text-xl font-extrabold leading-snug">
              {langMeta.helpHint}
            </div>
            <div className={`text-xs sm:text-sm ${highContrast ? 'text-yellow-300' : 'text-slate-500'}`}>
              {assignedDoctor
                ? `Doctor: ${assignedDoctor.full_name} (${assignedDoctor.is_available ? 'Available' : 'Busy'})`
                : 'Touch any picture to speak & send'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-scan-item="true"
            onClick={onOpenZeroLiteracy}
            className="px-4 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-sm flex items-center gap-2 shadow"
          >
            <Sparkles className="w-4 h-4" />
            <span>Zero Literacy Mode</span>
          </button>
          <button
            type="button"
            data-scan-item="true"
            onClick={onOpenDoctorConnect}
            className="px-4 py-2.5 rounded-2xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 font-extrabold text-sm flex items-center gap-2"
          >
            <Stethoscope className="w-4 h-4 text-teal-700" />
            <span>Doctor Chat</span>
          </button>
        </div>
      </div>

      {/* Quick Adaptive Access Mode Shortcuts */}
      {onOpenAccessScreen && (
        <div className="flex flex-wrap items-center gap-2 bg-white/90 rounded-2xl p-2.5 border border-teal-100 shadow-sm">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 px-2">
            Input Mode:
          </span>
          {[
            { screen: 'touch-mode', method: 'touch', label: 'Touch' },
            { screen: 'eye-tracking', method: 'eye', label: 'Eye Tracking' },
            { screen: 'head-tracking', method: 'head', label: 'Head Tracking' },
            { screen: 'combined-tracking', method: 'combined', label: 'Eye + Head' },
            { screen: 'switch-scanning', method: 'switch', label: 'Switch Scan' },
            { screen: 'voice-control', method: 'voice', label: 'Voice Control' },
          ].map((m) => (
            <button
              key={m.screen}
              type="button"
              onClick={() => onOpenAccessScreen(m.screen, m.method)}
              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-extrabold transition"
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Large Picture Buttons Grid */}
      <div className={`grid ${gridCols}`}>
        {cards.map((card) => {
          const primaryLabel = card[lang] || card.en;
          return (
            <button
              key={card.id}
              type="button"
              data-scan-item="true"
              onClick={() => onSelectCard(card)}
              className={`hc-card group rounded-[2rem] border-4 p-4 sm:p-6 flex flex-col items-center justify-center text-center gap-3 shadow-md hover:shadow-xl active:scale-95 transition min-h-[168px] sm:min-h-[196px] ${
                highContrast
                  ? 'bg-slate-900 border-yellow-400 text-white hover:bg-slate-800'
                  : `${card.bgClass} ${card.badgeClass}`
              }`}
            >
              <PictureIllustration
                name={card.illustration || card.icon_name}
                imageData={card.image_data}
                className={`${iconBoxSize} group-hover:scale-105 transition-transform`}
              />
              <div className="space-y-1">
                <div className={`${textSize} font-extrabold leading-tight`}>
                  {primaryLabel}
                </div>
                {lang !== 'en' && (
                  <div className={`text-xs font-bold opacity-75 ${highContrast ? 'text-yellow-200' : ''}`}>
                    {card.en}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Big Bottom Emergency Banner */}
      <button
        type="button"
        data-scan-item="true"
        onClick={onOpenEmergency}
        className="w-full p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white shadow-lg flex items-center justify-center gap-3 font-extrabold text-lg sm:text-xl active:scale-[0.99] transition"
      >
        <AlertTriangle className="w-7 h-7" />
        <span>
          {lang === 'te'
            ? 'అత్యవసర సహాయం (EMERGENCY SOS)'
            : lang === 'hi'
            ? 'आपातकालीन मदद (EMERGENCY SOS)'
            : 'EMERGENCY SOS – URGENT HELP'}
        </span>
      </button>
    </div>
  );
}
