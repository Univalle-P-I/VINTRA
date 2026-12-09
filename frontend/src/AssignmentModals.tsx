import { useState } from "react"
import { Badge, Button, Modal } from "./ui"
import { ApiError } from "./api/client"
import { operationsApi } from "./api/resources"
import type { Assignment, AssignmentLog, AssignmentStatus, UpdateAssignment } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { CONFLICT_LABEL, STATUS_LABEL, STATUS_TONE } from "./assignments"

const fmt = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "—"
const ACTION_LABEL: Record<AssignmentLog["action"], string> = {
  CREATE: "Creada", UPDATE: "Actualizada", DELETE: "Eliminada", SOFT_DELETE: "Desactivada", RESTORE: "Restaurada",
}
const FIELD_LABEL: Record<string, string> = {
  assignment_status: "Estado", started_at: "Inicio real", ended_at: "Fin real", is_active: "Activa",
  scheduled_start_at: "Inicio programado", scheduled_end_at: "Fin programado", vehicle_id: "Vehículo", driver_id: "Conductor",
}

/** Campos que cambiaron en una entrada de `assignment_log`, con nombres legibles. */
function changedFields(entry: AssignmentLog): string[] {
  if (entry.action !== "UPDATE" || !entry.old || !entry.new) return []
  const before = entry.old as Record<string, unknown>
  const after = entry.new as Record<string, unknown>
  return Object.keys(after)
    .filter((key) => key in FIELD_LABEL && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => {
      const value = after[key]
      // Los ids no dicen nada a quien lee: basta con saber que cambió.
      if (key.endsWith("_id")) return `${FIELD_LABEL[key]} cambiado`
      const shown = key === "assignment_status" && typeof value === "string" && value in STATUS_LABEL
        ? STATUS_LABEL[value as AssignmentStatus]
        : typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) ? fmt(value)
        : value === true ? "Sí" : value === false ? "No" : String(value ?? "—")
      return `${FIELD_LABEL[key]}: ${shown}`
    })
}

function execution(a: Assignment): string {
  if (!a.startedAt) return "Sin iniciar"
  return a.endedAt ? `${fmt(a.startedAt)} – ${fmt(a.endedAt)}` : `Desde ${fmt(a.startedAt)}, sin finalizar`
}

/**
 * Detalle de una asignación: la orden de trabajo (`GET …/work-order`, con el
 * nombre del conductor, la cuadrilla, el vehículo y los barrios) y el historial
 * de cambios (`GET …/history`). Una asignación cancelada no tiene orden de
 * trabajo (el backend responde 409), así que solo se muestra su historial.
 */
export function AssignmentDetailModal({ assignment, driverLabel, onClose }: {
  assignment: Assignment
  driverLabel: string
  onClose: () => void
}) {
  const hasWorkOrder = assignment.isActive && assignment.assignmentStatus !== "CANCELLED"
  const order = useApiQuery(
    () => hasWorkOrder ? operationsApi.getWorkOrder(assignment.id) : Promise.resolve(null),
    `${assignment.id}|${hasWorkOrder}`,
  )
  const history = useApiQuery(() => operationsApi.getAssignmentHistory(assignment.id), assignment.id)
  const wo = order.data

  return (
    <Modal title={assignment.microroute?.name ?? "Asignación"} onClose={onClose}>
      <dl className="kv">
        <dt>Estado</dt><dd><Badge tone={STATUS_TONE[assignment.assignmentStatus]}>{STATUS_LABEL[assignment.assignmentStatus]}</Badge></dd>
        <dt>Conductor</dt><dd>{wo?.driver.fullName ?? driverLabel}</dd>
        <dt>Programada</dt><dd>{fmt(assignment.scheduledStartAt)} – {fmt(assignment.scheduledEndAt)}</dd>
        <dt>Ejecución real</dt><dd>{execution(assignment)}</dd>
        <dt>Vehículo</dt><dd>{wo ? `${wo.vehicle.plate} · ${wo.vehicle.type.name} · ${wo.vehicle.capacityKg} kg` : assignment.vehicle?.plate ?? "—"}</dd>
        <dt>Cuadrilla</dt><dd>{wo?.crew ? `${wo.crew.name}${wo.crew.members.length ? ` · ${wo.crew.members.map((m) => m.fullName).join(", ")}` : ""}` : assignment.crew?.name ?? "Sin cuadrilla"}</dd>
        {wo && <><dt>Ruta</dt><dd>{wo.route.macroRouteName} › {wo.route.name} ({wo.route.code})</dd></>}
        {wo && wo.route.neighborhoods.length > 0 && <><dt>Barrios</dt><dd>{[...wo.route.neighborhoods].sort((a, b) => a.orderVisit - b.orderVisit).map((n) => n.neighborhood?.name ?? "Barrio").join(" → ")}</dd></>}
        {assignment.conflicts?.length ? <><dt>Revisión</dt><dd>{assignment.conflicts.map((c) => <Badge key={c} tone="warn">{CONFLICT_LABEL[c] ?? c}</Badge>)}</dd></> : null}
      </dl>
      {order.error && <p className="attention">No se pudo cargar la orden de trabajo. <Button quiet onClick={order.reload}>Reintentar</Button></p>}

      <h3 className="detail-heading">Historial de cambios</h3>
      {history.error ? (
        <p className="attention">No se pudo cargar el historial. <Button quiet onClick={history.reload}>Reintentar</Button></p>
      ) : !history.data ? (
        <p role="status">Cargando historial…</p>
      ) : history.data.length ? (
        <ul className="plain-list">
          {history.data.map((entry) => {
            const changes = changedFields(entry)
            return <li key={entry.id}><b>{fmt(entry.createdAt)}</b> · {ACTION_LABEL[entry.action]}{changes.length ? ` · ${changes.join(", ")}` : ""}</li>
          })}
        </ul>
      ) : <p className="muted">Sin cambios registrados.</p>}
      <div className="actions" style={{ marginTop: 16 }}><Button onClick={onClose}>Cerrar</Button></div>
    </Modal>
  )
}

const CONFIRM_TEXT: Partial<Record<AssignmentStatus, { title: string; body: string; cta: string }>> = {
  IN_PROGRESS: { title: "Iniciar recorrido", body: "Se marcará como En curso y se registrará la hora de inicio real.", cta: "Iniciar" },
  COMPLETED: { title: "Finalizar recorrido", body: "Se marcará como Completada y se registrará la hora de fin real. No se puede deshacer.", cta: "Finalizar" },
  CANCELLED: { title: "Cancelar asignación", body: "Se liberan el conductor, la cuadrilla y el vehículo para ese horario. No se puede deshacer.", cta: "Cancelar asignación" },
}

/**
 * Cambio de estado con `PATCH /assignments/{id}`. Iniciar registra `startedAt`;
 * finalizar registra `endedAt` (y `startedAt` si faltaba, porque el backend
 * exige ambos y en orden).
 */
export function AssignmentStatusModal({ assignment, to, onClose, onSaved }: {
  assignment: Assignment
  to: AssignmentStatus
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const text = CONFIRM_TEXT[to] ?? { title: "Cambiar estado", body: "", cta: "Guardar" }

  async function confirm() {
    const now = new Date().toISOString()
    const body: UpdateAssignment = { assignmentStatus: to }
    if (to === "IN_PROGRESS" && !assignment.startedAt) body.startedAt = now
    if (to === "COMPLETED") {
      body.endedAt = now
      if (!assignment.startedAt) body.startedAt = now
    }
    setSaving(true)
    setError("")
    try {
      await operationsApi.updateAssignment(assignment.id, body)
      onSaved(`Asignación ${STATUS_LABEL[to].toLowerCase()}.`)
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 409
        ? "El backend no permite ese cambio: otra persona pudo actualizar la asignación o se cruza con otra. Recarga la lista."
        : reason instanceof Error ? reason.message : "No se pudo actualizar la asignación.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={text.title} onClose={onClose}>
      <p><strong>{assignment.microroute?.name ?? "Asignación"}</strong> · {fmt(assignment.scheduledStartAt)} · Vehículo {assignment.vehicle?.plate ?? "—"}</p>
      <p>{text.body}</p>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions" style={{ marginTop: 16 }}>
        <Button primary onClick={() => void confirm()} disabled={saving}>{saving ? "Guardando…" : text.cta}</Button>
        <Button onClick={onClose}>Volver</Button>
      </div>
    </Modal>
  )
}
