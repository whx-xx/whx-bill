import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuthStore } from './store/auth'
import { getMyProfile } from './api/modules'
import { LoginPage } from './pages/LoginPage'
import { ClonePage } from './pages/ClonePage'

function GuardedLayout() {
  const token = useAuthStore((s) => s.accessToken)
  const setProfile = useAuthStore((s) => s.setProfile)
  const clear = useAuthStore((s) => s.clear)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    if (!token) {
      setReady(true)
      return
    }
    getMyProfile()
      .then((profile) => {
        if (!active) return
        setProfile(profile)
      })
      .catch(() => {
        if (!active) return
        clear()
      })
      .finally(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [token, setProfile, clear])

  if (!ready) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f0f1f3', color: '#48ab93' }}>加载中...</div>
  }

  return token ? <ClonePage /> : <Navigate to="/login" replace />
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/', element: <GuardedLayout /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
