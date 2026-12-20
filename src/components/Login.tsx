import { CampoPassword } from './CampoPassword'
import { useState, type FormEvent } from 'react'
import { useDb } from '../data/store'
import type { Usuario } from '../data/types'
import { login } from '../lib/api'
import { InstalarApp } from './InstalarApp'

/* Acceso con usuario y contraseña contra la API (POST /auth/login). */
export function Login({ onLogin }: { onLogin: (u: Usuario) => void }) {
  const db = useDb()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      onLogin(await login(username.trim(), password))
    } catch (err) {
      setError(err instanceof TypeError ? 'No se pudo conectar con el servidor.' : (err as Error).message)
      setPassword('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={entrar}>
        <span className="logo-card login-logo">
          <img src="/logo-krunch.png" alt="Krunch" />
        </span>
        <h1>Sistema de Comandas</h1>
        <p className="login-sub">{db.config.nombreNegocio} · Puesto de comida</p>

        <label className="login-field">
          Usuario
          <input
            autoFocus
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            maxLength={64}
          />
        </label>
        <label className="login-field">
          Contraseña
          <CampoPassword
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            maxLength={128}
          />
        </label>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        <button className="login-submit" type="submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Iniciar sesión'}
        </button>

        <InstalarApp className="login-instalar" />

        <p className="login-foot">
          Hecho por <b>Hayai</b> · <a href="/tv">Abrir vista TV</a> · v{__APP_VERSION__}
        </p>
      </form>
    </div>
  )
}
