import { FormEvent, useState } from "react"
import { Badge, Button, Field, Modal, SelectField } from "./ui"
import { ApiError } from "./api/client"
import { ASSIGNMENTS_PAGE_LIMIT, fleetApi, operationsApi } from "./api/resources"
import type { AssignmentFilters } from "./api/resources"
import type { Assignment, UpdateVehicle, Vehicle, VehicleStatus, VehicleType } from "./api/types"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { STATUS_LABEL, STATUS_TONE as ASSIGNMENT_TONE } from "./assignments"
import { normalizePlate } from "./domain"
import { FIELD_MESSAGES, PLATE_PATTERN, STATUS_TONE, selectableTypes, splitByNow, toCapacity } from "./vehicles"

const DAY = 24 * 60 * 60 * 1000
const fmt = (iso: string) => new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })
const time = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

async function listAllAssignments(filters: AssignmentFilters): Promise<Assignment[]> {
  const assignments: Assignment[] = []
  for (let page = 1; ; page += 1) {
    const currentPage = await operationsApi.listAssignments({ ...filters, page })
    assignments.push(...currentPage)
    if (currentPage.length < ASSIGNMENTS_PAGE_LIMIT) return assignments
  }
}

/** Asignaciones del vehículo en una ventana alrededor de hoy (GET /assignments?vehicleId=…). */
function useVehicleAssignments(vehicleId: string, daysBack: number, daysAhead: number) {
  return useApiQuery<Assignment[]>(() => {
    const now = Date.now()
    return listAllAssignments({
      vehicleId,
      from: new Date(now - daysBack * DAY).toISOString(),
      to: new Date(now + daysAhead * DAY).toISOString(),
    })
  }, `${vehicleId}:${daysBack}:${daysAhead}`)
}

/**
 * Lo que queda pendiente al dar de baja un vehículo: todos los recorridos en curso,
 * aunque ya pasaran su hora de fin, y lo programado en los próximos 60 días.
 */
function usePendingAssignments(vehicleId: string, enabled: boolean) {
  return useApiQuery<Assignment[]>(async () => {
    if (!enabled) return []
    const now = Date.now()
    const [inProgress, scheduled] = await Promise.all([
      listAllAssignments({ vehicleId, assignmentStatus: "IN_PROGRESS" }),
      listAllAssignments({
        vehicleId,
        assignmentStatus: "SCHEDULED",
        from: new Date(now).toISOString(),
        to: new Date(now + 60 * DAY).toISOString(),
      }),
    ])
    // Un recorrido puede iniciar entre las dos consultas y llegar en ambas.
    return [...new Map([...inProgress, ...scheduled].map((a) => [a.id, a])).values()]
  }, `pending:${vehicleId}:${enabled}`)
}

function AssignmentList({ items }: { items: Assignment[] }) {
  return (
    <ul className="plain-list">
      {items.map((a) => (
        <li key={a.id}>
          <b>{fmt(a.scheduledStartAt)}–{time(a.scheduledEndAt)}</b>
          {" · "}{a.microroute?.name ?? "Microrruta sin nombre"}
          {a.crew && <> · {a.crew.name}</>}
          {" "}<Badge tone={ASSIGNMENT_TONE[a.assignmentStatus]}>{STATUS_LABEL[a.assignmentStatus]}</Badge>
        </li>
      ))}
    </ul>
  )
}

/** Hoja de vida: datos actuales del vehículo (GET /vehicles/{id}) y sus asignaciones de ±30 días. */
export function VehicleDetailModal({ vehicle, typeName, labelOf, onClose }: {
  vehicle: Vehicle
  typeName: (id: string) => string
  labelOf: (code: VehicleStatus) => string
  onClose: () => void
}) {
  const detailQuery = useApiQuery(() => fleetApi.getVehicle(vehicle.id), vehicle.id)
  const assignmentsQuery = useVehicleAssignments(vehicle.id, 30, 30)
  const v = detailQuery.data ?? vehicle
  const { upcoming, past } = splitByNow(assignmentsQuery.data ?? [])
  const completed = past.filter((a) => a.assignmentStatus === "COMPLETED").length

  return (
    <Modal title={`Hoja de vida · ${v.plate}`} onClose={onClose}>
      {detailQuery.error && <p className="form-alert" role="alert">No se pudo actualizar el detalle; se muestran los datos del inventario.</p>}
      <dl className="kv">
        <dt>Tipo</dt><dd>{typeName(v.vehicleTypeId)}</dd>
        <dt>Capacidad</dt><dd>{v.capacityKg} kg · {v.capacityYd3} yd³</dd>
        <dt>Estado operativo</dt>
        <dd><Badge tone={STATUS_TONE[v.vehicleStatus]}>{labelOf(v.vehicleStatus)}</Badge>{v.outOfServiceReason && <> {v.outOfServiceReason}</>}</dd>
        <dt>Asignable</dt><dd>{v.isAssignable ? "Sí" : "No"}</dd>
        <dt>Registro</dt><dd>{v.isActive ? "Activo" : "Inactivo"}</dd>
        <dt>Registrado</dt><dd>{fmt(v.createdAt)}</dd>
        <dt>Última actualización</dt><dd>{fmt(v.updatedAt)}</dd>
      </dl>

      {assignmentsQuery.loading && !assignmentsQuery.data ? <p className="muted">Cargando asignaciones…</p>
        : assignmentsQuery.error ? <p className="form-alert" role="alert">No se pudieron consultar las asignaciones del vehículo.</p>
        : <>
          <h3 className="detail-heading">Próximas asignaciones (30 días)</h3>
          {upcoming.length ? <AssignmentList items={upcoming} /> : <p className="muted">No tiene asignaciones programadas.</p>}
          <h3 className="detail-heading">Últimos 30 días</h3>
          {past.length
            ? <><p className="muted">{plural(past.length, "asignación", "asignaciones")}, {plural(completed, "completada", "completadas")}.</p><AssignmentList items={past} /></>
            : <p className="muted">Sin asignaciones en este periodo.</p>}
        </>}

      <div className="actions" style={{ marginTop: 16 }}>
        <Button onClick={onClose}>Cerrar</Button>
      </div>
    </Modal>
  )
}

/**
 * `PATCH /vehicles/{id}` (solo ADMIN): placa, tipo, capacidades y registro activo.
 * El estado operativo se sigue cambiando con «Cambiar estado», que valida las transiciones.
 */
export function VehicleEditModal({ vehicle, vehicles, types, onClose, onSaved }: {
  vehicle: Vehicle
  vehicles: readonly Vehicle[]
  types: readonly VehicleType[]
  onClose: () => void
  onSaved: (vehicle: Vehicle) => void
}) {
  const [draft, setDraft] = useState({
    plate: vehicle.plate,
    vehicleTypeId: vehicle.vehicleTypeId,
    kg: String(vehicle.capacityKg),
    yd3: String(vehicle.capacityYd3),
    active: vehicle.isActive ? "Sí" : "No",
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const deactivating = vehicle.isActive && draft.active === "No"
  const pendingQuery = usePendingAssignments(vehicle.id, deactivating)
  const pendingCheckIncomplete = deactivating
    && (pendingQuery.loading || pendingQuery.error !== null || pendingQuery.data === undefined)
  const pending = deactivating
    ? (pendingQuery.data ?? []).filter((a) => a.isActive && (a.assignmentStatus === "SCHEDULED" || a.assignmentStatus === "IN_PROGRESS"))
    : []
  const options = selectableTypes(types, vehicle.vehicleTypeId)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pendingCheckIncomplete) return
    const plate = normalizePlate(draft.plate)
    const kg = toCapacity(draft.kg), yd3 = toCapacity(draft.yd3)
    const next: Record<string, string> = {}
    if (!plate) next.plate = "Escribe la placa del vehículo."
    else if (!PLATE_PATTERN.test(plate)) next.plate = FIELD_MESSAGES.plate
    else if (vehicles.some((v) => v.id !== vehicle.id && v.plate === plate)) next.plate = "La placa ya está registrada."
    if (!Number.isFinite(kg) || kg < 0) next.capacityKg = FIELD_MESSAGES.capacityKg
    if (!Number.isFinite(yd3) || yd3 < 0) next.capacityYd3 = FIELD_MESSAGES.capacityYd3
    setErrors(next)
    if (Object.keys(next).length) return

    // Solo se envía lo que cambió; el contrato exige al menos un campo.
    const body: UpdateVehicle = {}
    if (plate !== vehicle.plate) body.plate = plate
    if (draft.vehicleTypeId !== vehicle.vehicleTypeId) body.vehicleTypeId = draft.vehicleTypeId
    if (kg !== vehicle.capacityKg) body.capacityKg = kg
    if (yd3 !== vehicle.capacityYd3) body.capacityYd3 = yd3
    const isActive = draft.active === "Sí"
    if (isActive !== vehicle.isActive) body.isActive = isActive
    if (!Object.keys(body).length) return setErrors({ form: "No hay cambios para guardar." })

    setSaving(true)
    try {
      onSaved(await fleetApi.updateVehicle(vehicle.id, body))
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setErrors({ plate: "La placa ya está registrada." })
      else if (error instanceof ApiError && error.status === 404) setErrors({ form: "El vehículo o el tipo elegido ya no existe o está inactivo. Recarga la página e inténtalo de nuevo." })
      else setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Editar vehículo ${vehicle.plate}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          <Field label="Placa" value={draft.plate} onChange={(v) => setDraft((d) => ({ ...d, plate: v }))} error={errors.plate} hint="6 caracteres; se guarda en mayúsculas y sin espacios." required />
          <SelectField label="Tipo de vehículo" value={draft.vehicleTypeId} onChange={(v) => setDraft((d) => ({ ...d, vehicleTypeId: v }))} error={errors.vehicleTypeId} required>
            {options.map((t) => <option key={t.id} value={t.id}>{t.isActive ? t.name : `${t.name} (inactivo)`}</option>)}
          </SelectField>
          <Field label="Capacidad (kg)" inputMode="decimal" value={draft.kg} onChange={(v) => setDraft((d) => ({ ...d, kg: v }))} error={errors.capacityKg} required />
          <Field label="Capacidad (yd³)" inputMode="decimal" value={draft.yd3} onChange={(v) => setDraft((d) => ({ ...d, yd3: v }))} error={errors.capacityYd3} required />
          <SelectField label="Registro activo" value={draft.active} onChange={(v) => setDraft((d) => ({ ...d, active: v }))} required>
            <option>Sí</option><option>No</option>
          </SelectField>
        </div>
        <p className="muted">El estado operativo se cambia desde «Cambiar estado», que solo ofrece las transiciones permitidas.</p>
        {deactivating && (
          <div className="attention">
            <p>Un vehículo inactivo sale del inventario y no se puede asignar a nuevas rutas.</p>
            {pendingQuery.loading && <p className="muted" role="status">Consultando asignaciones antes de permitir la baja…</p>}
            {pendingQuery.error && <>
              <p className="form-alert" role="alert">No se pudieron consultar las asignaciones. Reintenta la consulta antes de dar de baja el vehículo.</p>
              <Button onClick={pendingQuery.reload}>Reintentar consulta</Button>
            </>}
            {!pendingQuery.loading && !pendingQuery.error && pending.length > 0 && <>
              <p>Tiene {plural(pending.length, "asignación pendiente", "asignaciones pendientes")} (en curso o programadas en los próximos 60 días); revísalas en Operación:</p>
              <AssignmentList items={pending} />
            </>}
          </div>
        )}
        {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving || pendingCheckIncomplete}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}

/** `POST /vehicle-types` y `PATCH /vehicle-types/{id}` (ADMIN y OP). */
export function VehicleTypeModal({ type, types, inUse, onClose, onSaved }: {
  type: VehicleType | null
  types: readonly VehicleType[]
  inUse: number
  onClose: () => void
  onSaved: (type: VehicleType, created: boolean) => void
}) {
  const [code, setCode] = useState(type?.code ?? "")
  const [name, setName] = useState(type?.name ?? "")
  const [active, setActive] = useState(type ? (type.isActive ? "Sí" : "No") : "Sí")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const deactivating = (type?.isActive ?? true) && active === "No"

  async function submit(event: FormEvent) {
    event.preventDefault()
    const nextCode = code.trim().toUpperCase(), nextName = name.trim()
    const next: Record<string, string> = {}
    if (!nextCode) next.code = "Escribe el código del tipo."
    else if (nextCode.length > 30) next.code = FIELD_MESSAGES.code
    else if (types.some((t) => t.id !== type?.id && t.code.toUpperCase() === nextCode)) next.code = "Ya existe un tipo con ese código."
    if (!nextName) next.name = "Escribe el nombre del tipo."
    else if (nextName.length > 100) next.name = FIELD_MESSAGES.name
    setErrors(next)
    if (Object.keys(next).length) return

    const isActive = active === "Sí"
    setSaving(true)
    try {
      if (type) {
        const body: { code?: string; name?: string; isActive?: boolean } = {}
        if (nextCode !== type.code) body.code = nextCode
        if (nextName !== type.name) body.name = nextName
        if (isActive !== type.isActive) body.isActive = isActive
        if (!Object.keys(body).length) { setSaving(false); return setErrors({ form: "No hay cambios para guardar." }) }
        onSaved(await fleetApi.updateVehicleType(type.id, body), false)
      } else {
        onSaved(await fleetApi.createVehicleType({ code: nextCode, name: nextName, isActive }), true)
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setErrors({ code: "Ya existe un tipo con ese código." })
      else setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
      setSaving(false)
    }
  }

  return (
    <Modal title={type ? `Editar tipo ${type.code}` : "Nuevo tipo de vehículo"} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          <Field label="Código" value={code} onChange={setCode} error={errors.code} hint="Hasta 30 caracteres; se guarda en mayúsculas. Ej.: 7YD." required />
          <Field label="Nombre" value={name} onChange={setName} error={errors.name} hint="Hasta 100 caracteres." required />
          <SelectField label="Activo" value={active} onChange={setActive} required>
            <option>Sí</option><option>No</option>
          </SelectField>
        </div>
        {deactivating && (
          <p className="attention">
            Un tipo inactivo no se puede elegir al registrar o editar vehículos.
            {inUse > 0 && ` ${plural(inUse, "vehículo activo lo usa", "vehículos activos lo usan")} y lo conservan.`}
          </p>
        )}
        {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : type ? "Guardar cambios" : "Crear tipo"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}
