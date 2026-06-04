const API_BASE = 'https://smart-ledger-app.onrender.com/api';

const request = (url: string, options: any = {}): Promise<any> => {
  const token = Taro.getStorageSync('token');
  const { data, ...rest } = options;
  
  return new Promise((resolve, reject) => {
    Taro.request({
      url: `${API_BASE}${url}`,
      data,
      method: rest.method || 'GET',
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...rest,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(res.data);
        }
      },
      fail(err) {
        reject(err);
      },
    });
  });
};

// Auth
export const auth = {
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', data: { email, password } }),
  register: (username: string, email: string, password: string) =>
    request('/auth/register', { method: 'POST', data: { username, email, password } }),
};

// Records
export const records = {
  list: (params?: any) => request('/records', { data: params }),
  create: (data: any) => request('/records', { method: 'POST', data }),
  update: (id: string, data: any) => request(`/records/${id}`, { method: 'PUT', data }),
  delete: (id: string) => request(`/records/${id}`, { method: 'DELETE' }),
};

// Categories
export const categories = {
  list: () => request('/categories'),
  create: (data: any) => request('/categories', { method: 'POST', data }),
  update: (id: string, data: any) => request(`/categories/${id}`, { method: 'PUT', data }),
  delete: (id: string) => request(`/categories/${id}`, { method: 'DELETE' }),
};

// Stats
export const stats = {
  overview: (params?: any) => request('/stats/overview', { data: params }),
  monthly: (year: number, month: number) => request(`/stats/monthly/${year}/${month}`),
  budgets: () => request('/stats/budgets'),
  updateBudget: (data: any) => request('/stats/budgets', { method: 'PUT', data }),
};

import Taro from '@tarojs/taro';
export default { auth, records, categories, stats };
