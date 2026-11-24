import { useState, type FormEvent } from 'react'
import { isBrowserFallback } from '../api'
import { Icon } from '../icons'
import { Button, Field } from '../components/ui'

interface LoginProps {
  onLogin: (username: string, password: string) => void
  busy: boolean
}

export function Login({ onLogin, busy }: LoginProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Username dan kata sandi wajib diisi')
      return
    }
    setError('')
    onLogin(username.trim(), password)
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit} noValidate>
        <div className="login-mark"><Icon name="home" size={24} /></div>
        <h1 className="login-title">Angkringan Hiphop</h1>
        <p className="login-subtitle">Sistem manajemen pemesanan dan penjualan</p>

        <Field label="Username">
          <input
            className="input"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Masukkan username"
            aria-invalid={Boolean(error) && !username.trim()}
          />
        </Field>
        <Field label="Password">
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Masukkan kata sandi"
            aria-invalid={Boolean(error) && !password}
          />
        </Field>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <Button type="submit" block size="lg" loading={busy} className="login-submit">Masuk</Button>

        {isBrowserFallback() ? (
          <p className="login-hint">
            Mode browser — akun demo: <code>owner</code> / <code>owner123</code> atau <code>kasir</code> / <code>kasir123</code>
          </p>
        ) : null}
      </form>
    </div>
  )
}
