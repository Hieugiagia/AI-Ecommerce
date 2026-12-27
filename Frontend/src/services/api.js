/**
 * API Client Configuration
 * Cấu hình đường dẫn kết nối Backend API chuẩn RESTful
 */

export const API_BASE_URL = import.meta.env?.VITE_API_URL || '/api';

const refreshing = new Map();
const accessToken = () => localStorage.getItem('auth_token') || localStorage.getItem('accessToken');

function checkSession(refreshToken) {
  if (localStorage.getItem('refresh_token') !== refreshToken) {
    throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang.');
  }
}

async function refreshSession(refreshToken) {
  const response = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  const data = await response.json().catch(() => null);
  // A response arriving after logout/account switch must not change the new session.
  checkSession(refreshToken);
  if (!response.ok) {
    if ([400, 401, 403].includes(response.status)) {
      for (const key of ['auth_token', 'accessToken', 'refresh_token', 'ai_ecommerce_user']) {
        localStorage.removeItem(key);
      }
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    throw Object.assign(new Error(data?.message || 'Chưa thể làm mới phiên đăng nhập.'), { status: response.status });
  }
  const token = data?.accessToken || data?.token;
  if (!token || typeof token !== 'string') throw new Error('Chưa nhận được phiên đăng nhập hợp lệ.');
  localStorage.setItem('auth_token', token);
  localStorage.setItem('accessToken', token);
  if (data.refreshToken) localStorage.setItem('refresh_token', data.refreshToken);
  return token;
}

/**
 * Hàm gọi API tổng quát (Fetch Wrapper)
 * - Tự động đính kèm Token xác thực Bearer nếu người dùng đã đăng nhập
 * - Hỗ trợ tự động làm mới Access Token khi hết hạn (401) qua POST /auth/refresh-token
 * - Tự động parse JSON Request & Response
 * - Bắt lỗi HTTP status code và xử lý thông điệp từ Backend trả về
 */
export async function apiRequest(endpoint, options = {}, isRetry = false) {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const token = accessToken();
  const refreshToken = localStorage.getItem('refresh_token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const config = {
    ...options,
    headers,
  };

  if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);

    // Xử lý status 204 No Content
    if (response.status === 204) {
      return null;
    }

    if (response.status === 401 && !isRetry && token && refreshToken &&
        !/^\/?auth\/(login|register|logout|refresh-token|forgot-password|reset-password)(?:[/?]|$)/.test(endpoint)) {
      checkSession(refreshToken);
      // Reuse one refresh for concurrent requests, including late 401 responses.
      if (accessToken() === token) {
        if (!refreshing.has(refreshToken)) {
          refreshing.set(refreshToken, refreshSession(refreshToken).finally(() => refreshing.delete(refreshToken)));
        }
        const renewed = await refreshing.get(refreshToken);
        if (accessToken() !== renewed) throw new Error('Phiên đăng nhập đã thay đổi.');
      }
      if (accessToken()) return apiRequest(endpoint, options, true);
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMessage = data?.message || data?.error || `Lỗi yêu cầu (Mã lỗi ${response.status})`;
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    // Nếu không kết nối được đến máy chủ (Server chưa bật hoặc CORS)
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      const netError = new Error(`Không thể kết nối đến máy chủ Backend tại ${API_BASE_URL}. Vui lòng kiểm tra server Backend đã khởi động chưa.`);
      netError.isNetworkError = true;
      throw netError;
    }
    throw error;
  }
}
