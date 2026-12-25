import { api } from './axios'
import type { User } from '../types'

export async function login(email: string, password: string) {
  const response = await api.post('/users/login', { email, password })
  return response.data as { accessToken: string; user: User }
}

export async function refreshSession() {
  const response = await api.post('/users/refresh')
  return response.data.accessToken as string
}

export async function getCurrentUser() {
  const response = await api.get('/users/me')
  return response.data as User
}

export async function logout() {
  await api.post('/users/logout')
}

export async function createAccount(input: {
  name: string
  email: string
  password: string
  phoneNumber?: string
}) {
  const response = await api.post('/users', input)
  return response.data
}

export async function forgotPassword(email: string) {
  const response = await api.post('/users/forgot-password', { email })
  return response.data as { message: string; resetToken?: string }
}

export async function resetPassword(token: string, password: string) {
  const response = await api.post('/users/reset-password', { token, password })
  return response.data
}
