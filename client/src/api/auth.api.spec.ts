import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./axios', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}))

import { getCurrentUser, login, refreshSession } from './auth.api'
import { api } from './axios'

const post = vi.mocked(api.post)
const get = vi.mocked(api.get)

describe('auth API', () => {
  beforeEach(() => {
    post.mockReset()
    get.mockReset()
  })

  it('posts login credentials', async () => {
    post.mockResolvedValue({
      data: {
        accessToken: 'access-token',
        user: { id: 'user-1', name: 'Tony', role: 'User' },
      },
    })

    const result = await login('tony@example.com', 'password123')

    expect(post).toHaveBeenCalledWith('/users/login', {
      email: 'tony@example.com',
      password: 'password123',
    })
    expect(result.accessToken).toBe('access-token')
  })

  it('gets a new access token from refresh', async () => {
    post.mockResolvedValue({ data: { accessToken: 'new-access-token' } })

    await expect(refreshSession()).resolves.toBe('new-access-token')
    expect(post).toHaveBeenCalledWith('/users/refresh')
  })

  it('loads the current authenticated user', async () => {
    get.mockResolvedValue({
      data: { id: 'user-1', name: 'Tony', email: 'tony@example.com', role: 'User' },
    })

    await expect(getCurrentUser()).resolves.toMatchObject({ id: 'user-1', role: 'User' })
  })
})
