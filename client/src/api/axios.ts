import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

let accessToken = ''
let refreshPromise: Promise<string | null> | null = null

export function setAccessToken(token: string) {
  accessToken = token
}

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (
      error.response?.status !== 401 ||
      original._retry ||
      original.url?.includes('/users/refresh')
    ) {
      return Promise.reject(error)
    }

    original._retry = true

    if (!refreshPromise) {
      refreshPromise = api
        .post('/users/refresh')
        .then((response) => {
          const token = response.data.accessToken as string
          setAccessToken(token)
          return token
        })
        .catch(() => null)
        .finally(() => {
          refreshPromise = null
        })
    }

    const token = await refreshPromise
    if (!token) return Promise.reject(error)

    original.headers.Authorization = `Bearer ${token}`
    return api(original)
  },
)
