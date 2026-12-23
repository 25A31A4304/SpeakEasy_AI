import React, { useState } from 'react';
import { Stethoscope, Lock, User, ArrowLeft, ShieldCheck } from 'lucide-react';

export function DoctorLogin({ onLogin, onBack, loading, error }) {
  const [username, setUsername] = useState('doctor1');
  const [password, setPassword] = useState('doctor123');

  const handleSubmit = (e) => {
    e.preventDefault();
    onLogin(username, password);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-teal-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] shadow-xl border border-teal-100 p-6 sm:p-8 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-teal-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Welcome
        </button>

        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow">
            <Stethoscope className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Doctor Portal Login</h1>
            <p className="text-sm text-slate-500">Secure remote patient communication</p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
              Doctor Username
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-300 font-semibold focus:border-teal-600"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-300 font-semibold focus:border-teal-600"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-lg shadow-lg transition disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Open Doctor Dashboard'}
          </button>
        </form>

        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 space-y-1.5">
          <div className="font-extrabold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-sky-700" /> Demo Hospital Accounts
          </div>
          <div>
            <strong>Dr. Anand Rao:</strong> <code>doctor1</code> / <code>doctor123</code>
          </div>
          <div>
            <strong>Dr. Meera Reddy (Telugu):</strong> <code>doctor2</code> / <code>doctor123</code>
          </div>
        </div>
      </div>
    </div>
  );
}
