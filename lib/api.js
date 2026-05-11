import axios from 'axios';

let apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api';

if (typeof window !== 'undefined') {
  if (apiBaseUrl.includes('localhost') && window.location.hostname !== 'localhost') {
    apiBaseUrl = apiBaseUrl.replace('localhost', window.location.hostname);
  }
}

const API = axios.create({
  baseURL: apiBaseUrl,
  timeout: 15000,
});

// Auto-attach token
API.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('erf_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth
export const authAPI = {
  register: (data) => API.post('/auth/register', data),
  login: (data) => API.post('/auth/login', data),
  googleLogin: (data) => API.post('/auth/google-login', data),
  getMe: () => API.get('/auth/me'),
};

// Rescue Requests
export const requestAPI = {
  create: (data) => API.post('/requests', data),
  getMyRequests: () => API.get('/requests/my'),
  getRequest: (id) => API.get(`/requests/${id}`),
  getPending: () => API.get('/requests/pending'),
  respond: (id) => API.patch(`/requests/${id}/respond`),       // ERF expresses interest
  confirmERF: (id, erfId) => API.patch(`/requests/${id}/confirm/${erfId}`), // User confirms ERF
  accept: (id) => API.patch(`/requests/${id}/accept`),          // legacy
  updateStatus: (id, data) => API.patch(`/requests/${id}/status`, data),
};

// ERF
export const erfAPI = {
  getActiveRequest: () => API.get('/erf/active-request'),
  toggleAvailability: (isAvailable) => API.patch('/erf/availability', { isAvailable }),
  getHistory: () => API.get('/erf/history'),
  updateLocation: (lat, lng) => API.patch('/erf/location', { lat, lng }),
  getAllLocations: () => API.get('/erf/all-locations'),
};

// Admin
export const adminAPI = {
  getStats: () => API.get('/admin/stats'),
  getAllUsers: (role) => API.get('/admin/users', { params: { role } }),
  createERFUser: (data) => API.post('/admin/erf-users', data),
  updateUser: (id, data) => API.patch(`/admin/users/${id}`, data),
  getLiveLocations: () => API.get('/admin/live-locations'),
  getAllRequests: (params) => API.get('/admin/requests', { params }),
  getMapData: () => API.get('/admin/map-data'),
};

export default API;
