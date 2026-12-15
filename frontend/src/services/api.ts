import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8080/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  try {
    const saved = localStorage.getItem('procurehub_user');
    if (saved) {
      const user = JSON.parse(saved);
      if (user?.maNguoiDung != null) {
        config.headers['X-User-Id'] = String(user.maNguoiDung);
      }
    }
  } catch {
    // Ignore malformed localStorage payload
  }
  return config;
});

export default api;
