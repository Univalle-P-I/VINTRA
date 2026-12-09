import { FormEvent, useEffect, useState } from "react"
import { Badge, Button, EmptyState, Field, Modal, SelectField } from "./ui"
import { ApiError } from "./api/client"
import { ASSIGNMENTS_PAGE_LIMIT, operationsApi, peopleApi } from "./api/resources"
import type { AssignmentFilters } from "./api/resources"
import type { Assignment, Crew, Driver, User } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { STATUS_LABEL, STATUS_TONE } from "./assignments"
import { localDateKey } from "./domain"

const NO_CREW = ""
const DAY_MS = 24 * 60 * 60 * 1000
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { dateStyle: "medium" })
const fmtDateTime = (iso: string) => new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })
/** Inicio del día en Colombia (UTC−5, sin horario de verano) en ISO 8601. */
const bogotaDayStart = (date: string) => new Date(`${date}T00:00:00-05:00`).toISOString()

/**
 * Asignaciones vigentes de un conductor en una ventana de tiempo. `GET
 * /assignments` no filtra por conductor: se acota por su cuadrilla (si tiene)
 * y se filtra por `driverId` en el cliente.
 */
async function listAllAssignments(filters: AssignmentFilters): Promise<Assignment[]> {
  const assignments: Assignment[] = []
  for (let page = 1; ; page += 1) {
    const rows = await operationsApi.listAssignments({ ...filters, page, limit: ASSIGNMENTS_PAGE_LIMIT })
    assignments.push(...rows)
    if (rows.length < ASSIGNMENTS_PAGE_LIMIT) return assignments
  }
}

function useDriverAssignments(driver: Driver, from: string, to: string) {
  return useApiQuery(
    () => listAllAssignments({ from, to, crewId: driver.crewId ?? undefined })
      .then((rows) => rows
        .filter((a) => a.driverId === driver.id && a.isActive)
        .sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt))),
    `${driver.id}|${from}|${to}`,
  )
}

const isPending = (a: Assignment) => a.assignmentStatus === "SCHEDULED" || a.assignmentStatus === "IN_PROGRESS"

function AssignmentList({ rows }: { rows: Assignment[] }) {
  return (
    <ul className="plain-list">
      {rows.map((a) => (
        <li key={a.id}>
          <b>{fmtDateTime(a.scheduledStartAt)}</b> · {a.microroute?.name ?? "Microrruta"} · Vehículo {a.vehicle?.plate ?? "—"}{" "}
          <Badge tone={STATUS_TONE[a.assignmentStatus]}>{STATUS_LABEL[a.assignmentStatus]}</Badge>
        </li>
      ))}
    </ul>
  )
}

/** `POST /personal/drivers`: convierte una cuenta con rol Conductor en conductor de una cuadrilla. */
export function RegisterDriverModal({ candidates, crews, crewsLoading, crewsError, accountsLoading, accountsError, driversLoading, driversError, onRetry, onClose, onSaved }: {
  candidates: User[]
  crews: Crew[]
  crewsLoading: boolean
  crewsError: ApiError | null
  accountsLoading: boolean
  accountsError: ApiError | null
  driversLoading: boolean
  driversError: ApiError | null
  onRetry: () => void
  onClose: () => void
  onSaved: (name: string) => void
}) {
  const [userAccountId, setUserAccountId] = useState(candidates[0]?.id ?? "")
  useEffect(() => {
    if (!candidates.some((candidate) => candidate.id === userAccountId)) {
      setUserAccountId(candidates[0]?.id ?? "")
    }
  }, [candidates, userAccountId])
  const [crewId, setCrewId] = useState(crews[0]?.id ?? NO_CREW)
  const [crewTouched, setCrewTouched] = useState(false)
  useEffect(() => {
    if (!crewTouched && !crewsLoading) setCrewId(crews[0]?.id ?? NO_CREW)
  }, [crews, crewsLoading, crewTouched])
  const [startedAt, setStartedAt] = useState(() => localDateKey())
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const account = candidates.find((c) => c.id === userAccountId)
    if (!account) return setError("Selecciona la cuenta del conductor.")
    if (!startedAt) return setError("Indica desde qué fecha conduce.")
    setSaving(true)
    setError("")
    try {
      await peopleApi.createDriver({ userAccountId, crewId: crewId || null, startedAt: bogotaDayStart(startedAt) })
      onSaved(`${account.firstName} ${account.lastName}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo registrar el conductor.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Registrar conductor" onClose={onClose}>
      {accountsLoading || driversLoading ? (
        <div>
          <p role="status">Cargando cuentas y registros de conductores…</p>
          <div className="actions"><Button onClick={onClose}>Cancelar</Button></div>
        </div>
      ) : accountsError || driversError ? (
        <div>
          {accountsError && <p className="form-alert" role="alert">No se pudieron cargar las cuentas de conductor: {accountsError.message}</p>}
          {driversError && <p className="form-alert" role="alert">No se pudo comprobar qué cuentas ya están registradas: {driversError.message}</p>}
          <div className="actions">
            <Button primary onClick={onRetry}>Reintentar</Button>
            <Button onClick={onClose}>Cancelar</Button>
          </div>
        </div>
      ) : candidates.length ? (
        <form noValidate onSubmit={submit}>
          <p className="muted">Elige una cuenta con rol Conductor. Puede registrarse sin cuadrilla; antes de asignarle recorridos, configura su disponibilidad.</p>
          <div className="form-grid">
            <SelectField label="Cuenta" required value={userAccountId} onChange={setUserAccountId}>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} · {c.documentType} {c.documentId}</option>)}
            </SelectField>
            {crewsLoading || crewsError ? (
              <div className="field"><span className="field-label">Cuadrilla</span>
                {crewsLoading ? <p role="status">Cargando cuadrillas…</p> : <p className="form-alert" role="alert">No se pudieron cargar las cuadrillas. <Button quiet onClick={onRetry}>Reintentar</Button></p>}
              </div>
            ) : <SelectField label="Cuadrilla" value={crewId} onChange={(value) => { setCrewTouched(true); setCrewId(value) }}>
                <option value={NO_CREW}>Sin cuadrilla</option>
                {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectField>}
            <Field label="Conduce desde" type="date" required value={startedAt} onChange={setStartedAt} />
          </div>
          {error && <p className="form-alert" role="alert">{error}</p>}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving || crewsLoading || Boolean(crewsError)}>{saving ? "Guardando…" : "Registrar conductor"}</Button>
            <Button onClick={onClose}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <EmptyState title="No hay cuentas de conductor por registrar" action={<Button onClick={onClose}>Cerrar</Button>}>
          <p>Todas las cuentas activas con rol Conductor ya son conductores. Crea una cuenta con rol Conductor en <strong>Cuentas de usuario</strong>; si un conductor está inactivo, actívalo desde la vista de inactivos.</p>
        </EmptyState>
      )}
    </Modal>
  )
}

/** Detalle del conductor: cuenta, cuadrilla y asignaciones de los últimos y próximos 30 días. */
export function DriverDetailModal({ driver, account, crewName, onClose }: {
  driver: Driver
  account: User | undefined
  crewName: string
  onClose: () => void
}) {
  const [now] = useState(() => Date.now())
  const query = useDriverAssignments(driver, new Date(now - 30 * DAY_MS).toISOString(), new Date(now + 30 * DAY_MS).toISOString())
  const rows = query.data ?? []
  const upcoming = rows.filter((a) => isPending(a) && Date.parse(a.scheduledEndAt) >= now)
  const recent = rows.filter((a) => !upcoming.includes(a)).reverse()
  const name = account ? `${account.firstName} ${account.lastName}` : `Conductor ${driver.userAccountId.slice(-8)}`

  return (
    <Modal title={name} onClose={onClose}>
      <dl className="kv">
        <dt>Estado</dt><dd><Badge tone={driver.isActive ? "ok" : "neutral"}>{driver.isActive ? "Activo" : "Inactivo"}</Badge></dd>
        <dt>Cuadrilla</dt><dd>{crewName}</dd>
        <dt>Conduce desde</dt><dd>{fmtDate(driver.startedAt)}{driver.endedAt ? ` hasta ${fmtDate(driver.endedAt)}` : ""}</dd>
        {account && <>
          <dt>Documento</dt><dd>{account.documentType} {account.documentId}</dd>
          <dt>Correo</dt><dd>{account.email ?? "—"}</dd>
          <dt>Teléfono</dt><dd>{account.phone ?? "—"}</dd>
        </>}
      </dl>
      {query.error ? (
        <p className="form-alert" role="alert">No se pudieron consultar sus asignaciones. <Button quiet onClick={query.reload}>Reintentar</Button></p>
      ) : query.loading && !query.data ? (
        <p role="status">Cargando asignaciones…</p>
      ) : <>
        <h3 className="detail-heading">Próximas asignaciones</h3>
        {upcoming.length ? <AssignmentList rows={upcoming} /> : <p className="muted">No tiene asignaciones programadas en los próximos 30 días.</p>}
        <h3 className="detail-heading">Recorridos de los últimos 30 días</h3>
        {recent.length ? <AssignmentList rows={recent} /> : <p className="muted">Sin recorridos en los últimos 30 días.</p>}
      </>}
      <div className="actions" style={{ marginTop: 16 }}><Button onClick={onClose}>Cerrar</Button></div>
    </Modal>
  )
}

/**
 * Confirmación de `DELETE /personal/drivers/{id}`. Antes de desactivar avisa
 * de las asignaciones programadas o en curso: desactivar no las cancela.
 */
export function DeactivateDriverModal({ driver, name, onClose, onDone }: {
  driver: Driver
  name: string
  onClose: () => void
  onDone: () => void
}) {
  const [now] = useState(() => Date.now())
  // Include the driver's full active service history: an IN_PROGRESS run can
  // remain active after its scheduled end and must still be shown before deactivation.
  const query = useDriverAssignments(driver, new Date(driver.startedAt).toISOString(), new Date(now + 60 * DAY_MS).toISOString())
  const pending = (query.data ?? []).filter((a) =>
    a.assignmentStatus === "IN_PROGRESS" ||
    (a.assignmentStatus === "SCHEDULED" && Date.parse(a.scheduledEndAt) >= now),
  )
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function confirm() {
    setSaving(true)
    setError("")
    try {
      await peopleApi.deactivateDriver(driver.id)
      onDone()
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 409
        ? "El backend no permite desactivarlo mientras tenga asignaciones vigentes. Reasígnalas o cancélalas primero."
        : reason instanceof Error ? reason.message : "No se pudo desactivar el conductor.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Desactivar a ${name}`} onClose={onClose}>
      <p>Dejará de aparecer en los conductores activos y no se le podrán crear asignaciones nuevas. Su historial se conserva y puedes activarlo de nuevo.</p>
      {query.loading && !query.data && <p role="status">Revisando sus asignaciones…</p>}
      {query.error && <p className="attention">No se pudieron revisar sus asignaciones; verifica en Gestión de operación antes de continuar.</p>}
      {pending.length > 0 && (
        <div className="attention" role="alert">
          <strong>{pending.length === 1
            ? "Tiene 1 asignación programada en los próximos 60 días o un recorrido que sigue en curso."
            : `Tiene ${pending.length} asignaciones programadas en los próximos 60 días o recorridos que siguen en curso.`}</strong>
          <p>Desactivarlo no las cancela: reasígnalas o cancélalas en Gestión de operación.</p>
          <AssignmentList rows={pending} />
        </div>
      )}
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 16 }}>
        <Button primary onClick={() => void confirm()} disabled={saving || (query.loading && !query.data)}>{saving ? "Desactivando…" : "Desactivar conductor"}</Button>
        <Button onClick={onClose}>Cancelar</Button>
      </div>
    </Modal>
  )
}
