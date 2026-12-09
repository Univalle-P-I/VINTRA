import { FormEvent, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Modal, PageHeading, Section, SelectField } from "./ui"
import type { Column } from "./ui"
import { ApiError } from "./api/client"
import { fleetApi, operationsApi, peopleApi, routesApi, schedulesApi, usersApi } from "./api/resources"
import type { Assignment, AssignmentStatus, CreateAssignment, Driver, User } from "./api/types"
import { useApiQuery } from "./api/useApiQuery"
import { LoadError, PendingQueryView } from "./QueryFeedback"
import { useOperationalMapData } from "./route-map"
import { OperationalMapView } from "./RolePanels"
import { localDateKey } from "./domain"
import { CONFLICT_LABEL, STATUS_ACTIONS, STATUS_LABEL, STATUS_TONE, availabilityCovers, dayRange } from "./assignments"
import { AssignmentDetailModal, AssignmentStatusModal } from "./AssignmentModals"
import { driverName } from "./drivers"
import { useToast } from "./useToast"

const PAGE_LIMIT = 100
const fmt = (iso: string) => new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })

function Metric({ label, value, note, lead = false }: { label: string; value: number | undefined; note?: string; lead?: boolean }) {
  return <div className={lead ? "figure figure--lead" : "figure"}>
    <strong aria-label={`${label}: ${value ?? "sin dato"}`}>{value ?? "—"}</strong>
    <span>{label}</span>
    {(note || value === undefined) && <span className="figure-note">{note ?? "Cargando…"}</span>}
  </div>
}

const queryNote = (error: ApiError | null) => error ? (error.status === 404 ? "Servicio pendiente" : "No se pudo cargar") : undefined

function dayOfWeek(date: string): number {
  const [year, month, day] = date.split("-").map(Number)
  const dayNumber = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return dayNumber === 0 ? 7 : dayNumber
}

/**
 * `canReadAccounts`: solo ADMIN puede consultar `GET /users`, de donde salen
 * los nombres de los conductores; los demás ven el final del id de la cuenta.
 */
export default function OperationsPanel({ canManage = true, canReadAccounts = false }: { canManage?: boolean; canReadAccounts?: boolean }) {
  const [filters, setFilters] = useState({ date: "", crewId: "", vehicleId: "", microrouteId: "" })
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ driverId: "", vehicleId: "", date: localDateKey(), scheduleId: "" })
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const filterQuery = useMemo(() => ({
    ...(filters.date ? dayRange(filters.date) : {}),
    crewId: filters.crewId || undefined,
    vehicleId: filters.vehicleId || undefined,
    microrouteId: filters.microrouteId || undefined,
    limit: PAGE_LIMIT,
  }), [filters])
  const assignmentsQuery = useApiQuery(() => operationsApi.listAssignments(filterQuery), JSON.stringify(filterQuery))
  const crewsQuery = useApiQuery(peopleApi.listCrews)
  const vehiclesQuery = useApiQuery(fleetApi.listVehicles)
  const driversQuery = useApiQuery(peopleApi.listDrivers)
  const microroutesQuery = useApiQuery(() => routesApi.listMicroroutes())
  const schedulesQuery = useApiQuery(schedulesApi.listSchedules)
  const map = useOperationalMapData()
  const accountsQuery = useApiQuery(
    () => canReadAccounts ? usersApi.listUsers({ userRole: "DRIVER" }) : Promise.resolve([] as User[]),
    `driver-accounts|${canReadAccounts}`,
  )
  const accounts = useMemo(() => new Map((accountsQuery.data ?? []).map((account) => [account.id, account])), [accountsQuery.data])
  const driversById = useMemo(() => new Map((driversQuery.data ?? []).map((driver) => [driver.id, driver])), [driversQuery.data])
  /** Nombre del conductor de una asignación, igual que en Gestión de personal. */
  const driverLabel = (driverId: string) => {
    const driver = driversById.get(driverId)
    return driver ? driverName(driver, accounts) : `Conductor ${driverId.slice(-8)}`
  }
  const [detail, setDetail] = useState<Assignment | null>(null)
  const [statusChange, setStatusChange] = useState<{ assignment: Assignment; to: AssignmentStatus } | null>(null)
  const { show, toast } = useToast()
  const crews = crewsQuery.data ?? []
  const vehicles = vehiclesQuery.data ?? []
  const drivers = (driversQuery.data ?? []).filter((driver) => driver.isActive)
  const microroutes = microroutesQuery.data ?? []
  const schedules = schedulesQuery.data ?? []
  const activeVehicles = vehicles.filter((vehicle) => vehicle.isAssignable)
  const selectedDay = dayOfWeek(draft.date)
  const eligibleSchedules = schedules.filter((schedule) => schedule.isActive && schedule.daysOfWeek.includes(selectedDay))
  const selectedSchedule = eligibleSchedules.find((schedule) => schedule.id === draft.scheduleId)
  const microrouteScheduleId = selectedSchedule?.days?.find((day) => day.dayOfWeek === selectedDay)?.microrouteScheduleId
  const draftStart = selectedSchedule ? `${draft.date}T${selectedSchedule.startTime.slice(0, 8)}-05:00` : ""
  const draftEnd = selectedSchedule ? `${draft.date}T${selectedSchedule.endTime.slice(0, 8)}-05:00` : ""
  // Disponibilidad del conductor elegido en el horario elegido: el backend rechaza (409)
  // si ninguna ventana disponible cubre todo el intervalo.
  const availabilityKey = draft.driverId && draftStart ? `${draft.driverId}|${draftStart}|${draftEnd}` : ""
  const availabilityQuery = useApiQuery(
    () => availabilityKey
      ? peopleApi.getDriverAvailability(draft.driverId, new Date(draftStart).toISOString(), new Date(draftEnd).toISOString())
      : Promise.resolve(null),
    availabilityKey,
  )
  const driverUnavailable = Boolean(availabilityKey && availabilityQuery.data
    && !availabilityCovers(availabilityQuery.data.windows, draftStart, draftEnd))
  const setFilter = (key: keyof typeof filters) => (value: string) => setFilters((current) => ({ ...current, [key]: value }))

  function closeForm() {
    setOpen(false)
    setDraft({ driverId: "", vehicleId: "", date: localDateKey(), scheduleId: "" })
    setFormError("")
  }

  async function saveAssignment(event: FormEvent) {
    event.preventDefault()
    setFormError("")
    if (!draft.driverId || !draft.vehicleId || !draft.date || !selectedSchedule) {
      setFormError("Selecciona conductor, vehículo, fecha y horario.")
      return
    }
    if (!microrouteScheduleId) {
      setFormError("El horario seleccionado no tiene una asociación activa para el día elegido. Actualiza los horarios e intenta de nuevo.")
      return
    }
    // Colombia no tiene horario de verano: el desfase es siempre UTC−5.
    const payload: CreateAssignment = {
      driverId: draft.driverId,
      vehicleId: draft.vehicleId,
      microrouteScheduleId,
      scheduledStartAt: draftStart,
      scheduledEndAt: draftEnd,
      assignmentStatus: "SCHEDULED",
    }
    setSaving(true)
    try {
      await operationsApi.createAssignment(payload)
      closeForm()
      show("Asignación creada.")
      assignmentsQuery.reload()
    } catch (error) {
      setFormError(error instanceof ApiError && error.status === 409
        ? "La asignación se cruza con la disponibilidad de un conductor, cuadrilla o vehículo. Revisa los datos e intenta de nuevo."
        : error instanceof Error ? error.message : "No se pudo crear la asignación.")
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<Assignment>[] = [
    { header: "Microrruta", render: (a) => <strong>{a.microroute?.name ?? "—"}</strong> },
    { header: "Cuadrilla", render: (a) => a.crew?.name ?? "Sin cuadrilla" },
    { header: "Conductor", render: (a) => driverLabel(a.driverId) },
    { header: "Vehículo", render: (a) => a.vehicle?.plate ?? "—" },
    { header: "Inicio", render: (a) => fmt(a.scheduledStartAt) },
    { header: "Fin", render: (a) => fmt(a.scheduledEndAt) },
    { header: "Estado", render: (a) => <Badge tone={STATUS_TONE[a.assignmentStatus]}>{STATUS_LABEL[a.assignmentStatus]}</Badge> },
    {
      header: "Revisión",
      render: (a) => a.conflicts?.length
        ? <div className="actions">{a.conflicts.map((c) => <Badge key={c} tone="warn">{CONFLICT_LABEL[c] ?? c}</Badge>)}</div>
        : <Badge tone="ok">Sin conflictos</Badge>,
    },
    {
      header: "Acciones",
      render: (a) => <div className="actions">
        <Button quiet onClick={() => setDetail(a)}>Ver</Button>
        {canManage && a.isActive && STATUS_ACTIONS[a.assignmentStatus].map((action) =>
          <Button quiet key={action.to} onClick={() => setStatusChange({ assignment: a, to: action.to })}>{action.label}</Button>)}
      </div>,
    },
  ]

  return <>
    <PageHeading
      title="Gestión de operación"
      description="Cada asignación requiere conductor, horario de microrruta y vehículo. La cuadrilla del conductor es opcional."
      action={canManage ? <Button icon="plus" primary onClick={() => setOpen(true)}>Nueva asignación</Button> : undefined}
    />

    <div className="figures">
      <Metric lead label="Asignaciones listadas" value={assignmentsQuery.data?.length} note={queryNote(assignmentsQuery.error)} />
      <Metric label="En curso" value={assignmentsQuery.data?.filter((a) => a.assignmentStatus === "IN_PROGRESS").length} note={queryNote(assignmentsQuery.error)} />
      <Metric label="Con conflictos" value={assignmentsQuery.data?.filter((a) => a.conflicts?.length).length} note={queryNote(assignmentsQuery.error)} />
    </div>

    <Section title="Asignaciones">
      <div className="filters">
        <Field label="Fecha" type="date" value={filters.date} onChange={setFilter("date")} />
        <SelectField label="Cuadrilla" value={filters.crewId} onChange={setFilter("crewId")}><option value="">Todas</option>{crews.map((crew) => <option key={crew.id} value={crew.id}>{crew.name}</option>)}</SelectField>
        <SelectField label="Vehículo" value={filters.vehicleId} onChange={setFilter("vehicleId")}><option value="">Todos</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plate}</option>)}</SelectField>
        <SelectField label="Microrruta" value={filters.microrouteId} onChange={setFilter("microrouteId")}><option value="">Todas</option>{microroutes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}</SelectField>
      </div>
      <PendingQueryView query={assignmentsQuery} what="las asignaciones" title="Las asignaciones aún no están disponibles" operations={["GET /assignments"]}>
        {(rows) => <>
          {rows.length >= PAGE_LIMIT && <p className="muted" role="status">Se muestran hasta {PAGE_LIMIT} asignaciones. Usa los filtros para acotar la búsqueda.</p>}
          <DataTable caption="Asignaciones de operación" columns={columns} rows={rows} empty={<EmptyState title={Object.values(filters).some(Boolean) ? "Ninguna asignación coincide con los filtros" : "Todavía no hay asignaciones"}><p>Las asignaciones aparecerán aquí cuando se creen o consulten desde el sistema.</p></EmptyState>} />
        </>}
      </PendingQueryView>
    </Section>

    <Section title="Seguimiento en el mapa" subtitle="Rutas, barrios y últimas posiciones registradas (GET /map-data). El envío de posiciones GPS desde los vehículos aún está pendiente en el backend.">
      <OperationalMapView map={map} label="Mapa de seguimiento de Buenaventura" />
    </Section>

    {open && <Modal title="Nueva asignación" onClose={closeForm}>
      <form noValidate onSubmit={saveAssignment}>
        <div className="form-grid">
          <SelectField label="Conductor" required value={draft.driverId} onChange={(driverId) => setDraft((current) => ({ ...current, driverId }))}>
            <option value="">Seleccionar</option>{drivers.map((driver: Driver) => <option key={driver.id} value={driver.id}>{driverName(driver, accounts)}{driver.crewId ? ` · ${crews.find((crew) => crew.id === driver.crewId)?.name ?? "Con cuadrilla"}` : " · Sin cuadrilla"}</option>)}
          </SelectField>
          <SelectField label="Vehículo" required value={draft.vehicleId} onChange={(vehicleId) => setDraft((current) => ({ ...current, vehicleId }))}>
            <option value="">Seleccionar</option>{activeVehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plate}</option>)}
          </SelectField>
          <Field label="Fecha" required type="date" value={draft.date} onChange={(date) => setDraft((current) => ({ ...current, date, scheduleId: "" }))} />
          <SelectField label="Horario de microrruta" required value={draft.scheduleId} onChange={(scheduleId) => setDraft((current) => ({ ...current, scheduleId }))}>
            <option value="">Seleccionar</option>{eligibleSchedules.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.name ?? "Horario"} · {schedule.startTime.slice(0, 5)}–{schedule.endTime.slice(0, 5)} · {schedule.microrouteName ?? microroutes.find((route) => route.id === schedule.microrouteId)?.name ?? "Microrruta"}</option>)}
          </SelectField>
        </div>
        {driversQuery.data && !drivers.length && <p className="attention">No hay conductores activos disponibles para asignar.</p>}
        {vehiclesQuery.data && !activeVehicles.length && <p className="attention">No hay vehículos activos y disponibles.</p>}
        {schedulesQuery.data && !eligibleSchedules.length && <p className="attention">No hay horario activo para el día seleccionado.</p>}
        {driversQuery.error && <LoadError what="los conductores" error={driversQuery.error} onRetry={driversQuery.reload} />}
        {vehiclesQuery.error && <LoadError what="los vehículos" error={vehiclesQuery.error} onRetry={vehiclesQuery.reload} />}
        {schedulesQuery.error && <LoadError what="los horarios" error={schedulesQuery.error} onRetry={schedulesQuery.reload} />}
        {selectedSchedule && !microrouteScheduleId && <p className="attention">El horario no tiene una asociación activa para el día seleccionado.</p>}
        {driverUnavailable && <p className="attention" role="alert">El conductor no tiene una ventana de disponibilidad que cubra todo el horario. Regístrala en Gestión de personal → Disponibilidad, o elige otro conductor.</p>}
        {availabilityQuery.error && <p className="muted">No se pudo comprobar la disponibilidad del conductor; el sistema la verificará al guardar.</p>}
        {draft.driverId && selectedSchedule && !driverUnavailable && <p className="muted">Al guardar también se verifica la disponibilidad de los integrantes de su cuadrilla y que el vehículo no esté ocupado.</p>}
        {formError && <p className="form-alert" role="alert">{formError}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving || driverUnavailable || !microrouteScheduleId || !draft.driverId || !draft.vehicleId || !selectedSchedule}>{saving ? "Guardando…" : "Guardar asignación"}</Button>
          <Button onClick={closeForm}>Cancelar</Button>
        </div>
      </form>
    </Modal>}

    {detail && <AssignmentDetailModal assignment={detail} driverLabel={driverLabel(detail.driverId)} onClose={() => setDetail(null)} />}
    {statusChange && <AssignmentStatusModal
      assignment={statusChange.assignment}
      to={statusChange.to}
      onClose={() => setStatusChange(null)}
      onSaved={(message) => { setStatusChange(null); show(message); assignmentsQuery.reload() }}
    />}
    {toast}
  </>
}
