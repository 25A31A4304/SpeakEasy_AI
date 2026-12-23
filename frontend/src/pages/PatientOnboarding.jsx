import React, { useState } from 'react';
import {
  UserPlus,
  Globe,
  Hand,
  Eye,
  Move,
  ScanLine,
  Mic,
  Stethoscope,
  Phone,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Volume2,
} from 'lucide-react';
import { LANGUAGES } from '../data/communications';
import { speakText } from '../utils/speech';

export function PatientOnboarding({
  doctors = [],
  initialLang = 'te',
  onCompleteOnboarding,
  onCancel,
  loading,
  error,
}) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    full_name: '',
    preferred_language: initialLang,
    access_method: 'touch',
    assigned_doctor_id: doctors[0]?.id || 'doc-rao',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    username: `patient_${Math.floor(1000 + Math.random() * 9000)}`,
    password: 'patient123',
    independent_mode_default: true,
  });

  const accessOptions = [
    { id: 'touch', label: 'Touch / Tap', desc: 'Large colorful picture buttons', icon: Hand },
    { id: 'switch', label: 'Switch Scanning', desc: 'Single button / Spacebar scan', icon: ScanLine },
    { id: 'head', label: 'Head Movement', desc: 'Move head left/right & nod', icon: Move },
    { id: 'eye', label: 'Eye Tracking (Experimental)', desc: 'Webcam gaze dwell selection', icon: Eye },
    { id: 'voice', label: 'Voice Control (Optional)', desc: 'Say Next, Select, Help', icon: Mic },
  ];

  const handleSpeakStep = () => {
    const msg =
      step === 1
        ? 'Step 1. Select the patient preferred language and enter their name.'
        : step === 2
        ? 'Step 2. Choose how the patient prefers to select pictures.'
        : 'Step 3. Connect a doctor and optional emergency contact.';
    speakText(msg, form.preferred_language);
  };

  const handleFinish = (e) => {
    e.preventDefault();
    onCompleteOnboarding(form);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 via-sky-50 to-white py-8 px-4 flex items-center justify-center">
      <div className="max-w-2xl w-full bg-white rounded-[2rem] shadow-xl border border-teal-100 p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-bold text-slate-600 hover:text-teal-700 flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <button
            type="button"
            onClick={handleSpeakStep}
            className="px-3.5 py-2 rounded-xl bg-teal-50 text-teal-800 font-bold text-xs flex items-center gap-1.5 border border-teal-200"
          >
            <Volume2 className="w-4 h-4" /> Audio Guide
          </button>
        </div>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
            <UserPlus className="w-3.5 h-3.5" /> Patient Onboarding • Step {step} of 3
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Quick Accessible Setup
          </h1>
          <p className="text-sm text-slate-500">
            Collects only the minimum necessary information. A trusted helper can finish this in 30 seconds.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleFinish} className="space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-teal-600" /> Preferred Language
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setForm({ ...form, preferred_language: l.code })}
                      className={`p-4 rounded-2xl border-2 font-extrabold text-center transition ${
                        form.preferred_language === l.code
                          ? 'bg-teal-600 text-white border-teal-700 shadow'
                          : 'bg-slate-50 text-slate-800 border-slate-200'
                      }`}
                    >
                      <div className="text-lg">{l.nativeName}</div>
                      <div className="text-xs opacity-80">{l.name}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
                  Patient Name or Nickname
                </label>
                <input
                  type="text"
                  placeholder="e.g., Padma Devi"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1">
                    Account Username
                  </label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 font-semibold text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1">
                    PIN / Password
                  </label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 font-semibold text-sm"
                    required
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!form.full_name.trim()}
                onClick={() => setStep(2)}
                className="w-full py-4 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-lg flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>Next: Choose Access Method</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {accessOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = form.access_method === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm({ ...form, access_method: opt.id })}
                      className={`p-4 rounded-2xl border-2 text-left flex items-start gap-3 transition ${
                        active
                          ? 'bg-teal-50 border-teal-600 shadow'
                          : 'bg-slate-50 border-slate-200 hover:bg-sky-50'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-teal-600 text-white' : 'bg-white text-teal-700 border'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-900 text-sm">{opt.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-sm font-bold text-indigo-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.independent_mode_default}
                  onChange={(e) => setForm({ ...form, independent_mode_default: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
                Patient lives alone — open Independent Assistance Mode by default
              </label>

              <div className="flex justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-3.5 rounded-2xl bg-slate-100 text-slate-800 font-extrabold"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center justify-center gap-2"
                >
                  <span>Next: Doctor & Emergency Contact</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5 flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-teal-600" /> Connect Healthcare Professional
                </label>
                <select
                  value={form.assigned_doctor_id}
                  onChange={(e) => setForm({ ...form, assigned_doctor_id: e.target.value })}
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 font-bold bg-white"
                >
                  {doctors.length > 0 ? (
                    doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} — {d.specialty}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="doc-rao">Dr. Anand Rao — General Medicine</option>
                      <option value="doc-meera">Dr. Meera Reddy — Neurology & Speech</option>
                    </>
                  )}
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-extrabold uppercase text-slate-500 flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-rose-600" /> Optional Emergency Contact
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Contact Name (e.g., Family Member)"
                    value={form.emergency_contact_name}
                    onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Phone Number"
                    value={form.emergency_contact_phone}
                    onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-3.5 rounded-2xl bg-slate-100 text-slate-800 font-extrabold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg flex items-center justify-center gap-2 shadow-lg disabled:opacity-60"
                >
                  <CheckCircle2 className="w-6 h-6" />
                  <span>{loading ? 'Saving Profile...' : 'Finish & Launch SpeakEasy AI'}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
