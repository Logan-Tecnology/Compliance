import axios from "axios";

let csrfToken: string | null = null;
let profilePreviewReadOnly = false;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

export function setProfilePreviewReadOnly(enabled: boolean) {
  profilePreviewReadOnly = enabled;
}

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();
  if (profilePreviewReadOnly && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    return Promise.reject(new Error("A prévia de perfil está em modo somente leitura."));
  }
  if (csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    config.headers.set("x-csrf-token", csrfToken);
  }
  return config;
});

const PUBLIC_AUTH_PATHS = ["/login", "/forgot-password", "/reset-password"];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      setCsrfToken(null);
      const path = window.location.pathname;
      const isPublicAuthPage = PUBLIC_AUTH_PATHS.some((p) => path.startsWith(p));
      if (!isPublicAuthPage) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);
