import React from 'react';
import { Clock, Volume2, CheckCheck, Check, WifiOff, RefreshCw } from 'lucide-react';
import { speakText } from '../utils/speech';

export function MessageHistory({
  messages,
  offlineQueue,
  lang,
  isOnline,
  onSyncOffline,
}) {
  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-5 pb-28 space-y-5">
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-6 h-6 text-teal-600" />
            <span>
              {lang === 'te' ? 'సందేశాల చరిత్ర' : lang === 'hi' ? 'संदेश इतिहास' : 'Message History'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Private communication history & offline delivery queue
          </p>
        </div>

        {offlineQueue.length > 0 && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={onSyncOffline}
            className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Sync {offlineQueue.length} Queued</span>
          </button>
        )}
      </div>

      {/* Offline Queue Section */}
      {offlineQueue.length > 0 && (
        <div className="bg-amber-50 rounded-3xl border-2 border-amber-300 p-4 space-y-3">
          <div className="font-extrabold text-amber-900 flex items-center gap-2 text-sm">
            <WifiOff className="w-4 h-4" /> Queued Offline Messages (Waiting for Internet)
          </div>
          {offlineQueue.map((item) => {
            const text =
              lang === 'te' ? item.text_te : lang === 'hi' ? item.text_hi : item.text_en;
            return (
              <div
                key={item.client_offline_id}
                className="bg-white rounded-2xl p-4 border border-amber-200 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-extrabold text-slate-900">{text}</div>
                  <div className="text-xs text-slate-500">
                    Queued at {new Date(item.queued_at).toLocaleString()}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
                  Queued
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Synced Messages */}
      <div className="space-y-3">
        {[...messages].reverse().map((msg) => {
          const isPatient = msg.sender_role === 'patient';
          const text =
            lang === 'te'
              ? msg.text_te || msg.text_en
              : lang === 'hi'
              ? msg.text_hi || msg.text_en
              : msg.text_en;

          return (
            <div
              key={msg.id}
              className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                      msg.message_type === 'emergency'
                        ? 'bg-red-100 text-red-700'
                        : isPatient
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {isPatient ? 'Sent by You' : msg.sender_name || 'Doctor Reply'}
                  </span>
                  <span className="text-xs text-slate-400">
                    {new Date(msg.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="text-lg font-extrabold text-slate-900">{text}</div>
                {lang !== 'en' && msg.text_en && msg.text_en !== text && (
                  <div className="text-xs text-slate-500">{msg.text_en}</div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => speakText(text, lang)}
                  className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" /> Play
                </button>

                {msg.status === 'reviewed' ? (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-extrabold flex items-center gap-1">
                    <CheckCheck className="w-4 h-4" /> Reviewed
                  </span>
                ) : msg.status === 'delivered' ? (
                  <span className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-700 text-xs font-extrabold flex items-center gap-1">
                    <CheckCheck className="w-4 h-4" /> Delivered
                  </span>
                ) : (
                  <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-extrabold flex items-center gap-1">
                    <Check className="w-4 h-4" /> Sent
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {messages.length === 0 && (
          <div className="bg-white rounded-3xl p-10 text-center text-slate-400 border border-slate-200">
            No synced messages yet.
          </div>
        )}
      </div>
    </div>
  );
}
