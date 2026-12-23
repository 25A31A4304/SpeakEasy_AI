import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  MapPin,
  PhoneCall,
  CheckCircle2,
  ArrowLeft,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { speakText, stopSpeech, playChime } from '../utils/speech';

export function EmergencyMode({
  patient,
  contacts,
  lang,
  isOnline,
  onTriggerEmergency,
  onCancel,
}) {
  const [shareLocation, setShareLocation] = useState(false);
  const [coords, setCoords] = useState(null);
  const [locError, setLocError] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const confirmPrompt =
    lang === 'te'
      ? 'ఇది అత్యవసర సహాయ బటన్. మీ కుటుంబ సభ్యులు మరియు డాక్టర్‌కు హెచ్చరిక పంపడానికి ఎరుపు బటన్ నొక్కండి.'
      : lang === 'hi'
      ? 'यह आपातकालीन मदद बटन है। अपने परिवार और डॉक्टर को अलर्ट भेजने के लिए लाल बटन दबाएं।'
      : 'This is the emergency alert screen. Press the red confirm button to notify your caregivers and doctor.';

  useEffect(() => {
    playChime('alert');
    speakText(confirmPrompt, lang);
    return () => stopSpeech();
  }, [confirmPrompt, lang]);

  const handleToggleLocation = (checked) => {
    setShareLocation(checked);
    setLocError('');
    if (checked && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          setLocError('Location permission denied or unavailable.');
          setShareLocation(false);
        },
        { timeout: 6000 }
      );
    } else if (checked) {
      setLocError('Geolocation is not supported in this browser.');
      setShareLocation(false);
    } else {
      setCoords(null);
    }
  };

  const handleConfirmEmergency = async () => {
    setSending(true);
    playChime('alert');
    try {
      const res = await onTriggerEmergency({
        patient_id: patient?.id || 'pat-lakshmi',
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        location_shared: Boolean(shareLocation && coords),
        note: 'Urgent emergency alert triggered from patient screen',
      });
      setResult(res);
      speakText(
        lang === 'te'
          ? 'అత్యవసర హెచ్చరిక పంపబడింది. దయచేసి వేచి ఉండండి లేదా ఫోన్ ద్వారా కాల్ చేయండి.'
          : lang === 'hi'
          ? 'आपातकालीन अलर्ट भेज दिया गया है। कृपया प्रतीक्षा करें या फोन से कॉल करें।'
          : 'Emergency alert sent to your configured contacts and doctor.',
        lang
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-28 space-y-5">
      <button
        type="button"
        data-scan-item="true"
        onClick={() => {
          stopSpeech();
          onCancel();
        }}
        className="px-5 py-3 rounded-2xl bg-white border border-slate-200 text-slate-800 font-extrabold flex items-center gap-2 shadow-sm"
      >
        <ArrowLeft className="w-5 h-5" /> Back
      </button>

      {!isOnline && (
        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 text-sm font-bold">
          Offline Warning: You do not have an active internet connection. Remote emergency alerts cannot be
          delivered to your doctor or contacts online until connectivity returns — please call the phone
          numbers below directly if possible.
        </div>
      )}

      <div className="bg-white rounded-[2rem] border-4 border-red-500 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-20 h-20 rounded-full bg-red-100 text-red-600 flex items-center justify-center animate-pulse">
            <AlertTriangle className="w-11 h-11" />
          </div>
          <h1 className="text-3xl font-extrabold text-red-700">
            {lang === 'te'
              ? 'అత్యవసర సహాయం (SOS)'
              : lang === 'hi'
              ? 'आपातकालीन मदद (SOS)'
              : 'Emergency Confirmation'}
          </h1>
          <p className="text-slate-700 text-base sm:text-lg max-w-xl font-medium">
            {confirmPrompt}
          </p>
          <button
            type="button"
            onClick={() => speakText(confirmPrompt, lang)}
            className="px-4 py-2 rounded-xl bg-red-50 text-red-800 font-bold text-sm flex items-center gap-1.5"
          >
            <Volume2 className="w-4 h-4" /> Repeat Voice
          </button>
        </div>

        {/* Permission-Based Location Sharing */}
        {!result && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={shareLocation}
                onChange={(e) => handleToggleLocation(e.target.checked)}
                className="w-5 h-5 accent-red-600"
              />
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <MapPin className="w-5 h-5 text-red-600" />
                <span>Share my current GPS location with caregiver & doctor (optional, with permission)</span>
              </div>
            </label>
            {coords && (
              <div className="text-xs font-bold text-emerald-700 pl-8">
                Location ready: {coords.latitude.toFixed(4)}, {coords.longitude.toFixed(4)}
              </div>
            )}
            {locError && <div className="text-xs font-bold text-amber-700 pl-8">{locError}</div>}
          </div>
        )}

        {/* Confirm / Delivery Result */}
        {!result ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              data-scan-item="true"
              disabled={sending}
              onClick={handleConfirmEmergency}
              className="py-5 px-6 rounded-3xl bg-red-600 hover:bg-red-700 text-white text-xl font-extrabold shadow-lg flex items-center justify-center gap-2 transition active:scale-95"
            >
              <AlertTriangle className="w-7 h-7" />
              <span>{sending ? 'Sending Alert...' : 'YES, SEND EMERGENCY ALERT'}</span>
            </button>

            <button
              type="button"
              data-scan-item="true"
              onClick={onCancel}
              className="py-5 px-6 rounded-3xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xl font-extrabold flex items-center justify-center gap-2"
            >
              Cancel / Not Emergency
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={`p-5 rounded-3xl border-2 flex items-start gap-3 ${
                result.offlineQueued
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
              }`}
            >
              <CheckCircle2 className="w-7 h-7 shrink-0 mt-0.5 text-emerald-600" />
              <div className="space-y-1">
                <div className="font-extrabold text-lg">
                  {result.offlineQueued
                    ? 'Offline: Alert Saved Locally (Please call fallback numbers below!)'
                    : 'Emergency Notification Sent Inside SpeakEasy AI'}
                </div>
                <div className="text-sm">
                  {result.doctor_notified_realtime
                    ? 'Connected doctor dashboard received a live real-time alert.'
                    : 'Alert logged on server for your doctor and caregiver contacts.'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fallback Direct Call Contacts */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Fallback Direct Phone Contacts (Tap to Call)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {contacts.map((c) => (
              <a
                key={c.id}
                href={`tel:${c.phone.replace(/\s+/g, '')}`}
                className="p-4 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center justify-between gap-3 transition"
              >
                <div>
                  <div className="font-extrabold text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-600">
                    {c.relationship} • {c.phone}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <PhoneCall className="w-5 h-5" />
                </div>
              </a>
            ))}
            <a
              href="tel:108"
              className="p-4 rounded-2xl bg-red-50 hover:bg-red-100 border border-red-200 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-extrabold text-red-900">Medical Ambulance Helpline</div>
                <div className="text-xs text-red-700">India Emergency: 108 / 112</div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5" />
              </div>
            </a>
          </div>
        </div>

        {/* Important Honest Medical Disclaimer */}
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Important Notice:</strong> An in-app emergency alert notifies your configured caregivers and
            connected doctor dashboard in {isOnline ? 'online' : 'offline-queued'} mode, and does{' '}
            <strong>not</strong> guarantee immediate ambulance or hospital dispatch. In a life-threatening
            emergency, please call <strong>108 / 112 / 911</strong> directly.
          </p>
        </div>
      </div>
    </div>
  );
}
