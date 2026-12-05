import { FormEvent, useState } from "react"

import { Logo } from "./BrandMark"
import { ApiError } from "./api/client"
import { login, uiRoleFor } from "./auth/auth-api"
import type { AuthUser } from "./auth/auth-api"
import { clearTokens } from "./auth/session-store"
import type { Role } from "./domain"
import "./login-page.css"

export type SignedInUser = { role: Role; user: AuthUser }

/** Texto para el usuario según cómo falló el inicio de sesión. */
function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Correo o contraseña incorrectos."
    if (error.status === 400) return "Revisa que el correo tenga un formato válido."
    return error.message
  }
  return "No se pudo iniciar sesión. Intenta de nuevo."
}

export default function LoginPage({
  onHome,
  onLogin,
  notice,
}: {
  onHome: () => void
  onLogin: (signedIn: SignedInUser) => void
  /** Aviso informativo, por ejemplo cuando la sesión anterior expiró. */
  notice?: string
}) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState("")
  const [missingFields, setMissingFields] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    if (!email.trim() || !password) {
      setMissingFields(true)
      setMessage("Ingresa tu correo y contraseña para continuar.")
      return
    }

    setMissingFields(false)
    setMessage("")
    setSubmitting(true)
    try {
      // El rol lo decide el backend a partir de los perfiles de la cuenta.
      const user = await login(email, password)
      const role = uiRoleFor(user.roles)
      if (!role) {
        clearTokens()
        setMessage("Tu cuenta no tiene un perfil habilitado. Contacta al administrador.")
        return
      }
      onLogin({ role, user })
    } catch (error) {
      setMessage(loginErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  const emailInvalid = missingFields && !email.trim()
  const passwordInvalid = missingFields && !password

  return (
    <div className="login-page">
      <aside className="login-aside">
        <button
          aria-label="Volver a la página de inicio"
          className="login-home-button"
          onClick={onHome}
          type="button"
        >
          <Logo tone="light" />
        </button>
        <p className="login-aside-text">
          Recolección de residuos, bajo control en Buenaventura.
        </p>
      </aside>

      <main className="login-main">
        <div className="login-panel">
          <div className="login-heading">
            <h1>Inicio de sesión</h1>
            <p>Ingresa con el correo de tu cuenta.</p>
          </div>

          <form className="login-form" noValidate onSubmit={submit}>
            <label className="login-field">
              <span>Correo electrónico</span>
              <input
                aria-invalid={emailInvalid || undefined}
                aria-describedby={emailInvalid ? "login-error" : undefined}
                autoComplete="username"
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="usuario.ejemplo@example.org"
                required
                type="email"
                value={email}
              />
            </label>

            <label className="login-field">
              <span>Contraseña</span>
              <span className="login-password">
                <input
                  aria-invalid={passwordInvalid || undefined}
                  aria-describedby={passwordInvalid ? "login-error" : undefined}
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Ingresa tu contraseña"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                />
                <button
                  aria-pressed={showPassword}
                  className="login-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  type="button"
                >
                  {showPassword ? "Ocultar" : "Mostrar"}
                </button>
              </span>
            </label>

            {notice && !message && (
              <p className="login-message" role="status">
                {notice}
              </p>
            )}

            {message && (
              <p className="login-message" id="login-error" role="alert">
                {message}
              </p>
            )}

            <button aria-busy={submitting || undefined} className="login-submit" disabled={submitting} type="submit">
              {submitting ? "Ingresando…" : "Iniciar sesión"}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
