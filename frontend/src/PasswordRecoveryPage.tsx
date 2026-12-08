import { FormEvent, useState } from "react"
import { ApiError } from "./api/client"
import { requestPasswordReset, resetPassword } from "./auth/auth-api"
import "./login-page.css"

const BACKEND_SYMBOLS = "-#!$@£%^&*()_+|~=`{}[]:\";'<>?,./\\ "

export default function PasswordRecoveryPage({
  token,
  onBack,
}: {
  token: string | null
  onBack: () => void
}) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [message, setMessage] = useState("")
  const [success, setSuccess] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const isSettingPassword = token !== null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    setMessage("")
    setSuccess("")
    if (isSettingPassword) {
      if (!token) {
        setMessage("El enlace no contiene un token válido. Solicita uno nuevo.")
        return
      }
      if (password !== confirmation) {
        setMessage("Las contraseñas no coinciden.")
        return
      }
      if (
        password.length < 8 ||
        password.length > 128 ||
        !/[a-z]/.test(password) ||
        !/[A-Z]/.test(password) ||
        !/[0-9]/.test(password) ||
        !Array.from(password).some((character) => BACKEND_SYMBOLS.includes(character))
      ) {
        setMessage("Usa entre 8 y 128 caracteres, con mayúscula, minúscula, número y símbolo.")
        return
      }
    }

    setSubmitting(true)
    try {
      if (isSettingPassword) {
        await resetPassword(token!, password)
        setSuccess("Tu contraseña quedó establecida. Ya puedes iniciar sesión.")
      } else {
        await requestPasswordReset(email)
        setSuccess("Si el correo corresponde a una cuenta, recibirá un enlace para restablecer la contraseña.")
      }
    } catch (error) {
      if (isSettingPassword && error instanceof ApiError && error.status === 401) {
        setMessage("El enlace no es válido o ya venció. Solicita uno nuevo para continuar.")
      } else if (error instanceof Error) {
        setMessage(error.message)
      } else {
        setMessage("No se pudo completar la solicitud. Intenta de nuevo.")
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page login-page--recovery">
      <main className="login-main">
        <button className="login-back" onClick={onBack} type="button">
          Volver a iniciar sesión
        </button>
        <div className="login-panel">
          <div className="login-heading">
            <h1>{isSettingPassword ? "Establece tu contraseña" : "Recupera tu acceso"}</h1>
            <p>
              {isSettingPassword
                ? "Crea una contraseña segura para ingresar a VINTRA."
                : "Te enviaremos un enlace si encontramos una cuenta asociada a ese correo."}
            </p>
          </div>

          {success ? (
            <>
              <p className="login-message" role="status">{success}</p>
              <button className="login-submit" onClick={onBack} type="button">
                Volver a iniciar sesión
              </button>
            </>
          ) : (
            <form className="login-form" noValidate onSubmit={submit}>
              {isSettingPassword ? (
                <>
                  <div className="login-field">
                    <label htmlFor="reset-password">Nueva contraseña</label>
                    <input
                      autoComplete="new-password"
                      id="reset-password"
                      maxLength={128}
                      minLength={8}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      type="password"
                      value={password}
                    />
                  </div>
                  <div className="login-field">
                    <label htmlFor="reset-password-confirmation">Confirma la contraseña</label>
                    <input
                      autoComplete="new-password"
                      id="reset-password-confirmation"
                      maxLength={128}
                      minLength={8}
                      onChange={(event) => setConfirmation(event.target.value)}
                      required
                      type="password"
                      value={confirmation}
                    />
                  </div>
                  <p className="login-hint">Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.</p>
                </>
              ) : (
                <div className="login-field">
                  <label htmlFor="recovery-email">Correo electrónico</label>
                  <input
                    autoComplete="email"
                    id="recovery-email"
                    maxLength={254}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    type="email"
                    value={email}
                  />
                </div>
              )}

              {message && <p className="login-message" role="alert">{message}</p>}

              <button aria-busy={submitting || undefined} className="login-submit" disabled={submitting} type="submit">
                {submitting
                  ? "Procesando…"
                  : isSettingPassword
                    ? "Guardar contraseña"
                    : "Enviar enlace"}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
