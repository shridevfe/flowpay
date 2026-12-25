import { useState, type FormEvent } from 'react'
import type { AuthMode, User } from '../types'
import {
  createAccount,
  forgotPassword,
  login,
  resetPassword,
} from '../api/auth.api'

type Props = {
  onLogin: (token: string, user: User) => void
}

export function AuthPage({ onLogin }: Props) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')

  async function submitLogin(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      const result = await login(email, password)
      onLogin(result.accessToken, result.user)
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to login')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      await createAccount({
        name,
        email,
        password,
        phoneNumber: phoneNumber || undefined,
      })
      setName('')
      setEmail('')
      setPassword('')
      setPhoneNumber('')
      setMode('login')
      setMessage('Account created successfully')
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to create account')
    } finally {
      setSubmitting(false)
    }
  }

  async function requestReset(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    try {
      const result = await forgotPassword(resetEmail)
      if (result.resetToken) setResetToken(result.resetToken)
      setMessage(result.message)
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to request reset')
    }
  }

  async function submitReset(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    try {
      await resetPassword(resetToken, newPassword)
      setMessage('Password reset successfully')
      setNewPassword('')
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to reset password')
    }
  }

  return (
    <main className="flowpay auth-page">
      <section className="auth-card">
        <aside className="auth-brand">
          <div className="brand-mark">F</div>
          <p className="eyebrow">FlowPay</p>
          <h2>Move money with clarity</h2>
          <p>Manage account access and wallet activity in one place.</p>
        </aside>
        <div className="auth-content">
          <div className="auth-tabs">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Login</button>
            <button type="button" className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>Create account</button>
            <span className={`auth-slider ${mode}`} />
          </div>

          {mode === 'login' ? (
            <form className="auth-form" onSubmit={submitLogin}>
              <h1>Welcome back</h1>
              <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
              <button type="button" className="forgot-password" onClick={() => { setResetEmail(email); setForgotOpen(true); setMessage('') }}>Forgot password?</button>
              {message && <p className="form-message">{message}</p>}
              <button type="submit" className="submit-account" disabled={submitting}>{submitting ? 'Logging in' : 'Login'}</button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={submitCreate}>
              <h1>Create account</h1>
              <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
              <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
              <label>Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
              <label>Phone number <span>(optional)</span><input type="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} /></label>
              {message && <p className="form-message">{message}</p>}
              <button type="submit" className="submit-account" disabled={submitting}>{submitting ? 'Creating account' : 'Create account'}</button>
            </form>
          )}
        </div>
      </section>

      {forgotOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setForgotOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setForgotOpen(false)}>x</button>
            <h2>Reset password</h2>
            {!resetToken ? (
              <form onSubmit={requestReset}>
                <label>Email<input type="email" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} required /></label>
                {message && <p className="form-message">{message}</p>}
                <button type="submit" className="submit-account">Request reset</button>
              </form>
            ) : (
              <form onSubmit={submitReset}>
                <label>Reset token<input value={resetToken} onChange={(event) => setResetToken(event.target.value)} required /></label>
                <label>New password<input type="password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
                {message && <p className="form-message">{message}</p>}
                <button type="submit" className="submit-account">Reset password</button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
