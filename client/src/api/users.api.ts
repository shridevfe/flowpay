import { api } from './axios'
import type { User } from '../types'

export async function listUsers() {
  const response = await api.get('/users')
  return response.data as User[]
}
