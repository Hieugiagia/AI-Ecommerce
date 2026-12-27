import { useState, useEffect, useRef } from 'react';
import { AuthContext } from './AuthContext';
import { authService } from '../services/authService';
import { confirmedAuth } from '../services/authModel';
import { profilePayload, confirmedProfile } from '../services/profileModel';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('auth_token') || null);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ai_ecommerce_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const sessionRef = useRef(null);
  sessionRef.current = { token, id: user?.id };
  const profileRevision = useRef(0);

  // Drop the current account when the API client rejects its session.
  useEffect(() => {
    const clearSession = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('auth:unauthorized', clearSession);
    return () => window.removeEventListener('auth:unauthorized', clearSession);
  }, []);

  // Chỉ đồng bộ hồ sơ. API có thể đã làm mới access token trong lúc tải hồ sơ.
  useEffect(() => {
    try {
      if (user && token) {
        localStorage.setItem('ai_ecommerce_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('ai_ecommerce_user');
      }
    } catch (err) {
      console.error('Lỗi lưu trữ phiên đăng nhập:', err);
    }
  }, [user, token]);

  // Kiểm tra tính hợp lệ của token khi khởi động app
  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) return;
      try {
        setLoading(true);
        const revision = profileRevision.current;
        const response = await authService.getProfile();
        // Backend trả về { user: {...} } hoặc trực tiếp object user
        const profileUser = response?.user || response;
        if (active && revision === profileRevision.current && sessionRef.current.token === token && (profileUser?.id || profileUser?.email)) {
          setUser(profileUser);
        }
      } catch (err) {
        // 401 = token hết hạn → logout
        if (active && err?.status === 401 && sessionRef.current.token === token) {
          logout();
        }
        // 500 = lỗi server → giữ nguyên user từ localStorage, không logout
        // (tránh logout nhầm khi BE tạm lỗi)
        console.warn('verifySession error:', err?.status, err?.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    verifySession();
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);


  /**
   * Đăng nhập người dùng qua Backend API
   * Payload gửi đi: { email, password }
   * Response mong đợi: { success: true, token: "...", user: { id, fullName, email, phone, role } }
   */
  const login = async (email, password) => {
    setLoading(true);
    try {
      const response = await authService.login(email, password);

      const { token: authToken, user: authUser } = confirmedAuth(response);

      if (response?.refreshToken) {
        localStorage.setItem('refresh_token', response.refreshToken);
      }
      localStorage.setItem('accessToken', authToken);
      localStorage.setItem('auth_token', authToken);

      setToken(authToken);
      setUser(authUser);
      setLoading(false);

      const isAdmin = authUser.role === 'admin' || authUser.role === 'ROLE_ADMIN';

      return {
        success: true,
        role: authUser.role,
        isAdmin,
        user: authUser,
      };
    } catch (err) {
      setLoading(false);

      // Nếu server backend chưa bật, báo lỗi rõ ràng để developer biết cần bật backend
      if (err.isNetworkError) {
        return {
          success: false,
          error: `${err.message}`,
          isNetworkError: true,
        };
      }

      return {
        success: false,
        error: err.message || 'Email hoặc mật khẩu không chính xác.',
      };
    }
  };

  /**
   * Đăng ký tài khoản mới qua Backend API
   * Payload gửi đi: { fullName, email, phone, password }
   */
  const register = async (userData) => {
    setLoading(true);
    try {
      const response = await authService.register(userData);

      const { token: authToken, user: authUser } = confirmedAuth(response);

      if (response?.refreshToken) {
        localStorage.setItem('refresh_token', response.refreshToken);
      }
      localStorage.setItem('accessToken', authToken);
      localStorage.setItem('auth_token', authToken);

      setToken(authToken);
      setUser(authUser);
      setLoading(false);

      return { success: true, user: authUser };
    } catch (err) {
      setLoading(false);

      if (err.isNetworkError) {
        return {
          success: false,
          error: `${err.message}`,
          isNetworkError: true,
        };
      }

      return {
        success: false,
        error: err.message || 'Đăng ký tài khoản không thành công. Vui lòng thử lại.',
      };
    }
  };

  /**
   * Đăng xuất khỏi hệ thống
   */
  const logout = () => {
    authService.logout();
    setToken(null);
    setUser(null);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('ai_ecommerce_user');
  };

  /**
   * Cập nhật thông tin profile của user
   */
  const updateProfile = async (newProfileData) => {
    const expected = user;
    const started = sessionRef.current;
    try {
      if (!expected?.id || !started.token) throw new Error('Vui lòng đăng nhập lại.');
      const payload = profilePayload(newProfileData);
      profileRevision.current++;
      const response = await authService.updateProfile(payload);
      if (sessionRef.current.token !== started.token || sessionRef.current.id !== started.id) throw new Error('Phiên đăng nhập đã thay đổi.');
      const updated = confirmedProfile(response, expected);
      setUser(updated);
      return { success: true, user: updated };
    } catch (err) {
      return { success: false, error: [404, 405].includes(err.status) ? 'Chức năng cập nhật tài khoản hiện chưa sẵn sàng.' : err.message };
    }
  };

  /**
   * Thêm đơn hàng vào danh sách đơn của user hiện tại
   */
  const addOrder = (order) => {
    if (!user) return;
    const updatedOrders = [order, ...(user.orders || [])];
    setUser({
      ...user,
      orders: updatedOrders,
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!(user && token),
        isAdmin: user?.role === 'admin' || user?.role === 'ROLE_ADMIN',
        login,
        register,
        logout,
        updateProfile,
        addOrder,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
