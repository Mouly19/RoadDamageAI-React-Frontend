import axios, { AxiosInstance } from 'axios';

const API_URL_STORAGE_KEY = 'roaddamageai_api_base_url';
const CONNECTION_MODE_STORAGE_KEY = 'roaddamageai_connection_mode';

export function getStoredApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim().length > 0) {
      return saved.trim().replace(/\/+$/, '');
    }
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (envUrl || 'http://localhost:8000').replace(/\/+$/, '');
}

export function setStoredApiBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '') || 'http://localhost:8000';
  if (typeof window !== 'undefined') {
    localStorage.setItem(API_URL_STORAGE_KEY, normalized);
  }
  return normalized;
}

export function getStoredConnectionMode(): 'auto' | 'live' | 'preview' {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(CONNECTION_MODE_STORAGE_KEY);
    if (saved === 'auto' || saved === 'live' || saved === 'preview') {
      return saved;
    }
  }
  return 'auto';
}

export function setStoredConnectionMode(mode: 'auto' | 'live' | 'preview'): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(CONNECTION_MODE_STORAGE_KEY, mode);
  }
}

export function createApiClient(baseURL?: string): AxiosInstance {
  return axios.create({
    baseURL: baseURL || getStoredApiBaseUrl(),
    timeout: 15000,
    headers: {
      Accept: 'application/json',
    },
  });
}

export const apiClient = createApiClient();
