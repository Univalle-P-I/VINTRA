import { FormEvent, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Modal, PageHeading, Section, SelectField, Figure } from "./ui"
import type { Column } from "./ui"
import { ApiError } from "./api/client"
import { fleetApi } from "./api/resources"
import type { VehicleStatusRule } from "./api/resources"
import type { Vehicle, VehicleStatus, VehicleType } from "./api/types"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { LoadError, QueryView } from "./QueryFeedback"
import { normalizePlate } from "./domain"
import { useToast } from "./useToast"
import { VehicleDetailModal, VehicleEditModal, VehicleTypeModal } from "./FleetModals"
import { FALLBACK_LABEL, FIELD_MESSAGES, PLATE_PATTERN, STATUSES, STATUS_TONE as TONE, toCapacity, validReason, vehiclesPerType } from "./vehicles"

const blank = { plate: "", vehicleTypeId: "", status: "AVAILABLE" as VehicleStatus, kg: "", yd3: "", active: "Sí", reason: "" }

/** Tipos activos e inactivos: el inventario puede tener vehículos de un tipo ya desactivado. */
const loadAllTypes = async () => {
  const [active, inactive] = await Promise.all([fleetApi.listVehicleTypes(), fleetApi.listVehicleTypes(false)])
  return [...active, ...inactive].sort((a, b) => a.name.localeCompare(b.name, "es"))
}

/**
 * `canManage`: registrar y editar vehículos (ADMIN). `canChangeStatus`: cambiar el
 * estado operativo (ADMIN y OP). `canManageTypes`: crear y editar tipos (ADMIN y OP).
 */
export default function FleetPanel({ canManage = true, canChangeStatus = canManage, canManageTypes = canChangeStatus }: {
  canManage?: boolean
  canChangeStatus?: boolean
  canManageTypes?: boolean
}) {
  const vehiclesQuery = useApiQuery(() => fleetApi.listVehicles())
  const [registry, setRegistry] = useState<"active" | "inactive">("active")
  const inactiveQuery = useApiQuery(
    () => (registry === "inactive" ? fleetApi.listVehicles(false) : Promise.resolve([] as Vehicle[])),
    registry,
  )
  const typesQuery = useApiQuery(loadAllTypes)
  const rulesQuery = useApiQuery(fleetApi.listStatusRules)
  const vehicles = useMemo(() => vehiclesQuery.data ?? [], [vehiclesQuery.data])
  const listQuery = registry === "active" ? vehiclesQuery : inactiveQuery
  const listed = useMemo(() => listQuery.data ?? [], [listQuery.data])
  const types = typesQuery.data ?? []
  const rules = rulesQuery.data ?? []

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(blank)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [statusTarget, setStatusTarget] = useState<Vehicle | null>(null)
  const [detailTarget, setDetailTarget] = useState<Vehicle | null>(null)
  const [editTarget, setEditTarget] = useState<Vehicle | null>(null)
  const [typeTarget, setTypeTarget] = useState<VehicleType | "new" | null>(null)
  const { show, toast } = useToast()

  const labelOf = (code: VehicleStatus) => rules.find((r) => r.code === code)?.label ?? FALLBACK_LABEL[code]
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? "Tipo no encontrado"
  const activeTypes = types.filter((t) => t.isActive)
  const usage = useMemo(() => vehiclesPerType(vehicles), [vehicles])

  const filtered = useMemo(() => listed.filter((v) => {
    const q = normalizePlate(search)
    return (!q || v.plate.includes(q)) && (!statusFilter || v.vehicleStatus === statusFilter)
  }), [listed, search, statusFilter])

  const count = (s: VehicleStatus) => vehicles.filter((v) => v.vehicleStatus === s).length

  function reloadVehicles() { vehiclesQuery.reload(); inactiveQuery.reload() }
  function openForm() { setDraft({ ...blank, vehicleTypeId: activeTypes[0]?.id ?? "" }); setOpen(true) }
  function close() { setOpen(false); setDraft(blank); setErrors({}) }

  async function save(event: FormEvent) {
    event.preventDefault()
    const plate = normalizePlate(draft.plate)
    const kg = toCapacity(draft.kg), yd3 = toCapacity(draft.yd3)
    const next: Record<string, string> = {}
    if (!plate) next.plate = "Escribe la placa del vehículo."
    else if (!PLATE_PATTERN.test(plate)) next.plate = FIELD_MESSAGES.plate
    else if (vehicles.some((v) => v.plate === plate)) next.plate = "La placa ya está registrada."
    if (!draft.vehicleTypeId) next.vehicleTypeId = FIELD_MESSAGES.vehicleTypeId
    if (!Number.isFinite(kg) || kg < 0) next.capacityKg = FIELD_MESSAGES.capacityKg
    if (!Number.isFinite(yd3) || yd3 < 0) next.capacityYd3 = FIELD_MESSAGES.capacityYd3
    if (draft.status === "OUT_OF_SERVICE") {
      const problem = validReason(draft.reason)
      if (problem) next.reason = problem
    }
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    try {
      await fleetApi.createVehicle({
        plate,
        vehicleTypeId: draft.vehicleTypeId,
        vehicleStatus: draft.status,
        capacityKg: kg,
        capacityYd3: yd3,
        isActive: draft.active === "Sí",
        ...(draft.status === "OUT_OF_SERVICE" ? { reason: draft.reason.trim() } : {}),
      })
      close()
      show(`Vehículo ${plate} registrado.`)
      reloadVehicles()
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setErrors({ plate: "La placa ya está registrada." })
      else setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
    } finally {
      setSaving(false)
    }
  }

  async function toggleType(type: VehicleType) {
    try {
      const updated = await fleetApi.updateVehicleType(type.id, { isActive: !type.isActive })
      show(`Tipo ${updated.code} ${updated.isActive ? "activado" : "desactivado"}.`)
      typesQuery.reload()
    } catch (error) {
      show(error instanceof Error && error.message ? error.message : "No se pudo cambiar el tipo.")
    }
  }

  const columns: Column<Vehicle>[] = [
    { header: "Placa", render: (v) => <strong>{v.plate}</strong> },
    { header: "Tipo", render: (v) => typeName(v.vehicleTypeId) },
    { header: "Capacidad", render: (v) => `${v.capacityKg} kg · ${v.capacityYd3} yd³` },
    { header: "Estado operativo", render: (v) => <div><Badge tone={TONE[v.vehicleStatus]}>{labelOf(v.vehicleStatus)}</Badge>{v.outOfServiceReason && <small className="muted cell-note">{v.outOfServiceReason}</small>}</div> },
    { header: "Asignable", render: (v) => <Badge tone={v.isAssignable ? "ok" : "neutral"}>{v.isAssignable ? "Sí" : "No"}</Badge> },
    { header: "Registro", render: (v) => <Badge tone={v.isActive ? "ok" : "neutral"}>{v.isActive ? "Activo" : "Inactivo"}</Badge> },
    {
      header: "Acciones",
      render: (v: Vehicle) => {
        const allowed = rules.find((r) => r.code === v.vehicleStatus)?.allowedNextStatuses ?? []
        return <div className="actions actions-compact">
          <Button quiet onClick={() => setDetailTarget(v)}>Ver</Button>
          {canManage && <Button quiet onClick={() => setEditTarget(v)}>Editar</Button>}
          {canChangeStatus && v.isActive && <Button quiet disabled={!allowed.length} onClick={() => setStatusTarget(v)}>Cambiar estado</Button>}
        </div>
      },
    },
  ]

  const typeColumns: Column<VehicleType>[] = [
    { header: "Código", render: (t) => <strong>{t.code}</strong> },
    { header: "Nombre", render: (t) => t.name },
    { header: "Vehículos activos", numeric: true, render: (t) => usage.get(t.id) ?? 0 },
    { header: "Estado", render: (t) => <Badge tone={t.isActive ? "ok" : "neutral"}>{t.isActive ? "Activo" : "Inactivo"}</Badge> },
    ...(canManageTypes ? [{
      header: "Acciones",
      render: (t: VehicleType) => <div className="actions actions-compact">
        <Button quiet onClick={() => setTypeTarget(t)}>Editar</Button>
        <Button quiet onClick={() => void toggleType(t)}>{t.isActive ? "Desactivar" : "Activar"}</Button>
      </div>,
    }] : []),
  ]

  return <>
    <PageHeading
      title="Gestión de flota"
      description="Consulta qué vehículos tiene el servicio, de qué tipo son, cuánto pueden cargar y en qué estado están."
      action={canManage ? <Button icon="plus" primary disabled={!activeTypes.length} onClick={openForm}>Registrar vehículo</Button> : undefined}
    />

    {vehiclesQuery.data && <div className="figures">
      <Figure lead label="Vehículos activos" value={vehicles.length} />
      <Figure label="Disponibles" value={count("AVAILABLE")} />
      <Figure label="En servicio" value={count("IN_USE")} />
      <Figure label="Mantenimiento o fuera de servicio" value={count("MAINTENANCE") + count("OUT_OF_SERVICE")} />
    </div>}

    {typesQuery.error && <LoadError error={typesQuery.error} onRetry={typesQuery.reload} what="los tipos de vehículo" />}
    {rulesQuery.error && <LoadError error={rulesQuery.error} onRetry={rulesQuery.reload} what="las reglas de estado" />}

    <Section title="Inventario">
      <div className="filters">
        <Field label="Buscar" value={search} onChange={setSearch} placeholder="Placa" />
        <SelectField label="Estado operativo" value={statusFilter} onChange={setStatusFilter}>
          <option value="">Todos</option>{STATUSES.map((s) => <option key={s} value={s}>{labelOf(s)}</option>)}
        </SelectField>
        <SelectField label="Registro" value={registry} onChange={(v) => setRegistry(v as "active" | "inactive")}>
          <option value="active">Activos</option><option value="inactive">Inactivos</option>
        </SelectField>
      </div>
      <QueryView query={listQuery} what="los vehículos">
        {() => (
          <DataTable
            caption="Vehículos registrados"
            columns={columns}
            rows={filtered}
            empty={
              <EmptyState
                title={listed.length ? "Ningún vehículo coincide con el filtro" : registry === "inactive" ? "No hay vehículos inactivos" : "Todavía no hay vehículos registrados"}
                action={canManage && registry === "active" && !vehicles.length && activeTypes.length ? <Button primary onClick={openForm}>Registrar el primer vehículo</Button> : undefined}
              >
                <p>{listed.length ? "Prueba con otra placa o quita el filtro de estado." : registry === "inactive" ? "Los vehículos que se desactiven aparecerán aquí y se pueden reactivar con «Editar»." : "Los vehículos aparecerán aquí cuando se registren."}</p>
              </EmptyState>
            }
          />
        )}
      </QueryView>
    </Section>

    <Section title="Tipos de vehículo" subtitle="Clasifican la flota; solo los tipos activos se pueden elegir al registrar o editar un vehículo.">
      {canManageTypes && <div className="actions section-actions"><Button icon="plus" onClick={() => setTypeTarget("new")}>Nuevo tipo</Button></div>}
      <QueryView query={typesQuery} what="los tipos de vehículo">
        {() => (
          <DataTable
            caption="Tipos de vehículo"
            columns={typeColumns}
            rows={types}
            empty={<EmptyState title="Todavía no hay tipos de vehículo"><p>Crea al menos un tipo para poder registrar vehículos.</p></EmptyState>}
          />
        )}
      </QueryView>
    </Section>

    {open && (
      <Modal title="Registrar vehículo" onClose={close}>
        <form noValidate onSubmit={save}>
          <div className="form-grid">
            <Field label="Placa" value={draft.plate} onChange={(v) => setDraft((d) => ({ ...d, plate: v }))} error={errors.plate} hint="6 caracteres; se guarda en mayúsculas y sin espacios." required />
            <SelectField label="Tipo de vehículo" value={draft.vehicleTypeId} onChange={(v) => setDraft((d) => ({ ...d, vehicleTypeId: v }))} error={errors.vehicleTypeId} required>
              {activeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>
            <Field label="Capacidad (kg)" inputMode="decimal" value={draft.kg} onChange={(v) => setDraft((d) => ({ ...d, kg: v }))} error={errors.capacityKg} hint="Obligatoria; puede ser 0." required />
            <Field label="Capacidad (yd³)" inputMode="decimal" value={draft.yd3} onChange={(v) => setDraft((d) => ({ ...d, yd3: v }))} error={errors.capacityYd3} hint="Obligatoria; puede ser 0." required />
            <SelectField label="Estado operativo" value={draft.status} onChange={(v) => setDraft((d) => ({ ...d, status: v as VehicleStatus }))} required>
              {STATUSES.map((s) => <option key={s} value={s}>{labelOf(s)}</option>)}
            </SelectField>
            {draft.status === "OUT_OF_SERVICE" && <Field label="Motivo de inhabilitación" value={draft.reason} onChange={(v) => setDraft((d) => ({ ...d, reason: v }))} error={errors.reason} hint="Describe la falla mecánica u operativa; entre 5 y 500 caracteres." required />}
            <SelectField label="Registro activo" value={draft.active} onChange={(v) => setDraft((d) => ({ ...d, active: v }))} required>
              <option>Sí</option><option>No</option>
            </SelectField>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>El estado operativo describe qué hace el vehículo hoy; “Registro activo” indica si sigue en uso en el sistema.</p>
          {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar vehículo"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    )}

    {statusTarget && (
      <StatusModal
        vehicle={statusTarget}
        rule={rules.find((r) => r.code === statusTarget.vehicleStatus)}
        labelOf={labelOf}
        onClose={() => setStatusTarget(null)}
        onSaved={(updated) => { setStatusTarget(null); show(`${updated.plate}: ${labelOf(updated.vehicleStatus)}.`); reloadVehicles() }}
      />
    )}
    {detailTarget && (
      <VehicleDetailModal vehicle={detailTarget} typeName={typeName} labelOf={labelOf} onClose={() => setDetailTarget(null)} />
    )}
    {editTarget && (
      <VehicleEditModal
        vehicle={editTarget}
        vehicles={vehicles}
        types={types}
        onClose={() => setEditTarget(null)}
        onSaved={(updated) => { setEditTarget(null); show(`Vehículo ${updated.plate} actualizado.`); reloadVehicles() }}
      />
    )}
    {typeTarget && (
      <VehicleTypeModal
        type={typeTarget === "new" ? null : typeTarget}
        types={types}
        inUse={typeTarget === "new" ? 0 : usage.get(typeTarget.id) ?? 0}
        onClose={() => setTypeTarget(null)}
        onSaved={(saved, created) => { setTypeTarget(null); show(`Tipo ${saved.code} ${created ? "creado" : "actualizado"}.`); typesQuery.reload() }}
      />
    )}
    {toast}
  </>
}

/** `PATCH /vehicles/{id}/status`: solo ofrece las transiciones que permite el backend. */
function StatusModal({ vehicle, rule, labelOf, onClose, onSaved }: {
  vehicle: Vehicle
  rule: VehicleStatusRule | undefined
  labelOf: (code: VehicleStatus) => string
  onClose: () => void
  onSaved: (vehicle: Vehicle) => void
}) {
  const options = rule?.allowedNextStatuses ?? []
  const [status, setStatus] = useState<VehicleStatus>(options[0] ?? vehicle.vehicleStatus)
  const [reason, setReason] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const problem = status === "OUT_OF_SERVICE" ? validReason(reason) : undefined
    if (problem) return setErrors({ reason: problem })
    setSaving(true)
    try {
      onSaved(await fleetApi.changeVehicleStatus(vehicle.id, {
        vehicleStatus: status,
        ...(status === "OUT_OF_SERVICE" ? { reason: reason.trim() } : {}),
      }))
    } catch (error) {
      setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Cambiar estado de ${vehicle.plate}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <p className="muted">Estado actual: <strong>{labelOf(vehicle.vehicleStatus)}</strong></p>
        <div className="form-grid">
          <SelectField label="Nuevo estado" value={status} onChange={(v) => setStatus(v as VehicleStatus)} error={errors.vehicleStatus} required>
            {options.map((s) => <option key={s} value={s}>{labelOf(s)}</option>)}
          </SelectField>
          {status === "OUT_OF_SERVICE" && <Field label="Motivo de inhabilitación" value={reason} onChange={setReason} error={errors.reason} hint="Entre 5 y 500 caracteres." required />}
        </div>
        {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar estado"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}
