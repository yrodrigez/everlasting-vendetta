import axios from 'axios';
import { installSessionRetry } from './session-retry';

const api = axios.create({
  baseURL: '/api/v2',
  withCredentials: true
});

let accessTokenGetter: (() => string | null) | null = null;

export function setAccessTokenGetter(getter: () => string | null) {
  accessTokenGetter = getter;
}

api.interceptors.request.use((config) => {
  const accessToken = accessTokenGetter?.();

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

installSessionRetry(api, () => accessTokenGetter?.());

export default api;

