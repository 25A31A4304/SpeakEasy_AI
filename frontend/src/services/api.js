const TOKEN_KEY = 'speakeasy_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore
    }
    const error = new Error(detail);
    error.status = res.status;
    throw error;
  }

  return res.json();
}

export const api = {
  health: () => apiRequest('/api/health'),
  login: (username, password) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (payload) =>
    apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => apiRequest('/api/auth/me'),
  listPublicDoctors: () => apiRequest('/api/doctors/public'),
  listDoctors: () => apiRequest('/api/doctors'),
  updateDoctorAvailability: (is_available) =>
    apiRequest('/api/doctors/availability', {
      method: 'PUT',
      body: JSON.stringify({ is_available }),
    }),
  listPatients: () => apiRequest('/api/patients'),
  getPatientProfile: (patientId) => apiRequest(`/api/patients/${patientId}/profile`),
  updatePatientProfile: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/profile`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getContacts: (patientId) => apiRequest(`/api/patients/${patientId}/contacts`),
  addContact: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/contacts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteContact: (patientId, contactId) =>
    apiRequest(`/api/patients/${patientId}/contacts/${contactId}`, {
      method: 'DELETE',
    }),
  getCustomCards: (patientId) => apiRequest(`/api/patients/${patientId}/custom-cards`),
  createCustomCard: (patientId, payload) =>
    apiRequest(`/api/patients/${patientId}/custom-cards`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCustomCard: (patientId, cardId) =>
    apiRequest(`/api/patients/${patientId}/custom-cards/${cardId}`, {
      method: 'DELETE',
    }),
  getMessages: (patientId) => apiRequest(`/api/messages/${patientId}`),
  sendMessage: (payload) =>
    apiRequest('/api/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMessageStatus: (messageId, status) =>
    apiRequest(`/api/messages/${messageId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  triggerEmergency: (payload) =>
    apiRequest('/api/emergencies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getActiveEmergencies: () => apiRequest('/api/emergencies/active'),
  resolveEmergency: (emergencyId) =>
    apiRequest(`/api/emergencies/${emergencyId}/resolve`, {
      method: 'PATCH',
    }),
  recordCheckIn: (payload) =>
    apiRequest('/api/checkins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getActiveCheckIns: () => apiRequest('/api/checkins/active/alerts'),
  resolveCheckIn: (checkinId) =>
    apiRequest(`/api/checkins/${checkinId}/resolve`, {
      method: 'PATCH',
    }),
  getPatientCheckIns: (patientId) => apiRequest(`/api/checkins/${patientId}`),
  translate: (text, source_lang = 'en') =>
    apiRequest('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ text, source_lang }),
    }),
};
