import React, { useEffect, useRef } from 'react';
import {
  Stethoscope,
  Volume2,
  Video,
  Check,
  CheckCheck,
  Clock,
  WifiOff,
  Mic,
  ArrowLeft,
} from 'lucide-react';
import { CORE_CARDS } from '../data/communications';
import { speakText } from '../utils/speech';

export function RemoteDoctorConnect({
  patient,
  assignedDoctor,
  messages,
  offlineQueue,
  lang,
  isOnline,
  onSendQuickCard,
  onStartVideoCall,
  onBackToPictures,
  onVoiceSpeechInput,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, offlineQueue.length]);

  const quickCards = CORE_CARDS.filter((c) => ['pain', 'doctor', 'water', 'unwell'].includes(c.id));

  const renderStatusBadge = (msg) => {
    if (msg.sync_status === 'queued') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
          <WifiOff className="w-3 h-3" /> Queued Offline
        </span>
      );
    }
    if (msg.status === 'reviewed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
          <CheckCheck className="w-3.5 h-3.5" /> Reviewed by Doctor
        </span>
      );
    }
    if (msg.status === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 bg-sky-100 px-2 py-0.5 rounded-full">
          <CheckCheck className="w-3.5 h-3.5" /> Delivered
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
        <Check className="w-3.5 h-3.5" /> Sent
      </span>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-4">
      {/* Doctor Connection Header */}
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow">
            <Stethoscope className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {assignedDoctor?.full_name || 'Dr. Anand Rao'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                  assignedDoctor?.is_available
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    assignedDoctor?.is_available ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                {assignedDoctor?.is_available ? 'Available' : 'Busy'}
                {assignedDoctor?.is_online ? ' • Live' : ''}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              {assignedDoctor?.specialty || 'General Medicine'} • {assignedDoctor?.hospital || 'Remote Hospital'}
            </p>
            <p className="text-[11px] font-bold text-teal-700 mt-0.5">
              Patient ID: {patient?.id} (Private Encrypted Session)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!isOnline}
            onClick={onStartVideoCall}
            className="px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-sm flex items-center gap-2 shadow disabled:opacity-50"
          >
            <Video className="w-4 h-4" />
            <span>Video Call</span>
          </button>
          <button
            type="button"
            onClick={onBackToPictures}
            className="px-3.5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Pictures
          </button>
        </div>
      </div>

      {/* Real-time Conversation Thread */}
      <div className="bg-white rounded-[2rem] border border-teal-100 shadow-md p-4 sm:p-6 space-y-4 min-h-[340px] max-h-[52vh] overflow-y-auto">
        {messages.length === 0 && offlineQueue.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            No messages yet. Touch any picture below to send a message to your doctor.
          </div>
        )}

        {messages.map((msg) => {
          const isPatient = msg.sender_role === 'patient';
          const localizedText =
            lang === 'te'
              ? msg.text_te || msg.text_en
              : lang === 'hi'
              ? msg.text_hi || msg.text_en
              : msg.text_en || msg.text_te;

          return (
            <div key={msg.id} className={`flex ${isPatient ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] sm:max-w-[75%] rounded-3xl p-4 shadow-sm border ${
                  msg.message_type === 'emergency'
                    ? 'bg-red-50 border-red-300 text-red-950'
                    : isPatient
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-sky-50 text-slate-900 border-sky-200'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className={`text-xs font-extrabold ${isPatient && msg.message_type !== 'emergency' ? 'text-teal-100' : 'text-slate-500'}`}>
                    {isPatient ? patient?.full_name || 'You' : msg.sender_name || 'Doctor'}
                  </span>
                  <span className={`text-[11px] flex items-center gap-1 ${isPatient && msg.message_type !== 'emergency' ? 'text-teal-100' : 'text-slate-400'}`}>
                    <Clock className="w-3 h-3" />
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div className="text-lg sm:text-xl font-bold leading-snug">{localizedText}</div>

                {lang !== 'en' && msg.text_en && msg.text_en !== localizedText && (
                  <div className={`text-xs mt-1 ${isPatient && msg.message_type !== 'emergency' ? 'text-teal-100' : 'text-slate-500'}`}>
                    {msg.text_en}
                  </div>
                )}

                {msg.audio_base64 && (
                  <div className="mt-2">
                    <audio controls src={msg.audio_base64} className="w-full max-w-xs h-9" />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => speakText(localizedText, lang)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${
                      isPatient && msg.message_type !== 'emergency'
                        ? 'bg-white/20 hover:bg-white/30 text-white'
                        : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>

                  {isPatient && renderStatusBadge(msg)}
                </div>
              </div>
            </div>
          );
        })}

        {/* Queued Offline Messages */}
        {offlineQueue.map((q) => (
          <div key={q.client_offline_id} className="flex justify-end">
            <div className="max-w-[85%] rounded-3xl p-4 bg-amber-50 border-2 border-amber-300 text-amber-950">
              <div className="text-lg font-bold">
                {lang === 'te' ? q.text_te : lang === 'hi' ? q.text_hi : q.text_en}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                {renderStatusBadge(q)}
              </div>
            </div>
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      {/* One-Touch Quick Send Bar (No typing needed!) */}
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            One-Touch Quick Send to Doctor
          </span>
          {onVoiceSpeechInput && (
            <button
              type="button"
              onClick={onVoiceSpeechInput}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold flex items-center gap-1.5"
            >
              <Mic className="w-3.5 h-3.5" /> Optional Voice Input
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {quickCards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSendQuickCard(c)}
              className={`p-3 rounded-2xl border-2 text-left font-extrabold text-sm transition active:scale-95 ${c.bgClass}`}
            >
              <div className="truncate">{c[lang] || c.en}</div>
              <div className="text-[11px] opacity-75 truncate">{c.en}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
