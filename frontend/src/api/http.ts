import axios from 'axios'
import { useAuthStore } from '../store/auth'
import type { ApiResp } from '../types'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
})

let refreshPromise: Promise<string> | null = null

async function ensureFreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise
  }
  const { refreshToken, clear, setAuth, user } = useAuthStore.getState()
  if (!refreshToken) {
    clear()
    throw new Error('登录已过期，请重新登录')
  }
  refreshPromise = (async () => {
    const { refreshAccessToken } = await import('./modules')
    try {
      const next = await refreshAccessToken(refreshToken)
      setAuth({
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
        user: next.user ?? user,
      })
      return next.accessToken
    } catch (error) {
      clear()
      throw error
    } finally {
      refreshPromise = null
    }
  })()
  return refreshPromise
}

http.interceptors.request.use((config) => {
  const headers = (config.headers ?? {}) as Record<string, string>
  if (headers['X-Skip-Auth']) {
    delete headers['X-Skip-Auth']
    config.headers = headers as never
    return config
  }
  const token = useAuthStore.getState().accessToken
  if (token) {
    headers.Authorization = `Bearer ${token}`
    config.headers = headers as never
  }
  return config
})

http.interceptors.response.use((response) => {
  const body = response.data as ApiResp<unknown>
  if (body && typeof body.code === 'number' && body.code !== 0) {
    if (body.code === 4011) {
      useAuthStore.getState().clear()
    }
    const error = new Error(body.message || 'request failed') as Error & { apiCode?: number }
    error.apiCode = body.code
    return Promise.reject(error)
  }
  return response
}, (error) => {
  const originalRequest = error?.config as ((typeof error)['config'] & { _retry?: boolean }) | undefined
  const status = error?.response?.status
  if (status === 401 && originalRequest && !originalRequest._retry && !String(originalRequest.url || '').includes('/api/auth/')) {
    originalRequest._retry = true
    return ensureFreshAccessToken()
      .then((accessToken) => {
        const headers = (originalRequest.headers ?? {}) as Record<string, string>
        headers.Authorization = `Bearer ${accessToken}`
        originalRequest.headers = headers as never
        return http(originalRequest)
      })
  }
  if (status === 401 || status === 403) {
    useAuthStore.getState().clear()
  }
  const message =
    error?.response?.data?.message ||
    error?.message ||
    '网络异常，请稍后重试'
  return Promise.reject(new Error(message))
})

export default http
