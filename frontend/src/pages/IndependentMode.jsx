import React, { useState } from 'react';
import {
  ShieldCheck,
  Stethoscope,
  Volume2,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  Send,
  RotateCcw,
  ScanLine,
  Move,
  Eye,
  Hand,
  Clock,
  Video,
  Mic,
  Layers,
} from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function IndependentMode({
  patient,
  cards,
  lang,
  isOnline,
  offlineQueueCount,
  assignedDoctor,
  latestDoctorMessage,
  accessMethod,
  inactivityMinutes,
  onChangeAccessMethod,
  onSendMessageToDoctor,
  onOpenEmergency,
  onStartVideoCall,
  onTriggerCheckInTest,
  onRecordActivity,
}) {
  const [selectedCard, setSelectedCard] = useState(null);
  const [sending, setSending] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] = useState(null);

  const handleCardSelect = (card) => {
    onRecordActivity?.(accessMethod);
    playChime('confirm');
    setSelectedCard(card);
    setDeliveryFeedback(null);
    const spoken = card.speech?.[lang] || card[lang] || card.en;
    speakText(spoken, lang);
  };

  const handleSend = async (target = 'doctor') => {
    if (!selectedCard || sending) return;
    onRecordActivity?.(accessMethod);
    setSending(true);
    try {
      const res = await onSendMessageToDoctor(selectedCard, target);
      playChime('success');
      setDeliveryFeedback({
        offlineQueued: Boolean(res?.offlineQueued),
        status: res?.message?.status || 'sent',
      });
      speakText(
        res?.offlineQueued
          ? lang === 'te'
            ? 'ఇంటర్నెట్ లేదు. మీ సందేశం సేవ్ చేయబడింది.'
            : lang === 'hi'
            ? 'इंटरनेट नहीं है। आपका संदेश सहेज लिया गया है।'
            : 'Offline. Your message is queued locally.'
          : lang === 'te'
          ? 'మీ సందేశం డాక్టర్‌కు పంపబడింది.'
          : lang === 'hi'
          ? 'आपका संदेश डॉक्टर को भेज दिया गया है।'
          : 'Your message has been sent to your doctor.',
        lang
      );
    } finally {
      setSending(false);
    }
  };

  const latestDoctorText = latestDoctorMessage
    ? lang === 'te'
      ? latestDoctorMessage.text_te || latestDoctorMessage.text_en
      : lang === 'hi'
      ? latestDoctorMessage.text_hi || latestDoctorMessage.text_en
      : latestDoctorMessage.text_en
    : '';

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-5">
      {/* Honest Offline Warning Banner */}
      {!isOnline && (
        <div className="p-4 rounded-3xl bg-amber-50 border-2 border-amber-400 text-amber-950 flex items-start gap-3 shadow-sm">
          <WifiOff className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <div className="font-extrabold">
              Offline Mode Active ({offlineQueueCount} queued message{offlineQueueCount === 1 ? '' : 's'})
            </div>
            <p>
              Basic picture communication and local voice still work offline and outgoing messages are queued
              automatically. However, <strong>remote doctor assistance and emergency notifications cannot be
              delivered</strong> until a working internet connection returns.
            </p>
          </div>
        </div>
      )}

      {/* Independent Access Mode Switcher + Privacy Status */}
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Independent Patient Assistance Mode
              </h1>
              <p className="text-xs text-slate-500">
                Designed for {patient?.full_name} alone at home • Auto check-in every {inactivityMinutes} min
              </p>
            </div>
          </div>

          <button
            type="button"
            data-scan-item="true"
            onClick={onTriggerCheckInTest}
            className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Clock className="w-4 h-4" /> Test Check-In
          </button>
        </div>

        {/* Access Method Picker */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {[
            { id: 'touch', label: 'Touch / Tap', icon: Hand },
            { id: 'switch', label: 'Switch Scan', icon: ScanLine },
            { id: 'head', label: 'Head Tracking', icon: Move },
            { id: 'eye', label: 'Eye Tracking', icon: Eye },
            { id: 'combined', label: 'Eye + Head', icon: Layers },
            { id: 'voice', label: 'Voice Control', icon: Mic },
          ].map((m) => {
            const Icon = m.icon;
            const active = accessMethod === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-scan-item="true"
                onClick={() => onChangeAccessMethod(m.id)}
                className={`p-3 rounded-2xl border-2 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
                  active
                    ? 'bg-teal-600 text-white border-teal-700 shadow'
                    : 'bg-slate-50 hover:bg-teal-50 text-slate-700 border-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Message Confirmation & One-Touch / Hands-Free Send */}
      {selectedCard && (
        <div className="bg-white rounded-[2rem] border-4 border-teal-500 shadow-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <PictureIllustration
              name={selectedCard.illustration || selectedCard.icon_name}
              imageData={selectedCard.image_data}
              className="w-24 h-24 shrink-0"
            />
            <div className="flex-1 text-center sm:text-left">
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {selectedCard[lang] || selectedCard.en}
              </div>
              {lang !== 'en' && <div className="text-sm font-bold text-slate-500">{selectedCard.en}</div>}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                data-scan-item="true"
                onClick={() =>
                  speakText(selectedCard.speech?.[lang] || selectedCard[lang] || selectedCard.en, lang)
                }
                className="px-4 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold flex items-center gap-2"
              >
                <RotateCcw className="w-5 h-5" /> Repeat
              </button>

              <button
                type="button"
                data-scan-item="true"
                disabled={sending}
                onClick={() => handleSend('doctor')}
                className="px-5 py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center gap-2 shadow-lg"
              >
                <Send className="w-5 h-5" />
                <span>{sending ? 'Sending...' : 'Send to Doctor'}</span>
              </button>

              <button
                type="button"
                data-scan-item="true"
                onClick={() => {
                  stopSpeech();
                  setSelectedCard(null);
                  setDeliveryFeedback(null);
                }}
                className="px-4 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                Clear
              </button>
            </div>
          </div>

          {deliveryFeedback && (
            <div
              className={`p-3.5 rounded-2xl border flex items-center gap-2.5 font-extrabold text-sm ${
                deliveryFeedback.offlineQueued
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {deliveryFeedback.offlineQueued
                  ? 'Queued locally in Offline Mode — will deliver automatically when online.'
                  : deliveryFeedback.status === 'delivered'
                  ? 'Delivered in real time to your doctor dashboard!'
                  : 'Sent to server for your doctor.'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Remote Doctor Status & Latest Spoken Reply Card */}
      <div className="bg-white rounded-3xl border border-sky-200 shadow-sm p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Stethoscope className="w-5 h-5 text-teal-600" />
            <span className="font-extrabold text-slate-900">
              {assignedDoctor?.full_name || 'Dr. Anand Rao'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                assignedDoctor?.is_available
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {assignedDoctor?.is_available ? 'Available' : 'Busy'}
            </span>
          </div>
          {latestDoctorText ? (
            <div className="text-base font-bold text-sky-950 bg-sky-50 px-4 py-2.5 rounded-2xl border border-sky-100">
              Latest Reply: “{latestDoctorText}”
            </div>
          ) : (
            <div className="text-sm text-slate-500">No recent doctor replies yet.</div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {latestDoctorText && (
            <button
              type="button"
              data-scan-item="true"
              onClick={() => speakText(latestDoctorText, lang)}
              className="px-4 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-sm flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4" /> Read Reply Aloud
            </button>
          )}
          <button
            type="button"
            data-scan-item="true"
            disabled={!isOnline}
            onClick={onStartVideoCall}
            className="px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Video className="w-4 h-4" /> Video Call
          </button>
        </div>
      </div>

      {/* Main Independent Picture Grid (Every Card is Switch/Dwell Accessible!) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const isSelected = selectedCard?.id === card.id;
          return (
            <button
              key={card.id}
              type="button"
              data-scan-item="true"
              onClick={() => handleCardSelect(card)}
              className={`rounded-[2rem] border-4 p-5 flex flex-col items-center justify-center text-center gap-3 shadow-md transition min-h-[180px] ${
                isSelected ? 'ring-4 ring-teal-400 border-teal-600 bg-teal-50' : `${card.bgClass} ${card.badgeClass}`
              }`}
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
          );
        })}

        {/* Accessible Emergency Card (Opens Confirmation Screen — Prevents Accidental Trigger) */}
        <button
          type="button"
          data-scan-item="true"
          onClick={() => {
            onRecordActivity?.(accessMethod);
            onOpenEmergency();
          }}
          className="rounded-[2rem] border-4 border-red-600 bg-red-600 hover:bg-red-700 text-white p-5 flex flex-col items-center justify-center text-center gap-3 shadow-lg min-h-[180px]"
        >
          <AlertTriangle className="w-16 h-16" />
          <div className="text-lg sm:text-xl font-extrabold">
            {lang === 'te' ? 'అత్యవసర సహాయం (SOS)' : lang === 'hi' ? 'आपातकालीन मदद (SOS)' : 'EMERGENCY SOS'}
          </div>
          <div className="text-xs text-red-100 font-semibold">Requires confirmation</div>
        </button>
      </div>
    </div>
  );
}
