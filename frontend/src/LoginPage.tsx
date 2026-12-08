import { FormEvent, useEffect, useState } from "react"

import BrandMark from "./BrandMark"
import { ApiError } from "./api/client"
import PasswordRecoveryPage from "./PasswordRecoveryPage"
import { login, uiRoleFor } from "./auth/auth-api"
import type { AuthUser } from "./auth/auth-api"
import { clearTokens } from "./auth/session-store"
import type { Role } from "./domain"
import "@fontsource-variable/nunito"
import "./login-page.css"

const FEATURES = [
  {
    title: "Rutas por zona",
    text: "Macrorrutas y microrrutas con sus barrios.",
    icon: "M6 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5",
  },
  {
    title: "Jornadas asignadas",
    text: "Cuadrilla, microrruta y vehículo.",
    icon: "M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4V3h6v1M9 12l2 2 4-4",
  },
  {
    title: "Todo en el mapa",
    text: "Cada recorrido sobre la ciudad.",
    icon: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14",
  },
]

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      {crossed ? (
        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7a9.8 9.8 0 0 0 5.4-1.6" />
      ) : (
        <>
          <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  )
}

export type SignedInUser = { role: Role; user: AuthUser }

function resetTokenFromHash(): string | null {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  return fragment.has("resetToken") ? fragment.get("resetToken") ?? "" : null
}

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
  const [resetToken, setResetToken] = useState(resetTokenFromHash)
  const [showRecovery, setShowRecovery] = useState(false)

  useEffect(() => {
    if (resetToken !== null && window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`)
    }
  }, [resetToken])

  if (resetToken !== null || showRecovery) {
    return (
      <PasswordRecoveryPage
        token={resetToken}
        onBack={() => {
          setResetToken(null)
          setShowRecovery(false)
        }}
      />
    )
  }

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
          <span className="login-brand-badge">
            <BrandMark className="login-brand-mark" />
          </span>
          <span className="login-brand-name">
            VINTRA
            <small>Buenaventura</small>
          </span>
        </button>

        <div className="login-aside-body">
          <p className="login-aside-text">
            Recolección de residuos, bajo control en <span className="login-accent">Buenaventura</span>.
          </p>
          <p className="login-aside-description">
            Planifica las rutas, organiza las cuadrillas y asigna los vehículos de cada jornada, con el
            seguimiento de cada recorrido sobre el mapa.
          </p>
          <ul className="login-features">
            {FEATURES.map((feature) => (
              <li key={feature.title}>
                <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                  <path d={feature.icon} />
                </svg>
                <strong>{feature.title}</strong>
                <span>{feature.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="login-main">
        <button className="login-back" onClick={onHome} type="button">
          <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          Volver al inicio
        </button>

        <div className="login-panel">
          <div className="login-heading">
            <h1>Hola de nuevo</h1>
            <p>Ingresa con el correo de tu cuenta de VINTRA.</p>
          </div>

          <form className="login-form" noValidate onSubmit={submit}>
            <div className="login-field">
              <label htmlFor="login-email">Correo electrónico</label>
              <input
                aria-invalid={emailInvalid || undefined}
                aria-describedby={emailInvalid ? "login-error" : undefined}
                autoComplete="username"
                id="login-email"
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nombre@correo.com"
                required
                type="email"
                value={email}
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Contraseña</label>
              <div className="login-password">
                <input
                  aria-invalid={passwordInvalid || undefined}
                  aria-describedby={passwordInvalid ? "login-error" : undefined}
                  autoComplete="current-password"
                  id="login-password"
                  onChange={(event) => setPassword(event.target.value)}
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                />
                <button
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showPassword}
                  className="login-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  type="button"
                >
                  <EyeIcon crossed={showPassword} />
                </button>
              </div>
              <button className="login-forgot" onClick={() => setShowRecovery(true)} type="button">
                ¿Olvidaste tu contraseña? Restablécela aquí.
              </button>
            </div>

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

            <p className="login-account">
              ¿Aún no tienes cuenta? <strong>La crea la administración de VINTRA.</strong>
            </p>
          </form>
        </div>
      </main>
    </div>
  )
}
