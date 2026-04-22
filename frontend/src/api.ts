import { API_BASE } from './theme';
import { authStore } from './authStore';

async function request(path: string, opts: RequestInit = {}) {
  const token = await authStore.getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || `خطأ ${res.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data;
}

export const api = {
  sendOtp: (phone: string) => request('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }) }),
  verifyOtp: (phone: string, otp: string) => request('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone, otp }) }),
  me: () => request('/auth/me'),
  updateProfile: (data: { name: string; car_model: string; car_plate: string }) =>
    request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),

  listRides: () => request('/rides'),
  createRide: (data: any) => request('/rides', { method: 'POST', body: JSON.stringify(data) }),
  myRides: () => request('/rides/my'),
  bookedRides: () => request('/rides/booked'),
  bookRide: (id: string) => request(`/rides/${id}/book`, { method: 'POST' }),
  deleteRide: (id: string) => request(`/rides/${id}`, { method: 'DELETE' }),

  listMessages: () => request('/chat/messages'),
  sendMessage: (text: string) => request('/chat/messages', { method: 'POST', body: JSON.stringify({ text }) }),
};
