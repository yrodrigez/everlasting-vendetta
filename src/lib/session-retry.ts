import type { AxiosInstance } from 'axios';

type Refresh = () => Promise<{ ok: boolean; accessToken?: string }>;
let refreshSession: Refresh | undefined;

export function registerSessionRefresh(refresh: Refresh) {
  refreshSession = refresh;
  return () => {
    if (refreshSession === refresh) refreshSession = undefined;
  };
}

export function installSessionRetry(api: AxiosInstance, getToken: () => string | null | undefined) {
  api.interceptors.response.use(undefined, async error => {
    const request = error.config;
    const token = getToken();
    if (error.response?.status !== 401 || !request || request._retry || !token || !refreshSession ||
        request.headers.Authorization !== `Bearer ${token}`) {
      throw error;
    }

    request._retry = true;
    const result = await refreshSession();
    if (!result.ok || !result.accessToken || result.accessToken !== getToken()) throw error;
    return api(request);
  });
}
