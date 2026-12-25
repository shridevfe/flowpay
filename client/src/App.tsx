import { useEffect, useState } from 'react'
import './App.css'
import { AuthPage } from './components/AuthPage'
import { Dashboard } from './components/Dashboard'
import { getCurrentUser, refreshSession } from './api/auth.api'
import { setAccessToken } from './api/axios'
import type { User } from './types'

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [restoring, setRestoring] = useState(true)

  useEffect(() => {
    async function restoreSession() {
      try {
        const token = await refreshSession()
        setAccessToken(token)
        setUser(await getCurrentUser())
      } catch {
        setUser(null)
      } finally {
        setRestoring(false)
      }
    }

    void restoreSession()
  }, [])

  function handleLogin(token: string, loggedInUser: User) {
    setAccessToken(token)
    setUser(loggedInUser)
  }

  if (restoring) {
    return <main className="flowpay"><p>Loading</p></main>
  }

  if (!user) {
    return <AuthPage onLogin={handleLogin} />
  }

  return (
    <Dashboard
      user={user}
      onLogout={() => setUser(null)}
    />
  )
}

export default App
