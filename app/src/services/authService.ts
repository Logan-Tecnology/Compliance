import { api, setCsrfToken } from "./api";

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  position?: string;
  clients?: string[];
}

export interface LoginResponse {
  message: string;
  user: AuthUser;
  csrfToken: string;
}

export interface MeResponse {
  user: AuthUser;
  csrfToken: string;
}

export const authService = {
  async login(email: string, password: string, rememberMe = false): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>("/auth/login", { email, password, rememberMe });
    setCsrfToken(data.csrfToken);
    return data;
  },
  async me(): Promise<MeResponse> {
    const { data } = await api.get<MeResponse>("/auth/me");
    setCsrfToken(data.csrfToken);
    return data;
  },
  async logout(): Promise<void> {
    await api.post("/auth/logout").catch(() => {});
    setCsrfToken(null);
  },
  async changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>("/auth/change-password", { currentPassword, newPassword, confirmPassword });
    return data;
  },
  async forgotPassword(email: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>("/auth/forgot-password", { email });
    return data;
  },
  async resetPassword(token: string, newPassword: string, confirmPassword: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>("/auth/reset-password", { token, newPassword, confirmPassword });
    return data;
  },
};
