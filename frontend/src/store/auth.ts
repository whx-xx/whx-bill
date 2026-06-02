import { create } from 'zustand'
import type { UserProfile } from '../types'

type AuthState = {
  accessToken: string
  refreshToken: string
  user?: UserProfile
  setAuth: (payload: { accessToken: string; refreshToken: string; user?: UserProfile }) => void
  setProfile: (user?: UserProfile) => void
  clear: () => void
}

const cached = localStorage.getItem('yimubill_auth')
const parsed = cached
  ? JSON.parse(cached)
  : { accessToken: '', refreshToken: '', user: undefined }

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: parsed.accessToken ?? '',
  refreshToken: parsed.refreshToken ?? '',
  user: parsed.user,
  setAuth: ({ accessToken, refreshToken, user }) => {
    const next = { accessToken, refreshToken, user }
    localStorage.setItem('yimubill_auth', JSON.stringify(next))
    set(next)
  },
  setProfile: (user) => {
    const current = useAuthStore.getState()
    const next = { accessToken: current.accessToken, refreshToken: current.refreshToken, user }
    localStorage.setItem('yimubill_auth', JSON.stringify(next))
    set({ user })
  },
  clear: () => {
    localStorage.removeItem('yimubill_auth')
    set({ accessToken: '', refreshToken: '', user: undefined })
  },
}))
