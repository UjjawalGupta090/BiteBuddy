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
        const userType = localStorage.getItem('userType') || 'customer';
        const refreshEndpoint = userType === 'customer'
          ? '/auth/customer/refresh'
          : '/auth/staff/refresh';
        
        const response = await axios.post(`${API_BASE_URL}${refreshEndpoint}`, {
          refreshToken,
        });

        const { accessToken } = response.data.data;
        localStorage.setItem('accessToken', accessToken);

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('userType');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// Customer Authentication & Address API
export const customerAuthAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/customer/login', { email, password }),
  register: (data: { email: string; password: string; full_name: string; mobile?: string }) =>
    api.post('/auth/customer/register', data),
  getProfile: () => api.get('/auth/customer/profile'),
  updateProfile: (data: Partial<{ full_name: string; mobile: string; date_of_birth: string; city: string; state: string; postal_code: string; preferred_cuisine: string }>) =>
    api.put('/auth/customer/profile', data),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/customer/change-password', { currentPassword, newPassword }),
  
  // Addresses
  getAddresses: () => api.get('/auth/customer/addresses'),
  addAddress: (data: { address_type: 'home' | 'work' | 'other'; address_line1: string; address_line2?: string; city: string; state?: string; postal_code: string; latitude?: number; longitude?: number; is_default?: boolean }) =>
    api.post('/auth/customer/addresses', data),
  updateAddress: (id: string, data: Partial<{ address_type: 'home' | 'work' | 'other'; address_line1: string; address_line2?: string; city: string; state?: string; postal_code: string; latitude?: number; longitude?: number; is_default?: boolean }>) =>
    api.put(`/auth/customer/addresses/${id}`, data),
  deleteAddress: (id: string) =>
    api.delete(`/auth/customer/addresses/${id}`),
};

// Staff Authentication API
export const staffAuthAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/staff/login', { email, password }),
  register: (data: { email: string; password: string; full_name: string; role?: string; phone?: string }) =>
    api.post('/auth/staff/register', data),
  getProfile: () => api.get('/auth/staff/profile'),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/staff/change-password', { currentPassword, newPassword }),
};

// Legacy auth API (deprecated - use customerAuthAPI or staffAuthAPI instead)
export const authAPI = {
  login: (email: string, password: string) =>
    customerAuthAPI.login(email, password),
  register: (data: { email: string; password: string; full_name: string; role?: string }) =>
    customerAuthAPI.register(data),
  getProfile: () => customerAuthAPI.getProfile(),
  changePassword: (currentPassword: string, newPassword: string) =>
    customerAuthAPI.changePassword(currentPassword, newPassword),
};

export const menuAPI = {
  getCategories: () => api.get('/menu/categories'),
  getItems: (params?: { category?: string; search?: string }) =>
    api.get('/menu/items', { params }),
  getItem: (id: string) => api.get(`/menu/items/${id}`),
};

export const orderAPI = {
  getOrders: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get('/orders', { params }),
  getOrder: (id: string) => api.get(`/orders/${id}`),
  createOrder: (data: {
    customer_id?: string;
    table_id?: string;
    order_type: 'dine_in' | 'delivery' | 'takeaway' | 'pickup' | 'pre_order';
    channel?: string;
    items: Array<{ menu_item_id: string; item_name?: string; name?: string; quantity: number; unit_price: number; chef_note?: string; notes?: string }>;
    chef_note?: string;
    session_id?: string;
    member_id?: string;
    is_session_order?: boolean;
    delivery_address?: any;
    delivery_instructions?: string;
    delivery_charge?: number;
  }) => api.post('/orders', data),
  updateStatus: (id: string, status: string) =>
    api.patch(`/orders/${id}/status`, { status }),
  payOrder: (id: string, data: { method: string; reference_id?: string }) =>
    api.post(`/orders/${id}/payment`, data),
  addInstantAddon: (id: string, data: { items: Array<{ menu_item_id: string; item_name?: string; name?: string; quantity: number; unit_price: number; chef_note?: string }> }) =>
    api.post(`/orders/${id}/instant-addons`, data),
};

export const reservationAPI = {
  getReservations: () =>
    api.get('/reservations'),
  getReservation: (id: string) => api.get(`/reservations/${id}`),
  getAvailability: (params: { branch_id: string; date: string; time: string; party_size: number }) =>
    api.get('/reservations/availability', { params }),
  getAvailableSlots: (params: { branch_id: string; date: string; party_size: number }) =>
    api.get('/reservations/slots', { params }),
  createReservation: (data: {
    branch_id: string;
    date: string;
    time: string;
    party_size: number;
    table_preference?: string;
    special_occasion?: string;
    special_requests?: string;
    online_preferences?: any;
  }) => api.post('/reservations', data),
  updateReservation: (id: string, data: Partial<{
    date: string;
    time: string;
    party_size: number;
    table_preference: string;
    special_occasion: string;
    special_requests: string;
    online_preferences: any;
  }>) => api.patch(`/reservations/${id}`, data),
  cancelReservation: (id: string, reason?: string) =>
    api.delete(`/reservations/${id}`, { data: { reason } }),
};

export const customerAPI = {
  getProfile: () => api.get('/customers/profile'),
  updateProfile: (data: Partial<{ full_name: string; email: string; mobile: string }>) =>
    api.put('/customers/profile', data),
};

export const reviewAPI = {
  submitReview: (data: {
    order_id: string;
    customer_id?: string;
    overall_stars: number;
    food_stars: number;
    service_stars: number;
    delivery_rating?: number;
    comment?: string;
    photo_urls?: string[];
    is_anonymous?: boolean;
    item_reviews?: Array<{ menu_item_id: string; stars: number; comment?: string }>;
  }) => api.post('/reviews', data),
  getReviewForOrder: (orderId: string) =>
    api.get(`/reviews/order/${orderId}`),
  validateReviewToken: (token: string) =>
    api.get(`/reviews/link/${token}`),
};

export const complaintAPI = {
  createComplaint: (data: {
    order_id?: string;
    reservation_id?: string;
    complaint_type: string;
    subject: string;
    description: string;
    photo_urls?: string[];
    video_urls?: string[];
    guest_name?: string;
    session_code?: string;
  }) => api.post('/complaints', data),
  getComplaints: () =>
    api.get('/complaints'),
  getComplaint: (id: string) =>
    api.get(`/complaints/${id}`),
  updateComplaintStatus: (id: string, data: {
    status: string;
    resolution_notes?: string;
    compensation_offered?: string;
    compensation_amount?: number;
  }) => api.patch(`/complaints/${id}`, data),
  getPendingComplaints: () =>
    api.get('/complaints/admin'),
};

export const sessionAPI = {
  createSession: (data: { tableNumber: number; phoneNumber: string; guestName?: string; partySize?: number; isHold?: boolean }) =>
    api.post('/sessions/create', data),
  confirmSession: (sessionCode: string) =>
    api.put(`/sessions/${sessionCode}/confirm`),
  cancelSessionHold: (sessionCode: string) =>
    api.put(`/sessions/${sessionCode}/cancel-hold`),
  getSession: (sessionCode: string) =>
    api.get(`/sessions/${sessionCode}`),
  joinSession: (sessionCode: string, memberName: string) =>
    api.post(`/sessions/${sessionCode}/join`, { memberName }),
  getSessionMembers: (sessionCode: string) =>
    api.get(`/sessions/${sessionCode}/members`),
  completeSession: (sessionCode: string) =>
    api.put(`/sessions/${sessionCode}/complete`),
  getRestaurantTables: () =>
    api.get('/tables'),
  updateMemberCart: (sessionCode: string, memberId: string, cartItems: any[]) =>
    api.put(`/sessions/${sessionCode}/members/${memberId}/cart`, { cartItems }),
  getNetworkIp: () =>
    api.get('/network-ip'),
  ringBell: (sessionCode: string, memberId?: string) =>
    api.post(`/sessions/${sessionCode}/ring-bell`, { memberId }),
};

export const queueAPI = {
  join: (data: { phoneNumber: string; guestName: string; partySize: number; preferredTableNumber?: string | number; diningMode?: string }) =>
    api.post('/queue/join', data),
  getStatus: (queueId: string) =>
    api.get(`/queue/status/${queueId}`),
  cancel: (queueId: string) =>
    api.put(`/queue/cancel/${queueId}`),
  getList: () =>
    api.get('/queue/list'),
  seat: (queueId: string, tableNumber: number) =>
    api.put(`/queue/seat/${queueId}`, { tableNumber }),
};

export const adminAPI = {
  getEntranceQR: (lobbyUrl?: string) => api.get('/admin/entrance-qr', { params: { lobbyUrl } }),
  getDashboard: () => api.get('/admin/dashboard'),
  getWaitlist: () => api.get('/queue/list'),
};

 

