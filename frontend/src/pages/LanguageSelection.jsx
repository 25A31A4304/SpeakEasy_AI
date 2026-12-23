import React, { useEffect } from 'react';
import { Volume2, VolumeX, RotateCcw, CheckCircle2, ArrowRight } from 'lucide-react';
import { LANGUAGES } from '../data/communications';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function LanguageSelection({ lang, onSelectLanguage, onContinue }) {
  const activeMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  useEffect(() => {
    speakText(activeMeta.welcomeAudio, activeMeta.code);
    return () => stopSpeech();
  }, [activeMeta.code, activeMeta.welcomeAudio]);

  const handleChoose = (code) => {
    playChime('confirm');
    onSelectLanguage(code);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10 space-y-6">
      <div className="bg-white rounded-[2rem] shadow-lg border border-teal-100 p-6 sm:p-8 text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-50 text-teal-800 font-bold text-sm border border-teal-200">
          <Volume2 className="w-4 h-4" /> Step 1 • Choose Patient Language
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
          Select Voice Language
        </h2>
        <p className="text-slate-600 text-base sm:text-lg">
          Touch a language below. SpeakEasy AI will play welcome instructions in that language.
        </p>

        {/* Language Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {LANGUAGES.map((item) => {
            const selected = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleChoose(item.code)}
                className={`relative p-6 rounded-3xl border-4 transition flex flex-col items-center justify-center gap-3 min-h-[170px] ${
                  selected
                    ? 'bg-teal-50 border-teal-600 shadow-lg scale-[1.02]'
                    : 'bg-slate-50 hover:bg-sky-50 border-slate-200'
                }`}
              >
                {selected && (
                  <CheckCircle2 className="w-7 h-7 text-teal-600 absolute top-3 right-3" />
                )}
                <div
                  className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-extrabold shadow-sm ${
                    selected ? 'bg-teal-600 text-white' : 'bg-white text-slate-800 border border-slate-200'
                  }`}
                >
                  {item.flagLabel}
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">{item.nativeName}</div>
                  <div className="text-sm font-semibold text-slate-500">{item.name}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Welcome Audio Box */}
        <div className="mt-6 p-5 rounded-3xl bg-sky-50 border border-sky-200 text-left space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-sky-800">
            Spoken Welcome Guidance ({activeMeta.name})
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 leading-relaxed">
            {activeMeta.welcomeAudio}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => speakText(activeMeta.welcomeAudio, activeMeta.code)}
              className="px-4 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-bold flex items-center gap-2 text-sm"
            >
              <Volume2 className="w-4 h-4" /> Play Instructions
            </button>
            <button
              type="button"
              onClick={() => speakText(activeMeta.welcomeAudio, activeMeta.code)}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold flex items-center gap-2 text-sm"
            >
              <RotateCcw className="w-4 h-4" /> Repeat Audio
            </button>
            <button
              type="button"
              onClick={stopSpeech}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold flex items-center gap-2 text-sm"
            >
              <VolumeX className="w-4 h-4" /> Stop Audio
            </button>
          </div>
        </div>

        {/* Continue Button */}
        <div className="pt-4">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onContinue();
            }}
            className="w-full sm:w-auto px-8 py-4 rounded-3xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xl font-extrabold shadow-lg inline-flex items-center justify-center gap-3 transition"
          >
            <span>Open Communication Pictures</span>
            <ArrowRight className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
