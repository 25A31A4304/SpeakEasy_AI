import React, { useEffect, useState } from 'react';
import {
  UserCog,
  Plus,
  Trash2,
  Save,
  Upload,
  Phone,
  Stethoscope,
  Sliders,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api';
import { CORE_CARDS, LANGUAGES } from '../data/communications';
import { PictureIllustration } from '../components/PictureIllustration';

export function CaregiverDashboard({
  currentUser,
  patientBundle,
  doctors,
  contacts,
  customCards,
  onUpdateProfile,
  onRefreshPatientData,
  onOpenPatientView,
}) {
  const [patientsList, setPatientsList] = useState([]);
  const [activePatientId, setActivePatientId] = useState(
    patientBundle?.user?.id || 'pat-lakshmi'
  );
  const [form, setForm] = useState({
    full_name: '',
    preferred_language: 'te',
    age: 62,
    condition_summary: '',
    assigned_doctor_id: 'doc-rao',
    button_size: 'large',
    auto_audio: true,
    zero_literacy_default: false,
    independent_mode_default: false,
    access_method: 'touch',
    scan_interval_ms: 2200,
    dwell_time_ms: 1400,
    eye_sensitivity: 3.8,
    head_sensitivity: 2.9,
    inactivity_checkin_minutes: 5,
    escalation_plan: 'notify_caregiver',
    escalation_wait_seconds: 60,
    high_contrast: false,
    enabled_card_ids: CORE_CARDS.map((c) => c.id),
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Custom card creation
  const [cardForm, setCardForm] = useState({
    label_en: '',
    label_te: '',
    label_hi: '',
    category: 'custom',
    icon_name: 'Pill',
    image_data: '',
  });
  const [addingCard, setAddingCard] = useState(false);

  // Contact creation
  const [contactForm, setContactForm] = useState({
    name: '',
    relationship: '',
    phone: '',
    is_emergency: true,
  });

  useEffect(() => {
    if (currentUser?.role === 'caregiver' || currentUser?.role === 'doctor') {
      api
        .listPatients()
        .then((res) => setPatientsList(res.patients || []))
        .catch(() => {});
    }
  }, [currentUser]);

  useEffect(() => {
    if (patientBundle?.user) {
      setActivePatientId(patientBundle.user.id);
      setForm({
        full_name: patientBundle.user.full_name || '',
        preferred_language: patientBundle.user.preferred_language || 'te',
        age: patientBundle.profile?.age || 60,
        condition_summary: patientBundle.profile?.condition_summary || '',
        assigned_doctor_id: patientBundle.profile?.assigned_doctor_id || 'doc-rao',
        button_size: patientBundle.profile?.button_size || 'large',
        auto_audio: patientBundle.profile?.auto_audio ?? true,
        zero_literacy_default: patientBundle.profile?.zero_literacy_default ?? false,
        independent_mode_default: patientBundle.profile?.independent_mode_default ?? false,
        access_method: patientBundle.profile?.access_method || 'touch',
        scan_interval_ms: patientBundle.profile?.scan_interval_ms || 2200,
        dwell_time_ms: patientBundle.profile?.dwell_time_ms || 1400,
        eye_sensitivity: patientBundle.profile?.eye_sensitivity || 3.8,
        head_sensitivity: patientBundle.profile?.head_sensitivity || 2.9,
        inactivity_checkin_minutes: patientBundle.profile?.inactivity_checkin_minutes || 5,
        escalation_plan: patientBundle.profile?.escalation_plan || 'notify_caregiver',
        escalation_wait_seconds: patientBundle.profile?.escalation_wait_seconds || 60,
        high_contrast: patientBundle.profile?.high_contrast ?? false,
        enabled_card_ids:
          patientBundle.profile?.enabled_card_ids?.length > 0
            ? patientBundle.profile.enabled_card_ids
            : CORE_CARDS.map((c) => c.id),
      });
    }
  }, [patientBundle]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    setErrorNotice('');
    try {
      await onUpdateProfile(activePatientId, form);
      setSavedNotice('Patient configuration saved & synced!');
      setTimeout(() => setSavedNotice(''), 3000);
    } catch (err) {
      setErrorNotice(err.message || 'Failed to save patient configuration.');
    } finally {
      setSaving(false);
    }
  };

  const toggleCoreCard = (cardId) => {
    setForm((prev) => {
      const exists = prev.enabled_card_ids.includes(cardId);
      const next = exists
        ? prev.enabled_card_ids.filter((id) => id !== cardId)
        : [...prev.enabled_card_ids, cardId];
      return { ...prev, enabled_card_ids: next.length > 0 ? next : [cardId] };
    });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setCardForm((prev) => ({ ...prev, image_data: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCustomCard = async (e) => {
    e.preventDefault();
    if (!cardForm.label_en.trim()) return;
    setAddingCard(true);
    setErrorNotice('');
    try {
      await api.createCustomCard(activePatientId, cardForm);
      setCardForm({
        label_en: '',
        label_te: '',
        label_hi: '',
        category: 'custom',
        icon_name: 'Pill',
        image_data: '',
      });
      await onRefreshPatientData(activePatientId);
      setSavedNotice('Custom card added!');
      setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      setErrorNotice(err.message || 'Failed to create custom card.');
    } finally {
      setAddingCard(false);
    }
  };

  const handleDeleteCustomCard = async (cardId) => {
    setErrorNotice('');
    try {
      await api.deleteCustomCard(activePatientId, cardId);
      await onRefreshPatientData(activePatientId);
    } catch (err) {
      setErrorNotice(err.message || 'Failed to remove custom card.');
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.phone.trim()) return;
    setErrorNotice('');
    try {
      await api.addContact(activePatientId, contactForm);
      setContactForm({ name: '', relationship: '', phone: '', is_emergency: true });
      await onRefreshPatientData(activePatientId);
      setSavedNotice('Emergency contact added!');
      setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      setErrorNotice(err.message || 'Failed to add contact.');
    }
  };

  const handleDeleteContact = async (contactId) => {
    setErrorNotice('');
    try {
      await api.deleteContact(activePatientId, contactId);
      await onRefreshPatientData(activePatientId);
    } catch (err) {
      setErrorNotice(err.message || 'Failed to remove contact.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 pb-24 space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-emerald-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
            <UserCog className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Caregiver Setup & Personalization</h1>
            <p className="text-sm text-slate-500">
              Configure language, doctor connection, button size, contacts & custom picture cards
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {patientsList.length > 0 && (
            <select
              value={activePatientId}
              onChange={(e) => {
                setActivePatientId(e.target.value);
                onRefreshPatientData(e.target.value);
              }}
              className="px-3.5 py-2.5 rounded-2xl border border-slate-300 bg-white font-bold text-sm"
            >
              {patientsList.map((p) => (
                <option key={p.id} value={p.id}>
                  Patient: {p.full_name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onOpenPatientView}
            className="px-4 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-sm flex items-center gap-2 shadow"
          >
            <span>Launch Patient Mode</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 font-extrabold">
          {errorNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Patient Profile & Accessibility Config */}
        <form onSubmit={handleSaveProfile} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-teal-600" /> Patient Profile & Interface Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Patient Name</label>
              <input
                type="text"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Age</label>
              <input
                type="number"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Preferred Voice Language</label>
              <select
                value={form.preferred_language}
                onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold bg-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Connected Doctor</label>
              <select
                value={form.assigned_doctor_id}
                onChange={(e) => setForm({ ...form, assigned_doctor_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold bg-white"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.specialty})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Care Notes / Condition</label>
            <input
              type="text"
              value={form.condition_summary}
              onChange={(e) => setForm({ ...form, condition_summary: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Picture Button Size</label>
              <select
                value={form.button_size}
                onChange={(e) => setForm({ ...form, button_size: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold bg-white"
              >
                <option value="standard">Standard (Compact)</option>
                <option value="large">Large (Recommended)</option>
                <option value="xlarge">Extra Large (Motor Support)</option>
              </select>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.auto_audio}
                  onChange={(e) => setForm({ ...form, auto_audio: e.target.checked })}
                  className="w-4 h-4 accent-teal-600"
                />
                Enable Auto Audio Guidance
              </label>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.zero_literacy_default}
                  onChange={(e) => setForm({ ...form, zero_literacy_default: e.target.checked })}
                  className="w-4 h-4 accent-teal-600"
                />
                Default to Zero Literacy Mode
              </label>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.independent_mode_default}
                  onChange={(e) => setForm({ ...form, independent_mode_default: e.target.checked })}
                  className="w-4 h-4 accent-teal-600"
                />
                Default to Independent Mode (Alone at Home)
              </label>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.high_contrast}
                  onChange={(e) => setForm({ ...form, high_contrast: e.target.checked })}
                  className="w-4 h-4 accent-teal-600"
                />
                High Contrast Display
              </label>
            </div>
          </div>

          {/* Hands-Free Access & Inactivity Check-In Plan */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
              Independent Mode: Hands-Free Access & Inactivity Check-In Plan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Default Access Method</label>
                <select
                  value={form.access_method}
                  onChange={(e) => setForm({ ...form, access_method: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                >
                  <option value="touch">Touch / Tap</option>
                  <option value="switch">Accessible Switch Scanning</option>
                  <option value="head">Head Tracking (3D Pose)</option>
                  <option value="eye">Eye Tracking (Iris Gaze)</option>
                  <option value="combined">Combined Eye + Head Tracking</option>
                  <option value="voice">Voice Control (Optional)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Inactivity Check-In (minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={form.inactivity_checkin_minutes}
                  onChange={(e) => setForm({ ...form, inactivity_checkin_minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Switch Scan Speed (ms)</label>
                <input
                  type="number"
                  min={800}
                  max={6000}
                  step={200}
                  value={form.scan_interval_ms}
                  onChange={(e) => setForm({ ...form, scan_interval_ms: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Head / Eye Dwell Time (ms)</label>
                <input
                  type="number"
                  min={600}
                  max={4000}
                  step={200}
                  value={form.dwell_time_ms}
                  onChange={(e) => setForm({ ...form, dwell_time_ms: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Eye Tracking Sensitivity ({Number(form.eye_sensitivity || 3.8).toFixed(1)}x)
                </label>
                <input
                  type="range"
                  min={1.5}
                  max={6.0}
                  step={0.2}
                  value={form.eye_sensitivity}
                  onChange={(e) => setForm({ ...form, eye_sensitivity: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Head Tracking Sensitivity ({Number(form.head_sensitivity || 2.9).toFixed(1)}x)
                </label>
                <input
                  type="range"
                  min={1.5}
                  max={5.5}
                  step={0.2}
                  value={form.head_sensitivity}
                  onChange={(e) => setForm({ ...form, head_sensitivity: Number(e.target.value) })}
                  className="w-full accent-sky-600"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  If Check-In Unanswered (Non-Emergency Plan)
                </label>
                <select
                  value={form.escalation_plan}
                  onChange={(e) => setForm({ ...form, escalation_plan: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                >
                  <option value="prompt_only">Prompt Only (Do not notify externally)</option>
                  <option value="notify_caregiver">Send Check-In Notice to Caregiver</option>
                  <option value="notify_doctor_and_caregiver">Notify Caregiver & Doctor</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Wait Before Notice (seconds)</label>
                <input
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={form.escalation_wait_seconds}
                  onChange={(e) => setForm({ ...form, escalation_wait_seconds: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                />
              </div>
            </div>
          </div>

          {/* Toggle frequently used core buttons */}
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-2">
              Active Home Screen Pictures
            </label>
            <div className="flex flex-wrap gap-2">
              {CORE_CARDS.map((card) => {
                const enabled = form.enabled_card_ids.includes(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => toggleCoreCard(card.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                      enabled
                        ? 'bg-teal-600 text-white border-teal-700'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {card.en}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold flex items-center justify-center gap-2 shadow"
          >
            <Save className="w-5 h-5" />
            <span>{saving ? 'Saving...' : 'Save Patient Configuration'}</span>
          </button>
        </form>

        {/* Custom Vocabulary & Contacts Column */}
        <div className="space-y-6">
          {/* Custom Vocabulary Cards */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Plus className="w-5 h-5 text-teal-600" /> Custom Vocabulary & Picture Upload
            </h2>

            <form onSubmit={handleCreateCustomCard} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="English phrase (e.g., I want my medicine)"
                  value={cardForm.label_en}
                  onChange={(e) => setCardForm({ ...cardForm, label_en: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  required
                />
                <input
                  type="text"
                  placeholder="Telugu phrase (optional auto-translate)"
                  value={cardForm.label_te}
                  onChange={(e) => setCardForm({ ...cardForm, label_te: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <select
                  value={cardForm.icon_name}
                  onChange={(e) => setCardForm({ ...cardForm, icon_name: e.target.value })}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                >
                  <option value="Pill">Medicine Icon</option>
                  <option value="PhoneCall">Phone Call Icon</option>
                  <option value="Armchair">Sit / Chair Icon</option>
                  <option value="HeartPulse">Heart Icon</option>
                  <option value="Thermometer">Fever Icon</option>
                  <option value="MessageSquareHeart">Care Heart Icon</option>
                </select>

                <label className="px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{cardForm.image_data ? 'Photo Selected ✓' : 'Upload Photo'}</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>

                <button
                  type="submit"
                  disabled={addingCard}
                  className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm"
                >
                  {addingCard ? 'Adding...' : 'Add Card'}
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-56 overflow-y-auto pt-2">
              {customCards.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <PictureIllustration name={c.icon_name} imageData={c.image_data} className="w-11 h-11" />
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">{c.label_en}</div>
                      <div className="text-xs text-teal-700 font-semibold">{c.label_te}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomCard(c.id)}
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Family & Emergency Contacts */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Phone className="w-5 h-5 text-teal-600" /> Family & Emergency Contacts
            </h2>

            <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Name"
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                required
              />
              <input
                type="text"
                placeholder="Relation"
                value={contactForm.relationship}
                onChange={(e) => setContactForm({ ...contactForm, relationship: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                required
              />
              <input
                type="text"
                placeholder="Phone"
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                required
              />
              <button
                type="submit"
                className="py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-sm"
              >
                Add
              </button>
            </form>

            <div className="space-y-2">
              {contacts.map((cnt) => (
                <div
                  key={cnt.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">
                      {cnt.name}{' '}
                      <span className="text-xs font-semibold text-slate-500">({cnt.relationship})</span>
                    </div>
                    <div className="text-xs text-teal-700 font-bold">{cnt.phone}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {cnt.is_emergency && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-extrabold">
                        SOS Contact
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(cnt.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
