/// <reference types="vite/client" />
import axios, { type AxiosRequestConfig } from 'axios';
import { getStoredToken } from '../context/AuthContext';

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string | undefined;

export const apiClient = axios.create({
  baseURL: BASE_URL || '/api/v1',
  withCredentials: true, // send httpOnly refresh cookie
  headers: { 'Content-Type': 'application/json' },
});

// ── Request interceptor: attach the in-memory access token ───────────────────
apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// ── Response interceptor: single-flight token refresh on 401 ─────────────────
let refreshPromise: Promise<string> | null = null;

apiClient.interceptors.response.use(
  (response) => {
    if (
      response.data === null ||
      typeof response.data !== 'object' ||
      !('data' in response.data)
    ) {
      return Promise.reject(
        new Error(
          'Unexpected non-JSON response from API server. Ensure the backend is running and VITE_API_BASE_URL or the Vite /api proxy is configured.'
        )
      );
    }
    return response;
  },
  async (error) => {
    const original = error.config as AxiosRequestConfig & { _retried?: boolean };

    const isUnauthenticated =
      error.response?.status === 401 &&
      error.response?.data?.data?.code === 'UNAUTHENTICATED';

    // Don't retry refresh calls themselves to avoid infinite loops
    const isRefreshCall = original.url?.includes('/auth/refresh');

    if (isUnauthenticated && !original._retried && !isRefreshCall) {
      original._retried = true;

      try {
        // Single-flight: if another request is already refreshing, wait for it
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post<{ data: { accessToken: string } }>('/auth/refresh')
            .then((res) => {
              const token = res.data.data.accessToken;
              // Push the new token back to the AuthContext via the registered getter
              // We import this lazily to avoid circular deps at module load time
              import('../context/AuthContext').then(({ registerTokenGetter }) => {
                registerTokenGetter(() => token);
              });
              return token;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newToken = await refreshPromise;
        original.headers = original.headers ?? {};
        (original.headers as Record<string, string>)['Authorization'] = `Bearer ${newToken}`;
        return apiClient(original);
      } catch {
        // Refresh failed — session is gone; notify app
        window.dispatchEvent(new Event('auth:logout'));
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
