import React, { useState } from 'react';
import {
  HeartHandshake,
  Volume2,
  Stethoscope,
  UserCog,
  Sparkles,
  ArrowRight,
  Globe,
  ShieldCheck,
  Play,
} from 'lucide-react';
import { PictureIllustration } from '../components/PictureIllustration';

export function WelcomeScreen({
  onQuickDemoLogin,
  onSelectLanguageFirst,
  onOpenDoctorLogin,
  onOpenOnboarding,
  onPatientLogin,
  loading,
  error,
}) {
  const [showCustomLogin, setShowCustomLogin] = useState(false);
  const [username, setUsername] = useState('patient1');
  const [password, setPassword] = useState('patient123');

  const handleSubmit = (e) => {
    e.preventDefault();
    onPatientLogin(username, password);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 via-sky-50 to-white flex flex-col justify-center py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto w-full space-y-6">
        {/* Hero Card */}
        <div className="bg-white rounded-[2rem] shadow-xl border border-teal-100 p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row items-center gap-8">
            <div className="flex-1 space-y-4 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs sm:text-sm font-bold">
                <HeartHandshake className="w-4 h-4 text-teal-600" />
                Remote Assistive Communication System
              </div>

              <div className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight">
                SpeakEasy <span className="text-teal-600">AI</span>
              </div>
              <p className="text-sm font-extrabold text-teal-700 uppercase tracking-wide">
                Technology Adapts to the Patient — Never the Other Way Around
              </p>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Communicate everyday needs with <strong className="text-slate-900">one touch</strong>—without
                speaking, reading, or typing. Built with Telugu, English & Hindi voice guidance and live
                remote doctor connection.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1 text-xs font-semibold text-slate-500">
                <span className="px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5" /> Telugu • English • Hindi Voice
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Works Offline + Real-Time Sync
                </span>
              </div>
            </div>

            {/* Visual Preview Grid */}
            <div className="grid grid-cols-2 gap-3 w-full max-w-xs shrink-0">
              <div className="bg-sky-50 border-2 border-sky-200 rounded-3xl p-4 flex flex-col items-center">
                <PictureIllustration name="water" className="w-16 h-16" />
                <span className="mt-2 font-extrabold text-xs text-sky-900">నీళ్లు • WATER</span>
              </div>
              <div className="bg-rose-50 border-2 border-rose-200 rounded-3xl p-4 flex flex-col items-center">
                <PictureIllustration name="pain" className="w-16 h-16" />
                <span className="mt-2 font-extrabold text-xs text-rose-900">నొప్పి • PAIN</span>
              </div>
              <div className="bg-teal-50 border-2 border-teal-200 rounded-3xl p-4 flex flex-col items-center">
                <PictureIllustration name="doctor" className="w-16 h-16" />
                <span className="mt-2 font-extrabold text-xs text-teal-900">డాక్టర్ • DOCTOR</span>
              </div>
              <div className="bg-pink-50 border-2 border-pink-200 rounded-3xl p-4 flex flex-col items-center">
                <PictureIllustration name="family" className="w-16 h-16" />
                <span className="mt-2 font-extrabold text-xs text-pink-900">కుటుంబం • FAMILY</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
              {error}
            </div>
          )}

          {/* Primary Launch Actions */}
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              disabled={loading}
              onClick={() => onQuickDemoLogin('patient1', 'patient123', 'language')}
              className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-lg flex items-center justify-between gap-4 text-left transition active:scale-[0.99] disabled:opacity-60"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-extrabold bg-white/20 px-2.5 py-0.5 rounded-full mb-2">
                  <Play className="w-3.5 h-3.5" /> Start Patient App
                </div>
                <div className="text-xl font-extrabold">Lakshmi Devi (Telugu)</div>
                <div className="text-xs text-teal-50 mt-0.5">
                  Language setup & one-touch pictures
                </div>
              </div>
              <ArrowRight className="w-7 h-7 shrink-0" />
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => onQuickDemoLogin('patient1', 'patient123', 'independent')}
              className="p-5 sm:p-6 rounded-3xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg flex items-center justify-between gap-4 text-left transition active:scale-[0.99] disabled:opacity-60"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-extrabold bg-white/20 px-2.5 py-0.5 rounded-full mb-2">
                  <ShieldCheck className="w-3.5 h-3.5" /> Alone at Home
                </div>
                <div className="text-xl font-extrabold">Independent Mode</div>
                <div className="text-xs text-indigo-100 mt-0.5">
                  Hands-free scan/head/eye + auto check-in
                </div>
              </div>
              <ArrowRight className="w-7 h-7 shrink-0" />
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => onQuickDemoLogin('patient1', 'patient123', 'zero-literacy')}
              className="p-5 sm:p-6 rounded-3xl bg-sky-600 hover:bg-sky-700 text-white shadow-lg flex items-center justify-between gap-4 text-left transition active:scale-[0.99] disabled:opacity-60"
            >
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-extrabold bg-white/20 px-2.5 py-0.5 rounded-full mb-2">
                  <Sparkles className="w-3.5 h-3.5" /> Zero Literacy Mode
                </div>
                <div className="text-xl font-extrabold">Picture-Only Voice</div>
                <div className="text-xs text-sky-50 mt-0.5">
                  Auto Telugu audio with zero reading
                </div>
              </div>
              <ArrowRight className="w-7 h-7 shrink-0" />
            </button>
          </div>

          {/* Secondary Portals */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={onOpenDoctorLogin}
              className="p-4 rounded-2xl bg-slate-50 hover:bg-teal-50 border-2 border-slate-200 hover:border-teal-300 flex items-center gap-3 text-left transition"
            >
              <div className="w-11 h-11 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-slate-900">Doctor Portal</div>
                <div className="text-xs text-slate-500">Remote dashboard & replies</div>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => onQuickDemoLogin('caregiver1', 'caregiver123', 'caregiver-dashboard')}
              className="p-4 rounded-2xl bg-slate-50 hover:bg-emerald-50 border-2 border-slate-200 hover:border-emerald-300 flex items-center gap-3 text-left transition"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <UserCog className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-slate-900">Caregiver Mode</div>
                <div className="text-xs text-slate-500">Configure language & custom cards</div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenOnboarding}
              className="p-4 rounded-2xl bg-slate-50 hover:bg-sky-50 border-2 border-slate-200 hover:border-sky-300 flex items-center gap-3 text-left transition"
            >
              <div className="w-11 h-11 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-slate-900">New Patient Onboarding</div>
                <div className="text-xs text-slate-500">Create real profile & choose access mode</div>
              </div>
            </button>
          </div>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => setShowCustomLogin(!showCustomLogin)}
              className="text-sm font-bold text-teal-700 hover:underline"
            >
              {showCustomLogin ? 'Hide Account Sign-In Form' : 'Sign in with custom Patient / Caregiver credentials'}
            </button>
          </div>

          {showCustomLogin && (
            <form onSubmit={handleSubmit} className="mt-4 p-5 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}
        </div>

        {/* Demo Mode Transparency Banner */}
        <div className="text-center text-xs text-slate-500 px-4">
          Demo Mode Active: Sample accounts are isolated with a{' '}
          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">DEMO</span> badge:{' '}
          <code className="bg-white px-1.5 py-0.5 rounded border">patient1/patient123</code> (Telugu),{' '}
          <code className="bg-white px-1.5 py-0.5 rounded border">patient3/patient123</code> (Hands-Free Switch),{' '}
          <code className="bg-white px-1.5 py-0.5 rounded border">doctor1/doctor123</code>,{' '}
          <code className="bg-white px-1.5 py-0.5 rounded border">caregiver1/caregiver123</code>. Or click{' '}
          <button type="button" onClick={onSelectLanguageFirst} className="text-teal-700 font-bold underline">
            Start with Language Selection
          </button>.
        </div>
      </div>
    </div>
  );
}
