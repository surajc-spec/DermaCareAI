import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dermacare_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('dermacare_token');
      localStorage.removeItem('dermacare_doctor');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (data) => api.post('/auth/register', data),
  getMe: () => api.get('/auth/me'),
};

export const patientApi = {
  getAll: (search = '') => api.get(`/patients${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  getById: (id) => api.get(`/patients/${id}`),
  create: (data) => api.post('/patients', data),
  update: (id, data) => api.put(`/patients/${id}`, data),
  delete: (id) => api.delete(`/patients/${id}`),
};

export const visitApi = {
  getByPatient: (patientId) => api.get(`/visits/patient/${patientId}`),
  getById: (id) => api.get(`/visits/${id}`),
  create: (data) => api.post('/visits', data),
  uploadImage: (id, formData) => api.post(`/visits/${id}/upload-image`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  analyze: (id, formData) => api.post(`/visits/${id}/analyze`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  generateAiReport: (id) => api.post(`/visits/${id}/generate-ai-summary`),
  generatePdf: (id) => api.post(`/visits/${id}/generate-pdf`),
  update: (id, data) => api.put(`/visits/${id}`, data),
};

export default api;
