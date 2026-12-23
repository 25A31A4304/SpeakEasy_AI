import React, { useEffect, useState } from 'react';
import { Volume2, CheckCircle2, Send, RotateCcw, ArrowLeft, Stethoscope } from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';
import { LANGUAGES } from '../data/communications';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function ZeroLiteracyMode({ cards, lang, onSendCardToDoctor, onExit }) {
  const [selected, setSelected] = useState(null);
  const [sentDone, setSentDone] = useState(false);
  const [sending, setSending] = useState(false);
  const langMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  useEffect(() => {
    // Automatically play simple spoken explanation when Zero Literacy Mode opens
    speakText(langMeta.zeroLiteracyIntro, lang);
    return () => stopSpeech();
  }, [lang, langMeta.zeroLiteracyIntro]);

  const handleTouchPicture = (card) => {
    playChime('confirm');
    setSelected(card);
    setSentDone(false);
    const spoken = card.speech?.[lang] || card[lang] || card.en;
    speakText(spoken, lang);
  };

  const handleOneTouchSend = async () => {
    if (!selected || sending) return;
    setSending(true);
    playChime('success');
    await onSendCardToDoctor(selected);
    setSending(false);
    setSentDone(true);
    const confirmVoice =
      lang === 'te'
        ? 'మీ సందేశం డాక్టర్‌కు పంపబడింది.'
        : lang === 'hi'
        ? 'आपका संदेश डॉक्टर को भेज दिया गया है।'
        : 'Your message has been sent to the doctor.';
    speakText(confirmVoice, lang);
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-5">
      {/* Audio-First Header */}
      <div className="bg-gradient-to-r from-sky-600 to-teal-600 text-white rounded-[2rem] p-5 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => speakText(langMeta.zeroLiteracyIntro, lang)}
          className="flex items-center gap-3 bg-white/20 hover:bg-white/30 px-5 py-3 rounded-2xl font-extrabold text-base sm:text-lg transition"
        >
          <Volume2 className="w-7 h-7 animate-pulse" />
          <span>{langMeta.nativeName} • Listen</span>
        </button>

        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-2 bg-white text-teal-900 px-4 py-3 rounded-2xl font-extrabold text-sm shadow"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Standard View</span>
        </button>
      </div>

      {/* Selected Big Picture Feedback Panel */}
      {selected && (
        <div className="bg-white rounded-[2rem] border-4 border-teal-500 shadow-2xl p-6 text-center space-y-5">
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <PictureIllustration
                name={selected.illustration || selected.icon_name}
                imageData={selected.image_data}
                className="w-32 h-32 sm:w-40 sm:h-40"
              />
              <CheckCircle2 className="w-11 h-11 text-emerald-600 bg-white rounded-full absolute -bottom-1 -right-1 shadow" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {selected[lang] || selected.en}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
            <button
              type="button"
              data-scan-item="true"
              onClick={() => {
                playChime('confirm');
                speakText(selected.speech?.[lang] || selected[lang] || selected.en, lang);
              }}
              className="py-5 px-6 rounded-3xl bg-sky-600 hover:bg-sky-700 text-white text-xl font-extrabold flex items-center justify-center gap-3 shadow-lg"
            >
              <RotateCcw className="w-7 h-7" />
              <span>{lang === 'te' ? 'మళ్లీ వినండి' : lang === 'hi' ? 'फिर से सुनें' : 'Repeat Voice'}</span>
            </button>

            <button
              type="button"
              data-scan-item="true"
              disabled={sending}
              onClick={handleOneTouchSend}
              className={`py-5 px-6 rounded-3xl text-white text-xl font-extrabold flex items-center justify-center gap-3 shadow-lg transition ${
                sentDone ? 'bg-emerald-600' : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              {sentDone ? <CheckCircle2 className="w-7 h-7" /> : <Send className="w-7 h-7" />}
              <span>
                {sending
                  ? '...'
                  : sentDone
                  ? lang === 'te'
                    ? 'పంపబడింది ✓'
                    : lang === 'hi'
                    ? 'भेज दिया गया ✓'
                    : 'Sent ✓'
                  : lang === 'te'
                  ? 'డాక్టర్‌కు పంపండి'
                  : lang === 'hi'
                  ? 'डॉक्टर को भेजें'
                  : 'Send to Doctor'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Pure Large Picture Grid - Zero Reading Needed (12 Core Options) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
        {cards.slice(0, 12).map((card) => {
          const isPicked = selected?.id === card.id;
          return (
            <button
              key={card.id}
              type="button"
              data-scan-item="true"
              onClick={() => handleTouchPicture(card)}
              className={`rounded-[2rem] border-4 p-5 sm:p-7 flex flex-col items-center justify-center gap-3 shadow-md transition active:scale-95 min-h-[190px] ${
                isPicked
                  ? 'border-teal-600 bg-teal-50 ring-4 ring-teal-200'
                  : `${card.bgClass}`
              }`}
            >
              <PictureIllustration
                name={card.illustration || card.icon_name}
                imageData={card.image_data}
                className="w-28 h-28 sm:w-32 sm:h-32"
              />
              <div className="flex items-center gap-1.5 text-slate-800 font-extrabold text-base sm:text-lg">
                <Volume2 className="w-5 h-5 text-teal-700 shrink-0" />
                <span>{card[lang] || card.en}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Doctor Audio Check */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() =>
            speakText(
              lang === 'te'
                ? 'డాక్టర్‌తో మాట్లాడటానికి పైనున్న పంపండి బటన్ నొక్కండి.'
                : lang === 'hi'
                ? 'डॉक्टर को भेजने के लिए ऊपर दिए बटन को दबाएं।'
                : 'Touch any picture and press Send to Doctor.',
              lang
            )
          }
          className="px-6 py-3 rounded-2xl bg-white border-2 border-teal-200 text-teal-800 font-bold flex items-center gap-2 shadow-sm"
        >
          <Stethoscope className="w-5 h-5" />
          <span>Audio Help</span>
        </button>
      </div>
    </div>
  );
}
