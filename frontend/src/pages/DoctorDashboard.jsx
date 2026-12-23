import React, { useEffect, useRef, useState } from 'react';
import {
  Stethoscope,
  Send,
  Mic,
  Square,
  CheckCheck,
  Check,
  AlertTriangle,
  Video,
  Globe,
  RefreshCw,
  Bell,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api';
import { LANGUAGES } from '../data/communications';
import { speakText } from '../utils/speech';

const QUICK_REPLIES = [
  'Please take rest and stay calm. I have reviewed your message.',
  'Please drink some clean water slowly.',
  'Please take your prescribed medicine now.',
  'I received your pain alert. Tell your caregiver where it hurts. I am checking on you right away.',
  'Help is on the way. Your caregiver has been notified.',
];

export function DoctorDashboard({
  doctor,
  patients,
  emergencies,
  checkInAlerts = [],
  onRefreshPatients,
  onToggleAvailability,
  onStartVideoCall,
  onResolveEmergency,
  onResolveCheckIn,
  latestWsEvent,
}) {
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id || '');
  const [messages, setMessages] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all'); // all | new | reviewed
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordedAudioB64, setRecordedAudioB64] = useState('');
  const [linkingDoctor, setLinkingDoctor] = useState(false);
  const [actionError, setActionError] = useState('');
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) || patients[0];

  useEffect(() => {
    if (patients.length > 0 && !patients.some((p) => p.id === selectedPatientId)) {
      setSelectedPatientId(patients[0].id);
    }
  }, [patients, selectedPatientId]);

  const loadMessages = async (pid) => {
    if (!pid) return;
    try {
      const res = await api.getMessages(pid);
      setMessages(res.messages || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (selectedPatientId) {
      loadMessages(selectedPatientId);
    }
  }, [selectedPatientId]);

  useEffect(() => {
    if (!latestWsEvent) return;
    if (latestWsEvent.type === 'new_message') {
      if (latestWsEvent.message?.patient_id === selectedPatientId) {
        setMessages((prev) =>
          prev.some((m) => m.id === latestWsEvent.message.id)
            ? prev
            : [...prev, latestWsEvent.message]
        );
      }
      onRefreshPatients();
    } else if (latestWsEvent.type === 'message_status') {
      setMessages((prev) =>
        prev.map((m) => (m.id === latestWsEvent.message.id ? latestWsEvent.message : m))
      );
      onRefreshPatients();
    } else if (latestWsEvent.type === 'emergency_alert') {
      if (latestWsEvent.emergency?.patient_id) {
        setSelectedPatientId(latestWsEvent.emergency.patient_id);
        loadMessages(latestWsEvent.emergency.patient_id);
      }
      onRefreshPatients();
    }
  }, [latestWsEvent, selectedPatientId, onRefreshPatients]);

  const handleMarkReviewed = async (msgId) => {
    setActionError('');
    try {
      const res = await api.updateMessageStatus(msgId, 'reviewed');
      setMessages((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
      onRefreshPatients();
    } catch (err) {
      setActionError(err.message || 'Failed to mark message as reviewed.');
    }
  };

  const handleAssignToMe = async (pid) => {
    setLinkingDoctor(true);
    setActionError('');
    try {
      await api.updatePatientProfile(pid, { assigned_doctor_id: doctor.id });
      await onRefreshPatients();
    } catch (err) {
      setActionError(err.message || 'Failed to connect patient.');
    } finally {
      setLinkingDoctor(false);
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => setRecordedAudioB64(reader.result || '');
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      alert('Microphone permission unavailable. You can still send text replies (read aloud in the patient’s language).');
    }
  };

  const stopVoiceRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleSendReply = async (e) => {
    e?.preventDefault();
    if ((!replyText.trim() && !recordedAudioB64) || !selectedPatient) return;
    setSending(true);
    setActionError('');
    try {
      const textToSend = replyText.trim() || 'Doctor sent a voice response.';
      const res = await api.sendMessage({
        patient_id: selectedPatient.id,
        doctor_id: doctor.id,
        message_type: recordedAudioB64 ? 'voice' : 'text',
        text_en: textToSend,
        source_language: 'en',
        audio_base64: recordedAudioB64,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyText('');
      setRecordedAudioB64('');
      // Mark latest patient unreviewed messages as reviewed automatically on reply? Keep explicit or mark delivered.
      onRefreshPatients();
    } catch (err) {
      setActionError(err.message || 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  const filteredMessages = messages.filter((m) => {
    if (filterStatus === 'new') return m.sender_role === 'patient' && m.status !== 'reviewed';
    if (filterStatus === 'reviewed') return m.status === 'reviewed';
    return true;
  });

  const patientLangMeta =
    LANGUAGES.find((l) => l.code === selectedPatient?.preferred_language) || LANGUAGES[0];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Active Emergency Banner */}
      {emergencies.length > 0 && (
        <div className="bg-red-600 text-white rounded-3xl p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-pulse-slow">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-8 h-8 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold text-lg">
                URGENT EMERGENCY ALERT: {emergencies[0].patient_name}
              </div>
              <div className="text-sm text-red-100">
                {emergencies[0].note} •{' '}
                {emergencies[0].location_shared && emergencies[0].latitude
                  ? `Shared GPS: ${emergencies[0].latitude.toFixed(4)}, ${emergencies[0].longitude.toFixed(4)}`
                  : 'Location not shared'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPatientId(emergencies[0].patient_id)}
              className="px-4 py-2 rounded-xl bg-white text-red-700 font-extrabold text-sm"
            >
              Open Patient
            </button>
            <button
              type="button"
              onClick={() => onResolveEmergency(emergencies[0].id)}
              className="px-4 py-2 rounded-xl bg-red-800 hover:bg-red-900 text-white font-bold text-sm"
            >
              Mark Resolved
            </button>
          </div>
        </div>
      )}

      {/* Non-Emergency Inactivity Check-In Alerts */}
      {checkInAlerts.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 text-amber-950 rounded-3xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="font-extrabold text-sm">
              Inactivity Check-In Notice (Non-Emergency): {checkInAlerts[0].patient_name}
            </div>
            <div className="text-xs text-amber-900">
              {checkInAlerts[0].note || `Status: ${checkInAlerts[0].status}`} •{' '}
              {new Date(checkInAlerts[0].created_at).toLocaleTimeString()}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPatientId(checkInAlerts[0].patient_id)}
              className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 font-bold text-xs"
            >
              View Patient
            </button>
            <button
              type="button"
              onClick={() => onResolveCheckIn?.(checkInAlerts[0].id)}
              className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs"
            >
              Acknowledge
            </button>
          </div>
        </div>
      )}

      {/* Doctor Header Bar */}
      <div className="bg-white rounded-3xl border border-teal-100 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {doctor.full_name} — Hospital Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {doctor.specialty} • {doctor.hospital}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleAvailability(!doctor.is_available)}
            className={`px-4 py-2.5 rounded-2xl font-extrabold text-sm border transition flex items-center gap-2 ${
              doctor.is_available
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-amber-50 border-amber-300 text-amber-800'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                doctor.is_available ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {doctor.is_available ? 'Status: Available' : 'Status: Busy'}
          </button>

          <button
            type="button"
            onClick={onRefreshPatients}
            className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Connected Patients Sidebar */}
        <div className="lg:col-span-4 bg-white rounded-3xl border border-teal-100 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-600" /> Connected Patients ({patients.length})
            </h2>
          </div>

          <div className="space-y-2.5">
            {patients.map((p) => {
              const active = p.id === selectedPatient?.id;
              const pLang = LANGUAGES.find((l) => l.code === p.preferred_language);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPatientId(p.id)}
                  className={`w-full p-4 rounded-2xl border-2 text-left transition ${
                    active
                      ? 'bg-teal-50 border-teal-500 shadow-sm'
                      : 'bg-slate-50 hover:bg-sky-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-slate-900 flex items-center gap-2">
                      <span>{p.full_name}</span>
                      {p.is_online && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="Online now" />
                      )}
                    </div>
                    {p.unreviewed_count > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-extrabold">
                        {p.unreviewed_count} New
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 line-clamp-1">{p.condition_summary}</div>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-teal-600" /> {pLang?.nativeName || p.preferred_language}
                    </span>
                    {p.is_demo && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">
                        Demo Data
                      </span>
                    )}
                    <span className="text-slate-400">Age {p.age}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Patient Conversation & Reply Panel */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-teal-100 shadow-sm p-4 sm:p-6 flex flex-col space-y-4">
          {selectedPatient ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {selectedPatient.full_name}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-extrabold">
                      Prefers {patientLangMeta.name} ({patientLangMeta.nativeName})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedPatient.condition_summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedPatient.assigned_doctor_id !== doctor.id && (
                    <button
                      type="button"
                      disabled={linkingDoctor}
                      onClick={() => handleAssignToMe(selectedPatient.id)}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold flex items-center gap-1.5"
                    >
                      <UserCheck className="w-4 h-4" /> Connect to Me
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartVideoCall(selectedPatient)}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow"
                  >
                    <Video className="w-4 h-4" /> Video Consult
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-2">
                {[
                  { id: 'all', label: 'All Messages' },
                  { id: 'new', label: 'New / Unreviewed' },
                  { id: 'reviewed', label: 'Reviewed' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                      filterStatus === tab.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Messages Feed */}
              <div className="flex-1 min-h-[280px] max-h-[420px] overflow-y-auto space-y-3 pr-1">
                {filteredMessages.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-sm">
                    No messages in this filter.
                  </div>
                ) : (
                  filteredMessages.map((msg) => {
                    const isPatient = msg.sender_role === 'patient';
                    const patientLocalized =
                      selectedPatient.preferred_language === 'te'
                        ? msg.text_te
                        : selectedPatient.preferred_language === 'hi'
                        ? msg.text_hi
                        : msg.text_en;

                    return (
                      <div
                        key={msg.id}
                        className={`p-4 rounded-2xl border ${
                          msg.message_type === 'emergency'
                            ? 'bg-red-50 border-red-300'
                            : isPatient
                            ? msg.status === 'reviewed'
                              ? 'bg-slate-50 border-slate-200'
                              : 'bg-amber-50/70 border-amber-300'
                            : 'bg-teal-50 border-teal-200 ml-6 sm:ml-12'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-xs text-slate-800">
                              {isPatient ? selectedPatient.full_name : msg.sender_name || doctor.full_name}
                            </span>
                            {isPatient && msg.status !== 'reviewed' && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase">
                                New
                              </span>
                            )}
                            {msg.status === 'delivered' && (
                              <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold inline-flex items-center gap-1">
                                <Check className="w-3 h-3" /> Delivered
                              </span>
                            )}
                            {msg.status === 'reviewed' && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1">
                                <CheckCheck className="w-3 h-3" /> Reviewed
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {new Date(msg.created_at).toLocaleString()}
                          </span>
                        </div>

                        <div className="text-base font-bold text-slate-900">{msg.text_en}</div>
                        {patientLocalized && patientLocalized !== msg.text_en && (
                          <div className="text-sm text-teal-800 font-semibold mt-1">
                            Patient ({patientLangMeta.nativeName}): {patientLocalized}
                          </div>
                        )}

                        {msg.audio_base64 && (
                          <audio controls src={msg.audio_base64} className="mt-2 h-9 max-w-xs" />
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakText(msg.text_en, 'en')}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1"
                          >
                            <Volume2 className="w-3.5 h-3.5" /> Play EN
                          </button>
                          {isPatient && msg.status !== 'reviewed' && (
                            <button
                              type="button"
                              onClick={() => handleMarkReviewed(msg.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1"
                            >
                              <CheckCheck className="w-3.5 h-3.5" /> Mark Reviewed
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick Medical Responses */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-extrabold uppercase text-slate-400">
                  One-Click Clinical Replies (Auto-translated to {patientLangMeta.nativeName} & Read Aloud)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => setReplyText(qr)}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-bold text-left"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reply Input + Voice Recording */}
              {actionError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                  {actionError}
                </div>
              )}
              <form onSubmit={handleSendReply} className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Type response in English (auto-translated to ${patientLangMeta.name})...`}
                    className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 font-medium focus:border-teal-600"
                  />

                  <button
                    type="button"
                    onClick={recording ? stopVoiceRecording : startVoiceRecording}
                    className={`px-4 py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 ${
                      recording
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{recording ? 'Stop Rec' : 'Voice'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={sending || (!replyText.trim() && !recordedAudioB64)}
                    className="px-6 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center justify-center gap-2 shadow disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sending ? 'Sending...' : 'Send Reply'}</span>
                  </button>
                </div>

                {recordedAudioB64 && (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <span className="text-xs font-extrabold text-emerald-800">Voice note attached:</span>
                    <audio controls src={recordedAudioB64} className="h-8" />
                    <button
                      type="button"
                      onClick={() => setRecordedAudioB64('')}
                      className="text-xs font-bold text-rose-700 underline ml-auto"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </form>
            </>
          ) : (
            <div className="py-16 text-center text-slate-400">Select a patient to view messages.</div>
          )}
        </div>
      </div>
    </div>
  );
}
