import { FormEvent, useEffect, useState } from "react"
import { Button, Field, Modal, SelectField } from "./ui"
import { ApiError } from "./api/client"
import { peopleApi, usersApi } from "./api/resources"
import type { Crew, Driver, UpdateUser, User, UserRole } from "./api/types"
import { fieldErrors } from "./api/useApiQuery"
import { requestPasswordReset } from "./auth/auth-api"
import { EMAIL_PATTERN, ROLES, ROLE_LABEL, canSignIn, fullName, roleLabel } from "./users"

const NO_CREW = "__sin_cuadrilla__"
const FIELD_MESSAGES: Record<string, string> = {
  firstName: "Escribe los nombres (máximo 80 caracteres).",
  lastName: "Escribe los apellidos (máximo 80 caracteres).",
  email: "Escribe un correo válido.",
  phone: "El teléfono admite máximo 20 caracteres.",
  userRole: "Selecciona un rol válido.",
}
const message = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback)

/** `PATCH /users/{id}`: datos personales y de contacto. El estado y los roles tienen sus propias acciones. */
export function EditUserModal({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: (user: User) => void }) {
  const [draft, setDraft] = useState({ firstName: user.firstName, lastName: user.lastName, email: user.email ?? "", phone: user.phone ?? "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const emailChanged = draft.email.trim().toLowerCase() !== (user.email ?? "").toLowerCase()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const next = { firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), email: draft.email.trim().toLowerCase(), phone: draft.phone.trim() }
    const problems: Record<string, string> = {}
    if (!next.firstName || next.firstName.length > 80) problems.firstName = FIELD_MESSAGES.firstName
    if (!next.lastName || next.lastName.length > 80) problems.lastName = FIELD_MESSAGES.lastName
    if (user.email && !next.email) problems.email = "Esta cuenta ya tiene un correo; escribe uno válido."
    else if (next.email && (!EMAIL_PATTERN.test(next.email) || next.email.length > 254)) problems.email = FIELD_MESSAGES.email
    if (next.phone.length > 20) problems.phone = FIELD_MESSAGES.phone
    setErrors(problems)
    if (Object.keys(problems).length) return

    // Solo se envía lo que cambió; el backend exige al menos un campo.
    const body: UpdateUser = {}
    if (next.firstName !== user.firstName) body.firstName = next.firstName
    if (next.lastName !== user.lastName) body.lastName = next.lastName
    if (next.email !== (user.email ?? "").toLowerCase()) body.email = next.email
    if (next.phone !== (user.phone ?? "")) body.phone = next.phone || null
    if (!Object.keys(body).length) return setErrors({ form: "No hay cambios para guardar." })

    setSaving(true)
    try {
      onSaved(await usersApi.updateUser(user.id, body))
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setErrors({ email: "Ya existe una cuenta con ese correo." })
      else setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: message(error, "No se pudo actualizar la cuenta.") })
      setSaving(false)
    }
  }

  return (
    <Modal title={`Editar cuenta · ${fullName(user)}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          <div className="field"><span className="field-label">Documento</span><p>{user.documentType} {user.documentId}</p></div>
          <div className="field"><span className="field-label">Rol</span><p>{roleLabel(user.userRole)}</p></div>
          <Field label="Nombres" required value={draft.firstName} onChange={set("firstName")} error={errors.firstName} />
          <Field label="Apellidos" required value={draft.lastName} onChange={set("lastName")} error={errors.lastName} />
          <Field label="Correo electrónico" required={Boolean(user.email)} type="email" value={draft.email} onChange={set("email")} error={errors.email} />
          <Field label="Teléfono (opcional)" type="tel" value={draft.phone} onChange={set("phone")} error={errors.phone} />
        </div>
        <p className="muted">El documento no se puede cambiar. El estado y los roles se gestionan con sus propias acciones.</p>
        {emailChanged && <p className="attention">Con el correo nuevo iniciará sesión. Si la persona todavía no ha definido su contraseña, el enlace anterior deja de servir y se envía uno nuevo al correo nuevo.</p>}
        {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Activa o desactiva el acceso de una cuenta con `PATCH /users/{id}`.
 * Desactivar pasa `userStatus` a `INACTIVE` (el backend cierra sus sesiones);
 * activar deja `userStatus` en `ACTIVE` y `isActive` en `true`.
 */
export function UserAccessModal({ user, driverRow, onClose, onSaved }: {
  user: User
  driverRow: Driver | undefined
  onClose: () => void
  onSaved: (user: User) => void
}) {
  const enabled = canSignIn(user)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function confirm() {
    const body: UpdateUser = enabled
      ? { userStatus: "INACTIVE" }
      : { ...(user.userStatus !== "ACTIVE" ? { userStatus: "ACTIVE" as const } : {}), ...(!user.isActive ? { isActive: true } : {}) }
    setSaving(true)
    setError("")
    try {
      onSaved(await usersApi.updateUser(user.id, body))
    } catch (reason) {
      setError(message(reason, "No se pudo cambiar el acceso de la cuenta."))
      setSaving(false)
    }
  }

  return (
    <Modal title={`${enabled ? "Desactivar" : "Activar"} cuenta · ${fullName(user)}`} onClose={onClose}>
      {enabled ? <>
        <p>La persona no podrá ingresar a VINTRA y se cerrarán las sesiones que tenga abiertas. Su historial se conserva y puedes activarla de nuevo cuando quieras.</p>
        {driverRow?.isActive && <p className="attention">Sigue registrada como conductor activo. Si ya no va a conducir, desactívala también en <b>Conductores</b> para que no reciba asignaciones.</p>}
      </> : <>
        <p>La persona podrá volver a ingresar con su correo{user.email ? <> <b>{user.email}</b></> : null} y su contraseña.</p>
        <p className="muted">Si nunca definió una contraseña, el sistema le envía un enlace nuevo para crearla.</p>
      </>}
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 16 }}>
        <Button primary onClick={() => void confirm()} disabled={saving}>{saving ? "Guardando…" : enabled ? "Desactivar cuenta" : "Activar cuenta"}</Button>
        <Button onClick={onClose}>Cancelar</Button>
      </div>
    </Modal>
  )
}

/**
 * `POST /users/{id}/profiles`. Si el rol nuevo es Conductor y la cuenta aún no
 * tiene fila de conductor, también la registra (`POST /personal/drivers`).
 */
export function AddRoleModal({ user, driverRow, driverRowsLoading, driverRowsError, crews, crewsLoading, crewsError, onRetryDriverRows, onRetryCrews, onClose, onSaved }: {
  user: User
  driverRow: Driver | undefined
  driverRowsLoading: boolean
  driverRowsError: ApiError | null
  crews: Crew[]
  crewsLoading: boolean
  crewsError: ApiError | null
  onRetryDriverRows: () => void
  onRetryCrews: () => void
  onClose: () => void
  onSaved: (message: string, role: UserRole) => void
}) {
  const options = ROLES.filter((r) => r !== user.userRole)
  const [role, setRole] = useState<UserRole | "">("")
  const [adminConfirmed, setAdminConfirmed] = useState(false)
  const [crewId, setCrewId] = useState("")
  const [crewSelectionTouched, setCrewSelectionTouched] = useState(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const registersDriver = role === "DRIVER" && !driverRow
  const driverCheckBlocked = role === "DRIVER" && (driverRowsLoading || Boolean(driverRowsError))
  const crewCheckBlocked = registersDriver && (crewsLoading || Boolean(crewsError) || !crewId)

  // Las cuadrillas llegan de forma asíncrona. Selecciona la primera al cargarlas,
  // pero conserva cualquier elección explícita que ya haya hecho la persona.
  useEffect(() => {
    if (!registersDriver || crewSelectionTouched || crewsLoading || crewsError) return
    setCrewId(crews[0]?.id ?? NO_CREW)
  }, [crews, crewsError, crewsLoading, crewSelectionTouched, registersDriver])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!role) return
    if (role === "ADMIN" && !adminConfirmed) return
    if (role === "DRIVER" && (driverRowsLoading || driverRowsError)) return
    if (registersDriver && (crewsLoading || crewsError || !crewId)) return
    setSaving(true)
    setError("")
    try {
      await usersApi.addUserProfile(user.id, role)
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 409
        ? `La cuenta ya tiene el rol ${ROLE_LABEL[role]}.`
        : message(reason, "No se pudo agregar el rol."))
      setSaving(false)
      return
    }
    let text = `${fullName(user)} ahora también tiene el rol ${ROLE_LABEL[role]}.`
    if (registersDriver) {
      try {
        await peopleApi.createDriver({ userAccountId: user.id, crewId: crewId === NO_CREW ? null : crewId })
        text = `${fullName(user)} quedó registrada como conductor. Configura su disponibilidad antes de asignarle recorridos.`
      } catch (reason) {
        text = `Se agregó el rol Conductor, pero no se pudo registrar como conductor (${message(reason, "error")}). Usa Registrar conductor.`
      }
    }
    onSaved(text, role)
  }

  return (
    <Modal title={`Agregar rol · ${fullName(user)}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <p className="muted">Rol actual: <b>{roleLabel(user.userRole)}</b>. La cuenta conserva sus roles e ingresa con el de mayor alcance.</p>
        <div className="form-grid">
          <SelectField
            label="Rol que se agrega"
            required
            value={role}
            onChange={(v) => { setRole(v as UserRole | ""); setAdminConfirmed(false); setError("") }}
          >
            <option value="" disabled>Selecciona un rol</option>
            {options.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </SelectField>
        {registersDriver && (crewsLoading || crewsError ? (
          <div className="field">
            <span className="field-label">Cuadrilla del conductor</span>
            {crewsLoading
              ? <p role="status">Cargando cuadrillas…</p>
              : <p className="form-alert" role="alert">No se pudieron cargar las cuadrillas. <Button quiet onClick={onRetryCrews}>Reintentar</Button></p>}
          </div>
        ) : (
          <SelectField label="Cuadrilla del conductor" required value={crewId} onChange={(value) => { setCrewSelectionTouched(true); setCrewId(value) }}>
            <option value="" disabled>Selecciona una cuadrilla</option>
            <option value={NO_CREW}>Sin cuadrilla</option>
            {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        ))}
        </div>
        {role === "DRIVER" && driverRowsLoading && <p className="muted" role="status">Comprobando si la cuenta ya tiene un registro de conductor…</p>}
        {role === "DRIVER" && driverRowsError && (
          <p className="form-alert" role="alert">
            No se pudo comprobar si la cuenta ya tiene un registro de conductor. {driverRowsError.message}{" "}
            <Button quiet onClick={onRetryDriverRows}>Reintentar</Button>
          </p>
        )}
        {registersDriver && <p className="muted">El registro de conductor se creará, pero para asignarle recorridos debe configurarse primero una disponibilidad que cubra el horario.</p>}
        {role === "DRIVER" && driverRow && !driverRow.isActive && <p className="attention">Ya tiene un registro de conductor inactivo; actívalo en <b>Conductores</b> para que pueda recibir asignaciones.</p>}
        {role === "ADMIN" && (
          <>
            <p className="attention">Un administrador puede crear y editar cuentas, rutas y vehículos.</p>
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
              <input type="checkbox" checked={adminConfirmed} onChange={(event) => { setAdminConfirmed(event.target.checked); setError("") }} />
              <span>Confirmo que quiero otorgar permisos de administrador a esta cuenta.</span>
            </label>
          </>
        )}
        <p className="muted">El listado muestra un solo rol por cuenta (el primero que se le asignó), así que el rol nuevo no aparecerá en la columna Rol.</p>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving || !role || (role === "ADMIN" && !adminConfirmed) || driverCheckBlocked || crewCheckBlocked}>{saving ? "Guardando…" : "Agregar rol"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}

/** `POST /auth/password-reset-requests` con el correo de la cuenta. El backend siempre responde 202. */
export function ResetLinkModal({ user, onClose, onSent }: { user: User; onClose: () => void; onSent: (message: string) => void }) {
  const [error, setError] = useState("")
  const [sending, setSending] = useState(false)
  const email = user.email ?? ""

  async function send() {
    setSending(true)
    setError("")
    try {
      await requestPasswordReset(email)
      onSent(`Solicitud de enlace registrada para ${email}.`)
    } catch (reason) {
      setError(message(reason, "No se pudo enviar el enlace."))
      setSending(false)
    }
  }

  return (
    <Modal title={`Enviar enlace de contraseña · ${fullName(user)}`} onClose={onClose}>
      <p>Se enviará a <b>{email}</b> un enlace de un solo uso para que la persona defina una contraseña nueva. Su contraseña actual sigue funcionando hasta que use el enlace.</p>
      <p className="muted">Si se pidió otro enlace hace poco, el sistema no envía uno nuevo hasta que pasen unos minutos.</p>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 16 }}>
        <Button primary onClick={() => void send()} disabled={sending}>{sending ? "Enviando…" : "Enviar enlace"}</Button>
        <Button onClick={onClose}>Cancelar</Button>
      </div>
    </Modal>
  )
}
