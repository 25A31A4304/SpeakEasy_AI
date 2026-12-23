import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  VolumeX,
  Send,
  Users,
  ArrowLeft,
  Clock,
  WifiOff,
  Stethoscope,
} from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';
import { UI_LABELS } from '../data/communications';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function MessageConfirmation({
  card,
  lang,
  isOnline,
  assignedDoctor,
  onBack,
  onSendToDoctor,
  onSendToCaregiver,
  onOpenDoctorChat,
}) {
  const [sendingTarget, setSendingTarget] = useState(null);
  const [deliveryResult, setDeliveryResult] = useState(null);

  const t = (key) => UI_LABELS[key]?.[lang] || UI_LABELS[key]?.en || key;
  const displayText = card?.[lang] || card?.en || '';
  const spokenText = card?.speech?.[lang] || displayText;

  useEffect(() => {
    if (!card) return;
    playChime('confirm');
    speakText(spokenText, lang);
    return () => stopSpeech();
  }, [card, spokenText, lang]);

  if (!card) {
    return null;
  }

  const handleSend = async (target) => {
    setSendingTarget(target);
    try {
      const res =
        target === 'doctor' ? await onSendToDoctor(card) : await onSendToCaregiver(card);
      playChime('success');
      setDeliveryResult({
        target,
        offlineQueued: Boolean(res?.offlineQueued),
        status: res?.message?.status || 'sent',
      });
    } finally {
      setSendingTarget(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-28 space-y-5">
      <button
        type="button"
        onClick={() => {
          stopSpeech();
          onBack();
        }}
        className="px-5 py-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-extrabold flex items-center gap-2 shadow-sm"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>{t('backToPictures')}</span>
      </button>

      <div className="bg-white rounded-[2rem] shadow-xl border-4 border-teal-500 p-6 sm:p-10 text-center space-y-6">
        {/* Large Confirmation Icon + Picture */}
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <PictureIllustration
              name={card.illustration || card.icon_name}
              imageData={card.image_data}
              className="w-36 h-36 sm:w-44 sm:h-44"
            />
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg absolute -bottom-1 -right-1 border-4 border-white">
              <CheckCircle2 className="w-7 h-7" />
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
              {displayText}
            </h2>
            {lang !== 'en' && (
              <p className="text-base sm:text-lg font-bold text-slate-500">{card.en}</p>
            )}
          </div>
        </div>

        {/* Audio Repeat / Stop Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              playChime('confirm');
              speakText(spokenText, lang);
            }}
            className="px-6 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-lg flex items-center gap-2 shadow"
          >
            <RotateCcw className="w-5 h-5" />
            <span>{t('repeatAudio')}</span>
          </button>

          <button
            type="button"
            onClick={stopSpeech}
            className="px-6 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-lg flex items-center gap-2"
          >
            <VolumeX className="w-5 h-5" />
            <span>{t('stopAudio')}</span>
          </button>
        </div>

        {/* Send to Doctor or Caregiver */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
          <button
            type="button"
            disabled={Boolean(sendingTarget)}
            onClick={() => handleSend('doctor')}
            className="py-5 px-6 rounded-3xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-extrabold text-xl shadow-lg flex flex-col items-center justify-center gap-1 transition active:scale-[0.99] disabled:opacity-60"
          >
            <div className="flex items-center gap-2">
              <Send className="w-6 h-6" />
              <span>{sendingTarget === 'doctor' ? 'Sending...' : t('sendToDoctor')}</span>
            </div>
            <span className="text-xs font-semibold text-teal-100">
              {assignedDoctor ? assignedDoctor.full_name : 'Connected Hospital Doctor'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(sendingTarget)}
            onClick={() => handleSend('caregiver')}
            className="py-5 px-6 rounded-3xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xl shadow-lg flex flex-col items-center justify-center gap-1 transition active:scale-[0.99] disabled:opacity-60"
          >
            <div className="flex items-center gap-2">
              <Users className="w-6 h-6" />
              <span>{sendingTarget === 'caregiver' ? 'Alerting...' : t('sendToCaregiver')}</span>
            </div>
            <span className="text-xs font-semibold text-amber-50">
              {isOnline ? 'Instant Notification' : 'Save & Queue Offline'}
            </span>
          </button>
        </div>

        {/* Delivery Status Confirmation */}
        {deliveryResult && (
          <div
            className={`p-5 rounded-3xl border-2 text-left flex flex-col sm:flex-row items-center justify-between gap-4 ${
              deliveryResult.offlineQueued
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-emerald-50 border-emerald-300 text-emerald-950'
            }`}
          >
            <div className="flex items-center gap-3">
              {deliveryResult.offlineQueued ? (
                <WifiOff className="w-8 h-8 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
              )}
              <div>
                <div className="font-extrabold text-lg">
                  {deliveryResult.offlineQueued
                    ? 'Saved Offline — Will Auto-Send When Online'
                    : deliveryResult.status === 'delivered'
                    ? 'Delivered to Doctor Dashboard!'
                    : 'Sent to Server (Waiting for Doctor to Open)'}
                </div>
                <div className="text-sm opacity-80 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  <span>{new Date().toLocaleTimeString()}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDoctorChat}
              className="px-5 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center gap-2 shrink-0"
            >
              <Stethoscope className="w-5 h-5" />
              <span>View Doctor Replies</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
