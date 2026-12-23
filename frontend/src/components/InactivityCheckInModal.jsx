import React, { useEffect, useState } from 'react';
import { HeartHandshake, CheckCircle2, HelpCircle, Volume2, ShieldCheck } from 'lucide-react';
import { CHECKIN_TEXT } from '../data/communications';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function InactivityCheckInModal({
  isOpen,
  lang,
  escalationPlan = 'notify_caregiver',
  escalationWaitSeconds = 60,
  onRespondOk,
  onRespondNeedsHelp,
  onEscalateTimeout,
}) {
  const [secondsLeft, setSecondsLeft] = useState(escalationWaitSeconds);
  const [escalatedNotice, setEscalatedNotice] = useState(false);

  const copy = CHECKIN_TEXT[lang] || CHECKIN_TEXT.en;

  useEffect(() => {
    if (!isOpen) return;
    setSecondsLeft(escalationWaitSeconds);
    setEscalatedNotice(false);
    playChime('confirm');
    speakText(copy.audio, lang);
    return () => stopSpeech();
  }, [isOpen, escalationWaitSeconds, copy.audio, lang]);

  useEffect(() => {
    if (!isOpen || escalatedNotice) return;
    if (secondsLeft <= 0) {
      setEscalatedNotice(true);
      onEscalateTimeout?.();
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [isOpen, secondsLeft, escalatedNotice, onEscalateTimeout]);

  if (!isOpen) return null;

  const planDescription =
    escalationPlan === 'prompt_only'
      ? 'Plan: Audio/Visual prompt only (will not alert contacts automatically).'
      : escalationPlan === 'notify_doctor_and_caregiver'
      ? 'Plan: Will send a gentle check-in notice to Caregiver & Doctor if unanswered.'
      : 'Plan: Will send a gentle check-in notice to Caregiver if unanswered.';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-[2rem] border-4 border-teal-500 shadow-2xl max-w-2xl w-full p-6 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center">
            <HeartHandshake className="w-9 h-9" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{copy.title}</h2>
          <p className="text-lg sm:text-xl font-bold text-slate-700 leading-relaxed">{copy.audio}</p>
          <button
            type="button"
            data-scan-item="true"
            onClick={() => speakText(copy.audio, lang)}
            className="px-4 py-2 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold text-sm flex items-center gap-2 border border-sky-200"
          >
            <Volume2 className="w-4 h-4" /> Repeat Voice
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            data-scan-item="true"
            onClick={() => {
              playChime('success');
              stopSpeech();
              onRespondOk();
            }}
            className="py-6 px-6 rounded-3xl bg-emerald-600 hover:bg-emerald-700 text-white text-2xl font-extrabold shadow-lg flex items-center justify-center gap-3 transition active:scale-95"
          >
            <CheckCircle2 className="w-8 h-8" />
            <span>{copy.okBtn}</span>
          </button>

          <button
            type="button"
            data-scan-item="true"
            onClick={() => {
              playChime('confirm');
              stopSpeech();
              onRespondNeedsHelp();
            }}
            className="py-6 px-6 rounded-3xl bg-amber-500 hover:bg-amber-600 text-white text-2xl font-extrabold shadow-lg flex items-center justify-center gap-3 transition active:scale-95"
          >
            <HelpCircle className="w-8 h-8" />
            <span>{copy.helpBtn}</span>
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
          <div className="font-extrabold text-slate-800 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>{copy.note}</span>
          </div>
          <div>
            {escalatedNotice
              ? 'Configured check-in follow-up has been executed (not marked as an emergency).'
              : `${planDescription} (${secondsLeft}s remaining)`}
          </div>
        </div>
      </div>
    </div>
  );
}
