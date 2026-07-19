import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        const response = await axios.post(`${API_BASE_URL}/auth/staff/refresh`, {
          refreshToken,
        });

        const { accessToken } = response.data.data;
        localStorage.setItem('accessToken', accessToken);

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// Staff Authentication & Attendance API
export const staffAuthAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/staff/login', { email, password }),
  getProfile: () => api.get('/auth/staff/profile'),
  registerStaff: (data: { email: string; password: string; full_name: string; role: string; phone?: string }) =>
    api.post('/auth/staff/register', data),
  clockIn: () => api.post('/auth/staff/attendance/clock-in'),
  clockOut: () => api.post('/auth/staff/attendance/clock-out'),
  getAttendanceStatus: () => api.get('/auth/staff/attendance/status'),
  resetPassword: (staffId: string, newPassword: string) =>
    api.post('/auth/staff/reset-password', { staffId, newPassword }),
};

// Admin Dashboard API
export const adminAPI = {
  // Dashboard & Analytics
  getDashboardStats: () => api.get('/admin/dashboard/stats'),
  getRevenueTrend: () => api.get('/admin/dashboard/revenue-trend'),
  getWeeklyOrders: () => api.get('/admin/dashboard/weekly-orders'),
  
  // Orders Management
  getAllOrders: (params?: { status?: string; channel?: string; date?: string; page?: number; limit?: number }) =>
    api.get('/admin/orders', { params }),
  updateOrderStatus: (id: string, data: { status?: string; payment_status?: string; discount_percent?: number }) =>
    api.patch(`/admin/orders/${id}/status`, data),
  
  // Bulk Orders
  createBulkOrder: (data: {
    customer_id?: string;
    customer_name: string;
    customer_mobile: string;
    customer_email: string;
    delivery_address: string;
    delivery_date: string;
    delivery_time: string;
    items: Array<{
      menu_item_id: string;
      item_name: string;
      quantity: number;
      unit_price: number;
    }>;
    special_instructions?: string;
    corporate_name: string;
  }) => api.post('/admin/orders/bulk', data),
  
  // Customer Management
  getAllCustomers: (params?: { search?: string; page?: number; limit?: number }) =>
    api.get('/admin/customers', { params }),
  
  // Reservations Management
  getAllReservations: (params?: { status?: string; date?: string; page?: number; limit?: number }) =>
    api.get('/admin/reservations', { params }),
  
  // Session Management
  getActiveSessions: () => api.get('/admin/sessions/active'),
  getSessionDetails: (sessionCode: string) => api.get(`/admin/sessions/${sessionCode}`),
  endSession: (sessionCode: string) => api.post(`/admin/sessions/${sessionCode}/end`),
  endAllSessions: () => api.post('/admin/sessions/end-all'),
  
  // Tables
  getTables: () => api.get('/tables'),
  
  // Queue/Waitlist
  getWaitlist: () => api.get('/queue/list'),
  
  // Entrance QR
  getEntranceQR: (lobbyUrl?: string) => api.get('/admin/entrance-qr', { params: { lobbyUrl } }),

  // Staff Management
  getAllStaff: () => api.get('/staff'),
  deleteStaff: (id: string) => api.delete(`/staff/${id}`),
  pingStaff: (data: { role: string; message: string }) => api.post('/admin/ping-staff', data),

  // Complaints Management
  getPendingComplaints: () => api.get('/complaints/admin'),
  getComplaintDetails: (id: string) => api.get(`/complaints/${id}`),
  updateComplaintStatus: (id: string, data: { status?: string; resolution_notes?: string; compensation_offered?: string; compensation_amount?: number; assigned_to?: string }) =>
    api.patch(`/complaints/${id}`, data),

  // Waiter Pickup Tasks
  getWaiterPickupTasks: () => api.get('/admin/waiter/pickup-tasks'),
  updateWaiterPickupTask: (taskId: string, data: { status: 'pending' | 'completed' }) =>
    api.patch(`/admin/waiter/pickup-tasks/${taskId}`, data),
};

// Menu API
export const menuAPI = {
  getItems: (params?: { category?: string; search?: string }) =>
    api.get('/menu/items', { params }),
  getCategories: () => api.get('/menu/categories'),
  createItem: (data: {
    name: string;
    description?: string;
    price: number;
    category_id: string;
    image_url?: string;
    is_available?: boolean;
    is_veg?: boolean;
    preparation_time?: number;
    item_code?: string;
  }) => api.post('/menu/items', data),
  updateItem: (id: string, data: {
    name: string;
    description?: string;
    price: number;
    category_id: string;
    image_url?: string;
    is_available?: boolean;
    is_veg?: boolean;
    preparation_time?: number;
    item_code?: string;
  }) => api.put(`/menu/items/${id}`, data),
  deleteItem: (id: string) => api.delete(`/menu/items/${id}`),
};

 