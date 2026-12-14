// Funzioni per chiamare le API del backend e salvare il token di sessione

const API_BASE = '/api';
const TOKEN_STORAGE_KEY = 'evigdog_session_token';

function getActiveToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch (_e) {
    return null;
  }
}

function setActiveToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch (_e) {}
}

// Esegue una fetch verso /api allegando in automatico il token se siamo loggati
async function apiRequest(endpoint, options = {}) {
  const token = getActiveToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Errore HTTP ${response.status}`);
  }
  return data;
}

window.EvigApi = {
  getHealth: () => apiRequest('/health'),
  getStatus: () => apiRequest('/status'),
  getProjects: (category) => {
    const query =
      category && category !== 'Tutti' ? `?category=${encodeURIComponent(category)}` : '';
    return apiRequest(`/projects${query}`);
  },
  getServices: () => apiRequest('/services'),
  getTeam: () => apiRequest('/team'),
  getFaqs: () => apiRequest('/faqs'),
  submitContact: (payload) =>
    apiRequest('/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitNewsletter: (email, source = 'Footer CTA') =>
    apiRequest('/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email, source }),
    }),

  getActiveToken,
  setActiveToken,
  login: async (username, password) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (res.token) {
      setActiveToken(res.token);
    }
    return res;
  },
  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch (_e) {}
    setActiveToken(null);
  },
  getMe: () => apiRequest('/auth/me'),
  updateProfile: (profileData) =>
    apiRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    }),

  getUsers: () => apiRequest('/admin/users'),
  createUser: (userData) =>
    apiRequest('/admin/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    }),
  deleteUser: (id) =>
    apiRequest(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  setMaintenanceStatus: (maintenanceMode) =>
    apiRequest('/status', {
      method: 'POST',
      body: JSON.stringify({ maintenanceMode }),
    }),
  getContacts: (status) => {
    const query = status && status !== 'tutti' ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest(`/contacts${query}`);
  },
  updateContactStatus: (id, status) =>
    apiRequest(`/contacts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteContact: (id) =>
    apiRequest(`/contacts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getNewsletterLeads: () => apiRequest('/newsletter'),
  deleteNewsletterLead: (id) =>
    apiRequest(`/newsletter/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
