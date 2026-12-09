import { FormEvent, useState } from "react"
import { Button, Field, Modal } from "./ui"
import { ApiError } from "./api/client"
import { fieldErrors } from "./api/useApiQuery"
import { changePassword } from "./auth/auth-api"
import { PASSWORD_RULES, passwordIsValid } from "./auth/password-rules"

/** Cambiar la contraseña de la cuenta que inició sesión (`PATCH /auth/password`). */
export default function ChangePasswordModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (!current) found.currentPassword = "Escribe tu contraseña actual."
    if (!passwordIsValid(next)) found.newPassword = "La nueva contraseña no cumple todos los requisitos."
    else if (next === current) found.newPassword = "La nueva contraseña debe ser diferente a la actual."
    if (confirm !== next) found.confirm = "Las contraseñas no coinciden."
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      await changePassword(current, next)
      onSaved()
    } catch (error) {
      setErrors(error instanceof ApiError && error.status === 401
        ? { currentPassword: "La contraseña actual no es correcta." }
        : { ...fieldErrors(error, { newPassword: "La nueva contraseña no cumple los requisitos o es igual a la actual." }), form: error instanceof Error ? error.message : "No se pudo cambiar la contraseña." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Cambiar contraseña" onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          <Field label="Contraseña actual" type="password" autoComplete="current-password" required value={current} onChange={setCurrent} error={errors.currentPassword} />
          <Field label="Nueva contraseña" type="password" autoComplete="new-password" required value={next} onChange={setNext} error={errors.newPassword} />
          <Field label="Confirmar nueva contraseña" type="password" autoComplete="new-password" required value={confirm} onChange={setConfirm} error={errors.confirm} />
        </div>
        <ul className="plain-list password-rules" aria-label="Requisitos">
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(next)
            return <li key={rule.label} data-ok={ok}>{ok ? "✓" : "○"} {rule.label}</li>
          })}
        </ul>
        <p className="muted">Al guardar se cerrarán tus sesiones en otros dispositivos; esta sigue abierta.</p>
        {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Cambiar contraseña"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}
