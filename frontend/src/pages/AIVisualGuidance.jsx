import React, { useEffect, useState } from 'react';
import { Volume2, RotateCcw, ArrowRight, ArrowLeft, CheckCircle2, Hand } from 'lucide-react';
import { GUIDANCE_STEPS, CORE_CARDS } from '../data/communications';
import { PictureIllustration } from '../components/PictureIllustration';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function AIVisualGuidance({ lang, onCompletePractice }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [practiced, setPracticed] = useState(false);

  const currentStep = GUIDANCE_STEPS[stepIndex];
  const targetCard = CORE_CARDS.find((c) => c.id === currentStep.targetCardId) || CORE_CARDS[0];

  const speakCurrentStep = () => {
    const text = `${currentStep.title[lang] || currentStep.title.en}. ${
      currentStep.instruction[lang] || currentStep.instruction.en
    }`;
    speakText(text, lang);
  };

  useEffect(() => {
    setPracticed(false);
    speakCurrentStep();
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex, lang]);

  const handlePracticeTouch = () => {
    playChime('success');
    setPracticed(true);
    const spoken = targetCard.speech?.[lang] || targetCard[lang] || targetCard.en;
    speakText(spoken, lang);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-28 space-y-6">
      <div className="bg-white rounded-[2rem] shadow-xl border border-teal-100 p-6 sm:p-8 space-y-6">
        {/* Progress Dots */}
        <div className="flex items-center justify-between">
          <span className="px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs sm:text-sm font-extrabold">
            AI Visual Guidance • {stepIndex + 1} / {GUIDANCE_STEPS.length}
          </span>
          <div className="flex gap-1.5">
            {GUIDANCE_STEPS.map((s, idx) => (
              <div
                key={s.step}
                className={`h-2.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-8 bg-teal-600' : idx < stepIndex ? 'w-3 bg-emerald-400' : 'w-3 bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Single Clear Step */}
        <div className="text-center space-y-3">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {currentStep.title[lang] || currentStep.title.en}
          </h2>
          <p className="text-lg sm:text-xl text-slate-700 leading-relaxed max-w-xl mx-auto">
            {currentStep.instruction[lang] || currentStep.instruction.en}
          </p>
        </div>

        {/* Highlighted Interactive Target Button */}
        <div className="flex flex-col items-center justify-center py-4 space-y-3">
          <div className="flex items-center gap-2 text-teal-700 font-extrabold text-sm animate-bounce-soft">
            <Hand className="w-5 h-5" />
            <span>
              {lang === 'te'
                ? 'కింద ఉన్న బొమ్మను తాకి ప్రయత్నించండి'
                : lang === 'hi'
                ? 'नीचे दिए चित्र को छूकर अभ्यास करें'
                : 'Try touching this highlighted button'}
            </span>
          </div>

          <button
            type="button"
            onClick={handlePracticeTouch}
            className={`guidance-highlight rounded-[2rem] border-4 p-6 sm:p-8 flex flex-col items-center gap-3 min-w-[220px] sm:min-w-[260px] transition ${targetCard.bgClass}`}
          >
            <PictureIllustration name={targetCard.illustration} className="w-28 h-28 sm:w-32 sm:h-32" />
            <div className="text-xl font-extrabold text-slate-900">
              {targetCard[lang] || targetCard.en}
            </div>
          </button>

          {practiced && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>
                {lang === 'te'
                  ? 'బాగా చేశారు! యాప్ మాట్లాడింది.'
                  : lang === 'hi'
                  ? 'बहुत बढ़िया! ऐप ने बोलकर बताया।'
                  : 'Great job! Voice played clearly.'}
              </span>
            </div>
          )}
        </div>

        {/* Audio & Step Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={speakCurrentStep}
            className="px-5 py-3 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold flex items-center gap-2"
          >
            <RotateCcw className="w-5 h-5" />
            <span>Repeat Instruction</span>
          </button>
          <button
            type="button"
            onClick={speakCurrentStep}
            className="px-5 py-3 rounded-2xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 font-bold flex items-center gap-2"
          >
            <Volume2 className="w-5 h-5" />
            <span>Play Voice</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="px-5 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold flex items-center gap-2 disabled:opacity-40"
          >
            <ArrowLeft className="w-5 h-5" /> Previous
          </button>

          {stepIndex < GUIDANCE_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => i + 1)}
              className="px-6 py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center gap-2 shadow-md"
            >
              Next Step <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onCompletePractice}
              className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-2 shadow-md"
            >
              Start Communicating <CheckCircle2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
