import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './services/api';
import { CORE_CARDS, LANGUAGES } from './data/communications';
import { speakText, stopSpeech, startSpeechRecognition, playChime } from './utils/speech';
import {
  cacheGet,
  cacheSet,
  clearOfflineQueue,
  enqueueOfflineMessage,
  getOfflineQueue,
  hydrateFromIndexedDB,
  removeFromOfflineQueue,
} from './utils/offlineStore';

import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { VideoCallModal } from './components/VideoCallModal';
import { AdaptiveAccessibilityEngine } from './engine/AdaptiveAccessibilityEngine';
import { InactivityCheckInModal } from './components/InactivityCheckInModal';

import { WelcomeScreen } from './pages/WelcomeScreen';
import { LanguageSelection } from './pages/LanguageSelection';
import { PatientOnboarding } from './pages/PatientOnboarding';
import { PatientHomeScreen } from './pages/PatientHomeScreen';
import { IndependentMode } from './pages/IndependentMode';
import { AccessibilityModeView } from './pages/AccessibilityModeView';
import { ZeroLiteracyMode } from './pages/ZeroLiteracyMode';
import { AIVisualGuidance } from './pages/AIVisualGuidance';
import { CommunicationCategories } from './pages/CommunicationCategories';
import { MessageConfirmation } from './pages/MessageConfirmation';
import { RemoteDoctorConnect } from './pages/RemoteDoctorConnect';
import { DoctorLogin } from './pages/DoctorLogin';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { CaregiverDashboard } from './pages/CaregiverDashboard';
import { EmergencyMode } from './pages/EmergencyMode';
import { MessageHistory } from './pages/MessageHistory';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [page, setPage] = useState('welcome');
  const [user, setUser] = useState(() => cacheGet('user', null));
  const [managedPatient, setManagedPatient] = useState(null);
  const [profile, setProfile] = useState(() => cacheGet('profile', null));
  const [assignedDoctor, setAssignedDoctor] = useState(() => cacheGet('assignedDoctor', null));
  const [doctors, setDoctors] = useState(() => cacheGet('doctors', []));
  const [patients, setPatients] = useState([]);
  const [contacts, setContacts] = useState(() => cacheGet('contacts', []));
  const [customCards, setCustomCards] = useState(() => cacheGet('customCards', []));
  const [messages, setMessages] = useState(() => cacheGet('messages', []));
  const [emergencies, setEmergencies] = useState([]);
  const [checkInAlerts, setCheckInAlerts] = useState([]);
  const [selectedCard, setSelectedCard] = useState(null);

  const [lang, setLang] = useState(() => cacheGet('lang', 'te'));
  const [speechRate, setSpeechRate] = useState(0.92);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [accessMethod, setAccessMethod] = useState('touch');
  const [combinedEyeWeight, setCombinedEyeWeight] = useState(0.55);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const lastActivityRef = useRef(Date.now());

  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const isOnline = browserOnline && !simulateOffline;
  const [offlineQueue, setOfflineQueue] = useState(() => getOfflineQueue());

  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');

  // WebSocket + WebRTC state
  const wsRef = useRef(null);
  const [latestWsEvent, setLatestWsEvent] = useState(null);
  const [videoCallState, setVideoCallState] = useState({
    isOpen: false,
    peerId: '',
    peerName: '',
    isInitiator: false,
    incomingOffer: null,
  });

  const showToast = useCallback((text) => {
    setToast(text);
    setTimeout(() => setToast(''), 3600);
  }, []);

  // Online / offline listeners
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadPatientData = useCallback(async (patientId) => {
    if (!patientId) return;
    try {
      const [bundle, cntRes, ccRes, msgRes, docRes] = await Promise.all([
        api.getPatientProfile(patientId),
        api.getContacts(patientId),
        api.getCustomCards(patientId),
        api.getMessages(patientId),
        api.listDoctors(),
      ]);
      setProfile(bundle.profile);
      setManagedPatient(bundle.user || null);
      setAssignedDoctor(bundle.assigned_doctor);
      setContacts(cntRes.contacts || []);
      setCustomCards(ccRes.cards || []);
      setMessages(msgRes.messages || []);
      setDoctors(docRes.doctors || []);
      if (bundle.user?.preferred_language) {
        setLang(bundle.user.preferred_language);
        cacheSet('lang', bundle.user.preferred_language);
      }
      if (bundle.profile?.access_method) {
        setAccessMethod(bundle.profile.access_method);
      }
      cacheSet('profile', bundle.profile);
      cacheSet('assignedDoctor', bundle.assigned_doctor);
      cacheSet('contacts', cntRes.contacts || []);
      cacheSet('customCards', ccRes.cards || []);
      cacheSet('messages', msgRes.messages || []);
      cacheSet('doctors', docRes.doctors || []);
      return bundle;
    } catch {
      return null;
    }
  }, []);

  const loadDoctorData = useCallback(async () => {
    try {
      const [patRes, emRes, ciRes] = await Promise.all([
        api.listPatients(),
        api.getActiveEmergencies(),
        api.getActiveCheckIns().catch(() => ({ checkins: [] })),
      ]);
      setPatients(patRes.patients || []);
      setEmergencies(emRes.emergencies || []);
      setCheckInAlerts(ciRes.checkins || []);
    } catch {
      // ignore
    }
  }, []);

  const loadCaregiverData = useCallback(async () => {
    try {
      const [patRes, docRes] = await Promise.all([api.listPatients(), api.listDoctors()]);
      setPatients(patRes.patients || []);
      setDoctors(docRes.doctors || []);
      const firstId = patRes.patients?.[0]?.id || 'pat-lakshmi';
      await loadPatientData(firstId);
    } catch {
      // ignore
    }
  }, [loadPatientData]);

  const resolveDefaultPatientPage = useCallback((prof) => {
    if (!prof) return 'patient-home';
    if (prof.independent_mode_default) return 'independent';
    if (prof.zero_literacy_default) return 'zero-literacy';
    if (prof.access_method === 'eye') return 'eye-tracking';
    if (prof.access_method === 'head') return 'head-tracking';
    if (prof.access_method === 'combined') return 'combined-tracking';
    if (prof.access_method === 'switch') return 'switch-scanning';
    if (prof.access_method === 'voice') return 'voice-control';
    return 'patient-home';
  }, []);

  // Restore existing session + IndexedDB offline queue on mount
  useEffect(() => {
    hydrateFromIndexedDB().then(() => setOfflineQueue(getOfflineQueue()));
    const token = getStoredToken();
    if (!token) return;
    api
      .me()
      .then(async (res) => {
        setUser(res.user);
        cacheSet('user', res.user);
        if (res.user.role === 'patient') {
          await loadPatientData(res.user.id);
          setPage(resolveDefaultPatientPage(res.profile));
        } else if (res.user.role === 'doctor') {
          await loadDoctorData();
          setPage('doctor-dashboard');
        } else if (res.user.role === 'caregiver') {
          await loadCaregiverData();
          setPage('caregiver-dashboard');
        }
      })
      .catch(() => {
        // Offline fallback: stay logged in with cached user if available
        if (user?.role === 'patient') {
          setPage('patient-home');
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // WebSocket real-time connection
  useEffect(() => {
    if (!user?.id || !isOnline) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }
    const token = getStoredToken();
    if (!token) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/${user.id}?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setLatestWsEvent({ ...data, _ts: Date.now() });

        if (data.type === 'new_message' && data.message) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === data.message.id)) return prev;
            const next = [...prev, data.message];
            cacheSet('messages', next);
            return next;
          });

          // If patient receives a reply from Doctor, speak it aloud in patient's preferred language!
          if (user.role === 'patient' && data.message.sender_role === 'doctor') {
            playChime('success');
            const localized =
              lang === 'te'
                ? data.message.text_te || data.message.text_en
                : lang === 'hi'
                ? data.message.text_hi || data.message.text_en
                : data.message.text_en;
            showToast(`Doctor replied: ${localized}`);
            speakText(localized, lang, { rate: speechRate });
          }

          // If doctor receives patient message, play notification chime & refresh
          if (user.role === 'doctor' && data.message.sender_role === 'patient') {
            playChime('confirm');
            showToast(`New message from ${data.message.sender_name || 'Patient'}`);
            api.updateMessageStatus(data.message.id, 'delivered').catch(() => {});
          }
        } else if (data.type === 'message_status' && data.message) {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.message.id ? data.message : m))
          );
        } else if (data.type === 'doctor_availability') {
          setAssignedDoctor((prev) =>
            prev && prev.id === data.doctor_id ? { ...prev, is_available: data.is_available } : prev
          );
        } else if (data.type === 'emergency_alert' && data.emergency) {
          if (user.role === 'doctor' || user.role === 'caregiver') {
            playChime('alert');
            setEmergencies((prev) => [data.emergency, ...prev]);
            showToast(`URGENT SOS: ${data.emergency.patient_name}`);
          }
        } else if (data.type === 'checkin_alert' && data.checkin) {
          if (user.role === 'doctor' || user.role === 'caregiver') {
            playChime('confirm');
            setCheckInAlerts((prev) => [data.checkin, ...prev]);
            showToast(`Check-In Notice: ${data.checkin.patient_name}`);
          }
        } else if (data.type === 'webrtc_signal') {
          if (data.signal_type === 'offer') {
            setVideoCallState({
              isOpen: true,
              peerId: data.from_id,
              peerName: user.role === 'patient' ? assignedDoctor?.full_name || 'Doctor' : 'Patient',
              isInitiator: false,
              incomingOffer: data.payload,
            });
          } else {
            window.dispatchEvent(new CustomEvent('speakeasy:webrtc_signal', { detail: data }));
          }
        }
      } catch {
        // ignore invalid frames
      }
    };

    const pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    return () => {
      clearInterval(pingTimer);
      ws.close();
    };
  }, [user, isOnline, lang, speechRate, assignedDoctor?.full_name, showToast]);

  const recordUserActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  // Track touch/click/key activity + monitor inactivity period for gentle check-in
  useEffect(() => {
    if (user?.role !== 'patient' || ['welcome', 'doctor-login', 'language'].includes(page)) {
      return;
    }
    const touchActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', touchActivity);
    window.addEventListener('keydown', touchActivity);

    const thresholdMs = (profile?.inactivity_checkin_minutes || 5) * 60 * 1000;
    const checker = setInterval(() => {
      if (!checkInOpen && Date.now() - lastActivityRef.current >= thresholdMs) {
        setCheckInOpen(true);
      }
    }, 5000);

    return () => {
      clearInterval(checker);
      window.removeEventListener('pointerdown', touchActivity);
      window.removeEventListener('keydown', touchActivity);
    };
  }, [user?.role, page, profile?.inactivity_checkin_minutes, checkInOpen]);

  // Sync offline queue automatically when back online
  const syncOfflineQueue = useCallback(async () => {
    const queue = getOfflineQueue();
    if (!queue.length || !isOnline) return;
    let syncedCount = 0;
    for (const item of queue) {
      try {
        const res = await api.sendMessage(item);
        removeFromOfflineQueue(item.client_offline_id);
        syncedCount += 1;
        if (res.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
          );
        }
      } catch {
        break;
      }
    }
    setOfflineQueue(getOfflineQueue());
    if (syncedCount > 0) {
      playChime('success');
      showToast(`Synced ${syncedCount} offline message(s) to doctor!`);
    }
  }, [isOnline, showToast]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && user) {
      syncOfflineQueue();
    }
  }, [isOnline, offlineQueue.length, user, syncOfflineQueue]);

  // Login Handlers
  const handleLogin = async (username, password, targetPageAfterLogin) => {
    setLoading(true);
    setAuthError('');
    try {
      const res = await api.login(username, password);
      setStoredToken(res.token);
      setUser(res.user);
      cacheSet('user', res.user);

      if (res.user.role === 'patient') {
        await loadPatientData(res.user.id);
        setPage(targetPageAfterLogin || resolveDefaultPatientPage(res.profile));
      } else if (res.user.role === 'doctor') {
        await loadDoctorData();
        setPage('doctor-dashboard');
      } else if (res.user.role === 'caregiver') {
        await loadCaregiverData();
        setPage(targetPageAfterLogin || 'caregiver-dashboard');
      }
    } catch (err) {
      setAuthError(err.message || 'Login failed. Check credentials and backend status.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    stopSpeech();
    setStoredToken('');
    setUser(null);
    setProfile(null);
    setMessages([]);
    setPage('welcome');
  };

  // Unified Cards List (Core + Custom)
  const combinedCards = useMemo(() => {
    const enabledIds = profile?.enabled_card_ids || [];
    const activeCore =
      enabledIds.length > 0
        ? CORE_CARDS.filter((c) => enabledIds.includes(c.id))
        : CORE_CARDS;

    const mappedCustom = (customCards || [])
      .filter((c) => c.is_active !== false)
      .map((c) => ({
        id: c.id,
        category: c.category || 'custom',
        icon_name: c.icon_name || 'MessageSquareHeart',
        image_data: c.image_data || '',
        bgClass: 'bg-teal-50 hover:bg-teal-100 border-teal-300',
        badgeClass: 'text-teal-950',
        en: c.label_en,
        te: c.label_te || c.label_en,
        hi: c.label_hi || c.label_en,
        speech: {
          en: c.speech_en || c.label_en,
          te: c.speech_te || c.label_te || c.label_en,
          hi: c.speech_hi || c.label_hi || c.label_en,
        },
      }));

    return [...activeCore, ...mappedCustom];
  }, [profile?.enabled_card_ids, customCards]);

  const activePatient = useMemo(
    () => (user?.role === 'patient' ? user : managedPatient || patients[0] || null),
    [user, managedPatient, patients]
  );

  // Send Card Message (with Offline Queue fallback)
  const sendCardMessage = async (card, target = 'doctor') => {
    const targetPatientId = activePatient?.id || 'pat-lakshmi';
    const payload = {
      patient_id: targetPatientId,
      doctor_id: assignedDoctor?.id || profile?.assigned_doctor_id || 'doc-rao',
      card_id: card.id,
      message_type: 'card',
      text_en: card.en,
      text_te: card.te,
      text_hi: card.hi,
      source_language: lang,
      client_offline_id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };

    if (!isOnline) {
      const queued = enqueueOfflineMessage(payload);
      setOfflineQueue(getOfflineQueue());
      showToast('Offline Mode: Message saved & will auto-send when back online.');
      return { offlineQueued: true, queued };
    }

    try {
      const res = await api.sendMessage(payload);
      setMessages((prev) => {
        const next = prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message];
        cacheSet('messages', next);
        return next;
      });
      showToast(
        target === 'caregiver'
          ? 'Caregiver & Doctor notified!'
          : 'Message sent to Doctor!'
      );
      return { offlineQueued: false, message: res.message };
    } catch {
      const queued = enqueueOfflineMessage(payload);
      setOfflineQueue(getOfflineQueue());
      showToast('Connection lost: Message saved to offline queue.');
      return { offlineQueued: true, queued };
    }
  };

  const handleSelectLanguage = async (newLang) => {
    setLang(newLang);
    cacheSet('lang', newLang);
    if (user?.role === 'patient' && isOnline) {
      try {
        await api.updatePatientProfile(user.id, { preferred_language: newLang });
      } catch {
        // ignore offline
      }
    }
  };

  const handleUpdateProfile = async (patientId, updates) => {
    const bundle = await api.updatePatientProfile(patientId, updates);
    if (user?.role === 'patient' || bundle.user?.id === profile?.user_id) {
      setProfile(bundle.profile);
      setManagedPatient(bundle.user || null);
      setAssignedDoctor(bundle.assigned_doctor);
      if (bundle.user?.preferred_language) {
        setLang(bundle.user.preferred_language);
        cacheSet('lang', bundle.user.preferred_language);
      }
      if (bundle.profile?.access_method) {
        setAccessMethod(bundle.profile.access_method);
      }
    }
    return bundle;
  };

  const handlePlayWelcome = () => {
    const meta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
    setIsSpeaking(true);
    speakText(meta.welcomeAudio, lang, {
      rate: speechRate,
      onEnd: () => setIsSpeaking(false),
    });
  };

  const handleRepeatAudio = () => {
    if (selectedCard) {
      const spoken = selectedCard.speech?.[lang] || selectedCard[lang] || selectedCard.en;
      setIsSpeaking(true);
      speakText(spoken, lang, { rate: speechRate, onEnd: () => setIsSpeaking(false) });
    } else {
      handlePlayWelcome();
    }
  };

  const handleVoiceSpeechInput = () => {
    startSpeechRecognition(
      lang,
      async (transcript) => {
        if (!transcript) return;
        const payload = {
          patient_id: activePatient?.id || 'pat-lakshmi',
          doctor_id: assignedDoctor?.id || 'doc-rao',
          message_type: 'text',
          text_en: lang === 'en' ? transcript : '',
          text_te: lang === 'te' ? transcript : '',
          text_hi: lang === 'hi' ? transcript : '',
          source_language: lang,
        };
        try {
          const res = await api.sendMessage(payload);
          setMessages((prev) => [...prev, res.message]);
          showToast('Spoken message sent!');
        } catch {
          enqueueOfflineMessage(payload);
          setOfflineQueue(getOfflineQueue());
          showToast('Offline: Spoken message queued locally.');
        }
      },
      (err) => showToast(err)
    );
  };

  const handleTriggerEmergency = async (payload) => {
    if (!isOnline) {
      enqueueOfflineMessage({
        patient_id: payload.patient_id,
        message_type: 'emergency',
        text_en: 'EMERGENCY ALERT: Patient needs urgent assistance!',
        text_te: 'అత్యవసర హెచ్చరిక: రోగికి తక్షణ సహాయం కావాలి!',
        text_hi: 'आपातकालीन अलर्ट: रोगी को तुरंत सहायता की आवश्यकता है!',
        source_language: lang,
      });
      setOfflineQueue(getOfflineQueue());
      return { offlineQueued: true, doctor_notified_realtime: false };
    }
    try {
      return await api.triggerEmergency(payload);
    } catch {
      return { offlineQueued: true, doctor_notified_realtime: false };
    }
  };

  const unreadDoctorCount = useMemo(
    () => messages.filter((m) => m.sender_role === 'doctor' && m.status !== 'reviewed').length,
    [messages]
  );

  const latestDoctorMessage = useMemo(() => {
    const docMsgs = messages.filter((m) => m.sender_role === 'doctor');
    return docMsgs.length ? docMsgs[docMsgs.length - 1] : null;
  }, [messages]);

  const handleCompleteOnboarding = async (form) => {
    setLoading(true);
    setAuthError('');
    try {
      const regRes = await api.register({
        username: form.username,
        password: form.password,
        full_name: form.full_name,
        role: 'patient',
        preferred_language: form.preferred_language,
        access_method: form.access_method,
        assigned_doctor_id: form.assigned_doctor_id,
        is_demo: false,
      });
      setStoredToken(regRes.token);
      setUser(regRes.user);
      cacheSet('user', regRes.user);

      await api.updatePatientProfile(regRes.user.id, {
        preferred_language: form.preferred_language,
        access_method: form.access_method,
        assigned_doctor_id: form.assigned_doctor_id,
        independent_mode_default: form.independent_mode_default,
        onboarding_completed: true,
      });

      if (form.emergency_contact_name.trim() && form.emergency_contact_phone.trim()) {
        await api.addContact(regRes.user.id, {
          name: form.emergency_contact_name.trim(),
          relationship: 'Emergency Contact',
          phone: form.emergency_contact_phone.trim(),
          is_emergency: true,
        });
      }

      const bundle = await loadPatientData(regRes.user.id);
      setAccessMethod(form.access_method);
      setPage(resolveDefaultPatientPage(bundle?.profile));
    } catch (err) {
      setAuthError(err.message || 'Onboarding failed.');
    } finally {
      setLoading(false);
    }
  };

  // Pages without TopBar
  if (page === 'welcome') {
    return (
      <WelcomeScreen
        loading={loading}
        error={authError}
        onQuickDemoLogin={(u, p, dest) => handleLogin(u, p, dest)}
        onPatientLogin={(u, p) => handleLogin(u, p)}
        onSelectLanguageFirst={() => handleLogin('patient1', 'patient123', 'language')}
        onOpenOnboarding={async () => {
          setAuthError('');
          if (!doctors.length) {
            const res = await api.listPublicDoctors().catch(() => ({ doctors: [] }));
            setDoctors(res.doctors || []);
          }
          setPage('onboarding');
        }}
        onOpenDoctorLogin={() => {
          setAuthError('');
          setPage('doctor-login');
        }}
      />
    );
  }

  if (page === 'onboarding') {
    return (
      <PatientOnboarding
        doctors={doctors}
        initialLang={lang}
        loading={loading}
        error={authError}
        onCompleteOnboarding={handleCompleteOnboarding}
        onCancel={() => {
          setAuthError('');
          setPage('welcome');
        }}
      />
    );
  }

  if (page === 'doctor-login') {
    return (
      <DoctorLogin
        loading={loading}
        error={authError}
        onLogin={(u, p) => handleLogin(u, p, 'doctor-dashboard')}
        onBack={() => {
          setAuthError('');
          setPage(user ? 'patient-home' : 'welcome');
        }}
      />
    );
  }

  return (
    <div
      className={`min-h-screen ${
        profile?.high_contrast ? 'high-contrast-mode' : 'bg-gradient-to-b from-sky-50 via-teal-50/40 to-white'
      }`}
    >
      <TopBar
        user={user}
        lang={lang}
        isOnline={isOnline}
        offlineQueueCount={offlineQueue.length}
        isSpeaking={isSpeaking}
        onPlayInstructions={handlePlayWelcome}
        onRepeatAudio={handleRepeatAudio}
        onStopAudio={() => {
          stopSpeech();
          setIsSpeaking(false);
        }}
        onOpenLanguage={() => setPage('language')}
        onOpenEmergency={() => setPage('emergency')}
        onOpenCaregiver={async () => {
          if (!doctors.length) {
            const res = await api.listDoctors().catch(() => ({ doctors: [] }));
            setDoctors(res.doctors || []);
          }
          setPage('caregiver-dashboard');
        }}
        onSyncOffline={syncOfflineQueue}
        onNavigate={setPage}
        onLogout={handleLogout}
        currentPage={page}
      />

      {(user?.role === 'patient' || (user?.role === 'caregiver' && page !== 'caregiver-dashboard')) && (
        <AdaptiveAccessibilityEngine
          accessMethod={accessMethod}
          currentPage={page}
          lang={lang}
          scanIntervalMs={profile?.scan_interval_ms || 2200}
          dwellTimeMs={profile?.dwell_time_ms || 1400}
          eyeSensitivity={profile?.eye_sensitivity || 3.8}
          headSensitivity={profile?.head_sensitivity || 2.9}
          combinedEyeWeight={combinedEyeWeight}
          onChangeAccessMethod={(method) => {
            setAccessMethod(method);
            recordUserActivity();
          }}
          onUserActivity={recordUserActivity}
          onOpenHelp={() => setPage('ai-guidance')}
        />
      )}

      {toast && (
        <div className="fixed top-20 right-4 z-40 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl text-sm font-bold border border-teal-400">
          {toast}
        </div>
      )}

      <main>
        {page === 'language' && (
          <LanguageSelection
            lang={lang}
            onSelectLanguage={handleSelectLanguage}
            onContinue={() =>
              setPage(
                profile?.independent_mode_default
                  ? 'independent'
                  : profile?.zero_literacy_default
                  ? 'zero-literacy'
                  : 'patient-home'
              )
            }
          />
        )}

        {page === 'independent' && (
          <IndependentMode
            patient={activePatient}
            cards={combinedCards}
            lang={lang}
            isOnline={isOnline}
            offlineQueueCount={offlineQueue.length}
            assignedDoctor={assignedDoctor}
            latestDoctorMessage={latestDoctorMessage}
            accessMethod={accessMethod}
            inactivityMinutes={profile?.inactivity_checkin_minutes || 5}
            onChangeAccessMethod={(method) => {
              setAccessMethod(method);
              recordUserActivity();
            }}
            onSendMessageToDoctor={(card, target) => sendCardMessage(card, target)}
            onOpenEmergency={() => setPage('emergency')}
            onStartVideoCall={() =>
              setVideoCallState({
                isOpen: true,
                peerId: assignedDoctor?.id || 'doc-rao',
                peerName: assignedDoctor?.full_name || 'Dr. Anand Rao',
                isInitiator: true,
                incomingOffer: null,
              })
            }
            onTriggerCheckInTest={() => setCheckInOpen(true)}
            onRecordActivity={recordUserActivity}
          />
        )}

        {page === 'patient-home' && (
          <PatientHomeScreen
            cards={combinedCards}
            lang={lang}
            buttonSize={profile?.button_size || 'large'}
            highContrast={Boolean(profile?.high_contrast)}
            assignedDoctor={assignedDoctor}
            onSelectCard={(card) => {
              setSelectedCard(card);
              setPage('confirm');
            }}
            onPlayWelcome={handlePlayWelcome}
            onOpenZeroLiteracy={() => setPage('zero-literacy')}
            onOpenDoctorConnect={() => setPage('doctor-connect')}
            onOpenEmergency={() => setPage('emergency')}
            onOpenAccessScreen={(screen, method) => {
              setAccessMethod(method);
              setPage(screen);
            }}
          />
        )}

        {['touch-mode', 'eye-tracking', 'head-tracking', 'combined-tracking', 'switch-scanning', 'voice-control'].includes(
          page
        ) && (
          <AccessibilityModeView
            screenId={page}
            cards={combinedCards}
            lang={lang}
            profile={profile}
            combinedEyeWeight={combinedEyeWeight}
            onChangeCombinedEyeWeight={setCombinedEyeWeight}
            onSelectCard={(card) => {
              setSelectedCard(card);
              setPage('confirm');
            }}
            onUpdateSettings={(updates) =>
              activePatient?.id && handleUpdateProfile(activePatient.id, updates)
            }
            onSwitchFallbackMode={(screen, method) => {
              setAccessMethod(method);
              setPage(screen);
            }}
            onOpenEmergency={() => setPage('emergency')}
            onBackHome={() => setPage('patient-home')}
          />
        )}

        {page === 'zero-literacy' && (
          <ZeroLiteracyMode
            cards={combinedCards}
            lang={lang}
            onSendCardToDoctor={(card) => sendCardMessage(card, 'doctor')}
            onExit={() => setPage('patient-home')}
          />
        )}

        {page === 'ai-guidance' && (
          <AIVisualGuidance
            lang={lang}
            onCompletePractice={() => setPage('patient-home')}
          />
        )}

        {page === 'categories' && (
          <CommunicationCategories
            cards={combinedCards}
            lang={lang}
            onSelectCard={(card) => {
              setSelectedCard(card);
              setPage('confirm');
            }}
          />
        )}

        {page === 'confirm' && (
          <MessageConfirmation
            card={selectedCard}
            lang={lang}
            isOnline={isOnline}
            assignedDoctor={assignedDoctor}
            onBack={() => setPage('patient-home')}
            onSendToDoctor={(card) => sendCardMessage(card, 'doctor')}
            onSendToCaregiver={(card) => sendCardMessage(card, 'caregiver')}
            onOpenDoctorChat={() => setPage('doctor-connect')}
          />
        )}

        {page === 'doctor-connect' && (
          <RemoteDoctorConnect
            patient={activePatient}
            assignedDoctor={assignedDoctor}
            messages={messages}
            offlineQueue={offlineQueue}
            lang={lang}
            isOnline={isOnline}
            onSendQuickCard={(card) => sendCardMessage(card, 'doctor')}
            onStartVideoCall={() =>
              setVideoCallState({
                isOpen: true,
                peerId: assignedDoctor?.id || 'doc-rao',
                peerName: assignedDoctor?.full_name || 'Dr. Anand Rao',
                isInitiator: true,
                incomingOffer: null,
              })
            }
            onBackToPictures={() => setPage('patient-home')}
            onVoiceSpeechInput={handleVoiceSpeechInput}
          />
        )}

        {page === 'doctor-dashboard' && user?.role === 'doctor' && (
          <DoctorDashboard
            doctor={user}
            patients={patients}
            emergencies={emergencies}
            checkInAlerts={checkInAlerts}
            onRefreshPatients={loadDoctorData}
            onToggleAvailability={async (avail) => {
              await api.updateDoctorAvailability(avail);
              setUser((prev) => ({ ...prev, is_available: avail }));
            }}
            onStartVideoCall={(p) =>
              setVideoCallState({
                isOpen: true,
                peerId: p.id,
                peerName: p.full_name,
                isInitiator: true,
                incomingOffer: null,
              })
            }
            onResolveEmergency={async (emId) => {
              await api.resolveEmergency(emId);
              setEmergencies((prev) => prev.filter((e) => e.id !== emId));
            }}
            onResolveCheckIn={async (ciId) => {
              await api.resolveCheckIn(ciId);
              setCheckInAlerts((prev) => prev.filter((c) => c.id !== ciId));
            }}
            latestWsEvent={latestWsEvent}
          />
        )}

        {page === 'caregiver-dashboard' && (
          <CaregiverDashboard
            currentUser={user}
            patientBundle={{ user: activePatient, profile }}
            doctors={doctors}
            contacts={contacts}
            customCards={customCards}
            onUpdateProfile={handleUpdateProfile}
            onRefreshPatientData={loadPatientData}
            onOpenPatientView={() => setPage('patient-home')}
          />
        )}

        {page === 'emergency' && (
          <EmergencyMode
            patient={activePatient}
            contacts={contacts}
            lang={lang}
            isOnline={isOnline}
            onTriggerEmergency={handleTriggerEmergency}
            onCancel={() => setPage('patient-home')}
          />
        )}

        {page === 'history' && (
          <MessageHistory
            messages={messages}
            offlineQueue={offlineQueue}
            lang={lang}
            isOnline={isOnline}
            onSyncOffline={syncOfflineQueue}
          />
        )}

        {page === 'settings' && (
          <SettingsPage
            user={activePatient || user}
            profile={profile}
            lang={lang}
            isOnline={isOnline}
            simulateOffline={simulateOffline}
            offlineQueueCount={offlineQueue.length}
            speechRate={speechRate}
            accessMethod={accessMethod}
            onChangeAccessMethod={(method) => {
              setAccessMethod(method);
              recordUserActivity();
            }}
            onTriggerCheckInTest={() => setCheckInOpen(true)}
            onChangeSpeechRate={setSpeechRate}
            onToggleSimulateOffline={setSimulateOffline}
            onClearOfflineQueue={() => {
              clearOfflineQueue();
              setOfflineQueue([]);
            }}
            onUpdateProfile={handleUpdateProfile}
            onOpenLanguage={() => setPage('language')}
            onOpenCaregiver={async () => {
              if (!doctors.length) {
                const res = await api.listDoctors().catch(() => ({ doctors: [] }));
                setDoctors(res.doctors || []);
              }
              setPage('caregiver-dashboard');
            }}
            onOpenDoctorLogin={() => setPage('doctor-login')}
            onLogout={handleLogout}
          />
        )}
      </main>

      <InactivityCheckInModal
        isOpen={checkInOpen && user?.role === 'patient'}
        lang={lang}
        escalationPlan={profile?.escalation_plan || 'notify_caregiver'}
        escalationWaitSeconds={profile?.escalation_wait_seconds || 60}
        onRespondOk={async () => {
          setCheckInOpen(false);
          recordUserActivity();
          if (isOnline && user?.id) {
            await api
              .recordCheckIn({
                patient_id: user.id,
                status: 'ok',
                response_method: accessMethod,
                note: 'Patient responded I AM OKAY',
              })
              .catch(() => {});
          }
        }}
        onRespondNeedsHelp={async () => {
          setCheckInOpen(false);
          recordUserActivity();
          if (isOnline && user?.id) {
            await api
              .recordCheckIn({
                patient_id: user.id,
                status: 'needs_help',
                response_method: accessMethod,
                note: 'Patient requested assistance during inactivity check-in',
              })
              .catch(() => {});
          }
          setPage('independent');
        }}
        onEscalateTimeout={async () => {
          if (isOnline && user?.id) {
            await api
              .recordCheckIn({
                patient_id: user.id,
                status: 'escalated_checkin',
                response_method: 'none',
                note: `No check-in response after ${profile?.escalation_wait_seconds || 60}s (non-emergency check-in notice)`,
              })
              .catch(() => {});
          }
        }}
      />

      {(user?.role === 'patient' || (user?.role === 'caregiver' && page !== 'caregiver-dashboard')) &&
        !['welcome', 'onboarding', 'doctor-login', 'language'].includes(page) && (
          <BottomNav
            currentPage={page}
            onNavigate={setPage}
            lang={lang}
            unreadDoctorCount={unreadDoctorCount}
          />
        )}

      <VideoCallModal
        isOpen={videoCallState.isOpen}
        peerId={videoCallState.peerId}
        peerName={videoCallState.peerName}
        isInitiator={videoCallState.isInitiator}
        incomingOffer={videoCallState.incomingOffer}
        wsRef={wsRef}
        onFallbackToChat={() => setPage(user?.role === 'doctor' ? 'doctor-dashboard' : 'doctor-connect')}
        onClose={() =>
          setVideoCallState({
            isOpen: false,
            peerId: '',
            peerName: '',
            isInitiator: false,
            incomingOffer: null,
          })
        }
      />
    </div>
  );
}
