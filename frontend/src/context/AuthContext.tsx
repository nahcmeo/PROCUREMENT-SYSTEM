import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { NguoiDung } from '../types';
import api from '../services/api';

interface AuthContextType {
  currentUser: NguoiDung | null;
  users: NguoiDung[];
  login: (tenDangNhap: string, matKhau: string) => Promise<void>;
  quickLogin: (tenDangNhap: string) => Promise<void>;
  logout: () => void;
}

const defaultSeedUsers: NguoiDung[] = [
  {
    maNguoiDung: 1,
    tenDangNhap: 'admin',
    hoVaTen: 'Quản Trị Viên Hệ Thống',
    email: 'admin@company.com',
    phongBan: 'Phòng IT',
    trangThai: true,
    vaiTros: [{ maVaiTro: 'ADMIN', tenVaiTro: 'Quản trị viên' }]
  }
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<NguoiDung[]>(defaultSeedUsers);
  const [currentUser, setCurrentUser] = useState<NguoiDung | null>(() => {
    const saved = localStorage.getItem('procurehub_user');
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    // Tải danh sách user từ backend
    api.get<NguoiDung[]>('/auth/users')
      .then(res => {
        if (res.data && Array.isArray(res.data)) {
          setUsers(res.data);
          // Nếu user đang lưu trong phiên không còn tồn tại trong DB hoặc bị khóa, tự động đăng xuất; ngược lại đồng bộ lại thông tin và vai trò mới nhất
          const saved = localStorage.getItem('procurehub_user');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              const matched = res.data.find(u => u.tenDangNhap === parsed.tenDangNhap);
              if (!matched || matched.trangThai === false) {
                setCurrentUser(null);
                localStorage.removeItem('procurehub_user');
              } else {
                setCurrentUser(matched);
                localStorage.setItem('procurehub_user', JSON.stringify(matched));
              }
            } catch (e) {
              setCurrentUser(null);
              localStorage.removeItem('procurehub_user');
            }
          }
        }
      })
      .catch(() => {
        console.log('Sử dụng danh sách user mặc định');
      });
  }, []);

  const login = async (tenDangNhap: string, matKhau: string): Promise<void> => {
    try {
      const res = await api.post<NguoiDung>('/auth/login', { tenDangNhap, matKhau });
      setCurrentUser(res.data);
      localStorage.setItem('procurehub_user', JSON.stringify(res.data));
    } catch (err: any) {
      // Nếu backend có phản hồi (lỗi sai mật khẩu, tài khoản không tồn tại, tài khoản bị khóa...)
      if (err.response) {
        const message = err.response.data?.message || 'Tên đăng nhập hoặc mật khẩu không chính xác';
        throw new Error(message);
      }
      // Chỉ fallback khi mất kết nối mạng (máy chủ backend không chạy)
      const localFound = users.find(u => u.tenDangNhap === tenDangNhap);
      if (localFound && matKhau === '123456') {
        setCurrentUser(localFound);
        localStorage.setItem('procurehub_user', JSON.stringify(localFound));
        return;
      }
      throw new Error('Không thể kết nối đến máy chủ backend');
    }
  };

  const quickLogin = async (tenDangNhap: string): Promise<void> => {
    await login(tenDangNhap, '123456');
  };

  const logout = () => {
    setCurrentUser(null);
    localStorage.removeItem('procurehub_user');
  };

  return (
    <AuthContext.Provider value={{ currentUser, users, login, quickLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
