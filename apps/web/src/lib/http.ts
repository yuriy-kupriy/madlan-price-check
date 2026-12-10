import axios, { type AxiosError } from 'axios';

/** Single axios instance for the app API. VITE_API_URL is empty in dev (Vite proxies /api). */
export const http = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`,
  headers: { 'content-type': 'application/json' },
  timeout: 20_000, // above the server's 8 s LLM timeout, so the server's fallback answers first
});

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: null | number,
  ) {
    super(message);
  }
}

http.interceptors.response.use(undefined, (e: AxiosError<{ message?: string | string[] }>) => {
  const m = e.response?.data?.message;
  return Promise.reject(new ApiError(Array.isArray(m) ? m.join('; ') : (m ?? e.message), e.response?.status ?? null));
});
