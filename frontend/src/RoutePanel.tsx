import { FormEvent, useCallback, useEffect, useMemo, useState } from "react"
import type { Feature, FeatureCollection } from "geojson"
import { Badge, Button, DataTable, EmptyState, Field, Figure, Modal, PageHeading, Section, SelectField } from "./ui"
import type { Column } from "./ui"
import { ApiError, isPendingService } from "./api/client"
import { routesApi, schedulesApi } from "./api/resources"
import type { Macroroute, Neighborhood, Schedule } from "./api/types"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { PendingQueryView, QueryView } from "./QueryFeedback"
import { parseRouteGeometry } from "./geometry"
import type { MultiLineString } from "./geometry"
import { useToast } from "./useToast"
import { ScheduleTable } from "./ScheduleTable"
import { DAYS } from "./days"
import { NO_MAP_DATA } from "./mapData"
import type { MapData } from "./mapData"
import MapView from "./MapView"

type ModalKind = "macro" | "editMacro" | "micro" | "schedule" | null
type MapPoint = [number, number]
const FIELD_MESSAGES: Record<string, string> = {
  code: "Escribe un código de hasta 30 caracteres.",
  name: "Escribe un nombre de hasta 120 caracteres.",
  geom: "El trazado no es un MultiLineString válido.",
  macrorouteId: "Selecciona una macrorruta existente.",
  microrouteId: "Selecciona una microrruta existente.",
  startTime: "Indica la hora de inicio (HH:MM).",
  endTime: "La hora de finalización debe ser posterior a la de inicio.",
  daysOfWeek: "Selecciona al menos un día.",
}
/** `CreateSchedule.name` admite máximo 20 caracteres. */
const SCHEDULE_NAME_MAX = 20

/** Convierte registros con `geom` del backend en una colección para el mapa. */
function toCollection(items: { name: string; code?: string; geom: object }[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: items.map((item) => ({
      type: "Feature",
      geometry: item.geom,
      properties: { name: item.name, detail: item.code ?? "" },
    }) as Feature),
  }
}

export default function RoutePanel({ canManage = true, canManageSchedules = canManage }: { canManage?: boolean; canManageSchedules?: boolean }) {
  const macrosQuery = useApiQuery(routesApi.listMacroroutes)
  const microsQuery = useApiQuery(() => routesApi.listMicroroutes())
  const barriosQuery = useApiQuery(routesApi.listNeighborhoods)
  const macroroutes = useMemo(() => macrosQuery.data ?? [], [macrosQuery.data])
  const microroutes = useMemo(() => microsQuery.data ?? [], [microsQuery.data])
  const schedulesQuery = useApiQuery(schedulesApi.listSchedules)
  const schedulesPending = isPendingService(schedulesQuery.error)
  const schedules = schedulesQuery.data ?? []

  const [modal, setModal] = useState<ModalKind>(null)
  const [draft, setDraft] = useState({ code: "", name: "", parent: "" })
  const [routePoints, setRoutePoints] = useState<[number, number][]>([])
  const [drawingFinished, setDrawingFinished] = useState(false)
  const [editingMacro, setEditingMacro] = useState<Macroroute | null>(null)
  const [editLines, setEditLines] = useState<MapPoint[][]>([])
  const [editLineIndex, setEditLineIndex] = useState(0)
  const [micro, setMicro] = useState("")
  const [start, setStart] = useState("06:00")
  const [end, setEnd] = useState("10:00")
  const [days, setDays] = useState<number[]>([])
  const [scheduleTarget, setScheduleTarget] = useState<Schedule | null>(null)
  const [scheduleState, setScheduleState] = useState<"all" | "active" | "inactive">("all")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [selectedMicro, setSelectedMicro] = useState("")
  const { show, toast } = useToast()

  const mapData = useMemo<MapData>(() => ({
    ...NO_MAP_DATA,
    macroroutes: toCollection(macroroutes),
    microroutes: toCollection(microroutes),
    neighborhoods: toCollection((barriosQuery.data ?? []) as Neighborhood[]),
  }), [macroroutes, microroutes, barriosQuery.data])

  const set = (key: keyof typeof draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }))
  const close = () => { setModal(null); setScheduleTarget(null); setDraft({ code: "", name: "", parent: "" }); setRoutePoints([]); setMicro(""); setDays([]); setErrors({}) }
  const close = (force = false) => {
    if (saving && !force) return
    setModal(null); setDraft({ code: "", name: "", parent: "" }); setRoutePoints([]); setDrawingFinished(false); setEditingMacro(null); setEditLines([]); setEditLineIndex(0); setMicro(""); setDays([]); setErrors({})
  }
  // UI handlers receive a click event. Never pass it as `force` to close().
  const requestClose = () => close()
  const open = (k: ModalKind) => {
    setDraft((d) => ({ ...d, parent: macroroutes[0]?.id ?? "" }))
    setMicro(microroutes[0]?.id ?? "")
    setModal(k)
  }
  const openMacroEdit = (macro: Macroroute) => {
    setEditingMacro(macro)
    setEditLines(macro.geom.coordinates.map((line) => line.map(([lng, lat]) => [lat, lng])))
    setEditLineIndex(0)
    setErrors({})
    setModal("editMacro")
  }

  /** Validación común de macro y microrrutas; devuelve el trazado si todo está bien. */
  function validate(kind: "macro" | "micro"): MultiLineString | null {
    const next: Record<string, string> = {}
    if (!draft.code.trim()) next.code = "Escribe el código de la ruta."
    if (!draft.name.trim()) next.name = "Escribe el nombre de la ruta."
    if (kind === "micro" && !draft.parent) next.macrorouteId = "Selecciona una macrorruta."
    if (routePoints.length < 2) next.geom = "Haz clic al menos en dos puntos del mapa para dibujar el trazado."
    else if (!drawingFinished) next.geom = `Finaliza el trazado antes de guardar la ${kind === "macro" ? "macrorruta" : "microrruta"}.`
    else {
      const parsed = parseRouteGeometry(JSON.stringify({
        type: "MultiLineString",
        coordinates: [routePoints.map(([lat, lng]) => [lng, lat])],
      }))
      if (!parsed.ok) next.geom = parsed.error
    }
    setErrors(next)
    if (Object.keys(next).length) return null
    return { type: "MultiLineString", coordinates: [routePoints.map(([lat, lng]) => [lng, lat] as [number, number])] }
  }

  async function submit(work: () => Promise<unknown>, done: () => void, conflict: Record<string, string> = { code: "Ya existe una ruta con ese código." }) {
    if (saving) return
    setSaving(true)
    try {
      await work()
      done()
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setErrors(conflict)
      else setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
    } finally {
      setSaving(false)
    }
  }

  function saveMacro(e: FormEvent) {
    e.preventDefault()
    const geom = validate("macro")
    if (!geom) return
    const name = draft.name.trim()
    void submit(
      () => routesApi.createMacroroute({ code: draft.code.trim(), name, geom }),
      () => { close(true); show(`Macrorruta ${name} creada.`); macrosQuery.reload() },
    )
  }

  function saveMacroEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingMacro) return
    const parsed = parseRouteGeometry(JSON.stringify({
      type: "MultiLineString",
      coordinates: editLines.map((line) => line.map(([lat, lng]) => [lng, lat])),
    }))
    if (!parsed.ok) {
      setErrors({ geom: parsed.error })
      return
    }
    const macro = editingMacro
    void submit(
      () => routesApi.updateMacrorouteGeometry(macro.id, { geom: parsed.geometry }),
      () => { close(true); show(`Geometría de la macrorruta ${macro.name} actualizada.`); macrosQuery.reload() },
    )
  }

  const updateEditPoint = useCallback((lineIndex: number, pointIndex: number, point: MapPoint) => {
    setEditLines((lines) => lines.map((line, index) =>
      index === lineIndex ? line.map((current, position) => position === pointIndex ? point : current) : line,
    ))
  }, [])

  const addEditPoint = useCallback((point: MapPoint) => {
    setEditLines((lines) => lines.map((line, index) => index === editLineIndex ? [...line, point] : line))
  }, [editLineIndex])

  const addRoutePoint = useCallback((point: MapPoint) => {
    setRoutePoints((current) => [...current, point])
  }, [])

  function saveMicro(e: FormEvent) {
    e.preventDefault()
    const geom = validate("micro")
    if (!geom) return
    const name = draft.name.trim()
    void submit(
      () => routesApi.createMicroroute({ macrorouteId: draft.parent, code: draft.code.trim(), name, geom }),
      () => { close(true); show(`Microrruta ${name} creada.`); microsQuery.reload() },
    )
  }

  function saveSchedule(e: FormEvent) {
    e.preventDefault()
    const name = draft.name.trim()
    const next: Record<string, string> = {}
    if (!name) next.name = "Escribe un nombre para el horario."
    else if (name.length > SCHEDULE_NAME_MAX) next.name = `El nombre admite máximo ${SCHEDULE_NAME_MAX} caracteres.`
    if (!micro) next.microrouteId = "Selecciona una microrruta."
    if (!start || !end || end <= start) next.endTime = FIELD_MESSAGES.endTime
    if (!days.length) next.daysOfWeek = FIELD_MESSAGES.daysOfWeek
    setErrors(next)
    if (Object.keys(next).length) return
    const body = { name, microrouteId: micro, startTime: start, endTime: end, daysOfWeek: [...days].sort((a, b) => a - b) }
    void submit(
      () => scheduleTarget ? schedulesApi.updateSchedule(scheduleTarget.id, body) : schedulesApi.createSchedule(body),
      () => { close(); show(`Horario ${name} ${scheduleTarget ? "actualizado" : "guardado"}.`); schedulesQuery.reload() },
      () => schedulesApi.createSchedule({ name, microrouteId: micro, startTime: start, endTime: end, daysOfWeek: [...days].sort((a, b) => a - b) }),
      () => { close(true); show(`Horario ${name} guardado.`); schedulesQuery.reload() },
      { form: "Ese horario se cruza con otro de la misma microrruta." },
    )
  }

  function editSchedule(schedule: Schedule) {
    setScheduleTarget(schedule)
    setDraft((current) => ({ ...current, name: schedule.name ?? "" }))
    setMicro(schedule.microrouteId)
    setStart(schedule.startTime.slice(0, 5))
    setEnd(schedule.endTime.slice(0, 5))
    setDays(schedule.daysOfWeek)
    setErrors({})
    setModal("schedule")
  }

  async function toggleSchedule(schedule: Schedule) {
    const activate = !schedule.isActive
    if (!activate && !window.confirm(`¿Desactivar “${schedule.name ?? "Horario sin nombre"}”? Se conservarán las asignaciones históricas.`)) return
    try {
      await (activate
        ? schedulesApi.updateSchedule(schedule.id, { isActive: true, microrouteId: schedule.microrouteId, daysOfWeek: schedule.daysOfWeek })
        : schedulesApi.deactivateSchedule(schedule.id))
      show(`Horario ${activate ? "activado" : "desactivado"}.`)
      schedulesQuery.reload()
    } catch (error) {
      show(error instanceof Error ? error.message : "No se pudo cambiar el estado del horario.")
    }
  }

  const macroColumns: Column<Macroroute>[] = [
    { header: "Código", render: (m) => <code>{m.code}</code> },
    { header: "Macrorruta", render: (m) => <strong>{m.name}</strong> },
    { header: "Microrrutas", render: (m) => microroutes.filter((x) => x.macrorouteId === m.id).map((x) => x.name).join(", ") || "Sin microrrutas" },
    { header: "Estado", render: (m) => <Badge tone={m.isActive ? "ok" : "neutral"}>{m.isActive ? "Activa" : "Inactiva"}</Badge> },
    ...(canManage ? [{ header: "Acciones", render: (m: Macroroute) => <Button quiet onClick={() => openMacroEdit(m)}>Editar geometría</Button> }] : []),
  ]

  const routeSketch = <>
    <div className="field">
      <span>Dibuja el trazado en el mapa</span>
      <p className="hint">Haz clic en el mapa para agregar puntos en orden. El trazado se enviará como GeoJSON MultiLineString.</p>
      <MapView data={NO_MAP_DATA} label="Mapa para dibujar el trazado" draftPoints={routePoints} onMapPoint={saving || drawingFinished ? undefined : addRoutePoint} />
      <div className="actions">
        <span role="status">{drawingFinished ? "Modo: trazado finalizado" : "Modo: dibujo activo"}</span>
        {!drawingFinished
          ? <Button disabled={saving || routePoints.length < 2} onClick={() => setDrawingFinished(true)}>Finalizar trazado</Button>
          : <Button disabled={saving} onClick={() => setDrawingFinished(false)}>Continuar dibujo</Button>}
        <Button disabled={saving || !routePoints.length} onClick={() => { setRoutePoints((points) => points.slice(0, -1)); setDrawingFinished(false) }}>Deshacer último punto</Button>
        <Button disabled={saving || !routePoints.length} onClick={() => { setRoutePoints([]); setDrawingFinished(false) }}>Limpiar trazado</Button>
      </div>
      {errors.geom && <span className="error-text" role="alert">{errors.geom}</span>}
    </div>
  </>
  const formAlert = errors.form && <p className="form-alert" role="alert">{errors.form}</p>

  return <>
    <PageHeading
      title="Gestión de rutas"
      description="Organiza las macrorrutas, las microrrutas que las componen y los horarios en que se recolecta."
      action={(canManage || canManageSchedules) ? (
        <div className="actions">
          {canManage && <>
          <Button icon="plus" primary onClick={() => open("macro")}>Nueva macrorruta</Button>
          <Button disabled={!macroroutes.length} onClick={() => open("micro")}>Nueva microrruta</Button>
          </>}
          {canManageSchedules && <Button disabled={!microroutes.length || schedulesPending} onClick={() => open("schedule")}>Programar horario</Button>}
        </div>) : undefined}
    />
    {macrosQuery.data && microsQuery.data && schedulesQuery.data && <div className="figures">
      <Figure lead label="Macrorrutas" value={macroroutes.length} />
      <Figure label="Microrrutas" value={microroutes.length} />
      <Figure label="Horarios programados" value={schedules.length} />
    </div>}

    <Section title="Mapa de cobertura" subtitle="Macrorrutas, microrrutas y barrios registrados, sobre cartografía de OpenStreetMap.">
      <QueryView query={microsQuery} what="las microrrutas">{() => null}</QueryView>
      <QueryView query={barriosQuery} what="los barrios">{() => null}</QueryView>
      <MapView data={mapData} label="Mapa de rutas de Buenaventura" />
    </Section>

    <div className="split">
      <Section title="Macrorrutas y microrrutas" subtitle="Cada microrruta pertenece a una macrorruta.">
        <QueryView query={macrosQuery} what="las macrorrutas">
          {() => <DataTable caption="Macrorrutas" columns={macroColumns} rows={macroroutes} empty={
            <EmptyState title="Todavía no hay macrorrutas" action={canManage ? <Button primary onClick={() => open("macro")}>Crear la primera macrorruta</Button> : undefined}>
              <p>Una macrorruta agrupa las microrrutas de una zona de la ciudad.</p>
            </EmptyState>} />}
        </QueryView>
      </Section>
      <Section title="Barrios atendidos" subtitle="Barrios de cada microrruta, en su orden de visita.">
        <SelectField label="Microrruta" value={selectedMicro} onChange={setSelectedMicro}>
          <option value="">Seleccionar</option>
          {microroutes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </SelectField>
        {selectedMicro
          ? barriosQuery.data === undefined
            ? <QueryView query={barriosQuery} what="los barrios disponibles">{() => null}</QueryView>
            : <MicrorouteNeighborhoods key={selectedMicro} microrouteId={selectedMicro} neighborhoods={barriosQuery.data} canManage={canManage} onSaved={() => show("Barrios y orden de visita guardados.")} />
          : <EmptyState title="Selecciona una microrruta"><p>Verás sus barrios en el orden en que se recorren.</p></EmptyState>}
      </Section>
    </div>

    <Section title="Horarios de recolección" subtitle="Días y horas en que cada microrruta presta el servicio.">
      <SelectField label="Estado del horario" value={scheduleState} onChange={(value) => setScheduleState(value as typeof scheduleState)}>
        <option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option>
      </SelectField>
      <PendingQueryView query={schedulesQuery} what="los horarios" title="Los horarios aún no están disponibles" operations={["GET /schedules", "POST /schedules"]}>
        {(items) => <ScheduleTable schedules={items.filter((item) => scheduleState === "all" || item.isActive === (scheduleState === "active"))} microroutes={microroutes} canManage={canManageSchedules} onEdit={editSchedule} onToggle={(item) => void toggleSchedule(item)} emptyText={microroutes.length ? "Programa un horario para una microrruta." : "Crea una microrruta para poder programar su horario."} />}
      </PendingQueryView>
    </Section>

    {modal === "macro" && (
      <Modal title="Nueva macrorruta" onClose={requestClose}>
        <form noValidate onSubmit={saveMacro}>
          <div className="form-grid">
            <Field label="Código" value={draft.code} onChange={set("code")} error={errors.code} hint="Identificador corto, p. ej. MAC-01." required />
            <Field label="Nombre" value={draft.name} onChange={set("name")} error={errors.name} required />
          </div>
          {routeSketch}
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear macrorruta"}</Button>
            <Button onClick={requestClose}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {modal === "editMacro" && editingMacro && (
      <Modal title={`Editar macrorruta: ${editingMacro.name}`} onClose={requestClose}>
        <form noValidate onSubmit={saveMacroEdit}>
          <div className="form-grid">
            <p><strong>Código:</strong> {editingMacro.code}</p>
            <p><strong>Estado:</strong> {editingMacro.isActive ? "Activa" : "Inactiva"}</p>
          </div>
          <div className="field">
            <strong>Modo: edición de geometría</strong>
            <p className="hint">Arrastra los vértices en el mapa o haz clic para agregar puntos a la línea seleccionada. Puedes retirar vértices con los controles accesibles.</p>
            {editLines.length > 1 && (
              <SelectField label="Línea a editar" value={String(editLineIndex)} onChange={(value) => setEditLineIndex(Number(value))}>
                {editLines.map((_, index) => <option key={index} value={index}>Línea {index + 1}</option>)}
              </SelectField>
            )}
            <MapView
              data={mapData}
              draftLines={editLines}
              activeDraftLine={editLineIndex}
              label={`Edición de geometría de ${editingMacro.name}`}
              onMapPoint={saving ? undefined : addEditPoint}
              onMoveMapPoint={saving ? undefined : updateEditPoint}
            />
            <ol className="ordered-list" aria-label="Vértices de la línea seleccionada">
              {(editLines[editLineIndex] ?? []).map(([lat, lng], index) => (
                <li key={`${editLineIndex}-${index}`}>
                  <span>Vértice {index + 1}: {lat.toFixed(5)}, {lng.toFixed(5)}</span>
                  <div className="form-grid">
                    <Field disabled={saving} label={`Latitud vértice ${index + 1}`} type="number" step="any" value={String(lat)} onChange={(value) => {
                      const next = Number(value)
                      if (value !== "" && Number.isFinite(next)) updateEditPoint(editLineIndex, index, [next, lng])
                    }} />
                    <Field disabled={saving} label={`Longitud vértice ${index + 1}`} type="number" step="any" value={String(lng)} onChange={(value) => {
                      const next = Number(value)
                      if (value !== "" && Number.isFinite(next)) updateEditPoint(editLineIndex, index, [lat, next])
                    }} />
                  </div>
                  <Button disabled={saving} quiet onClick={() => setEditLines((lines) => lines.map((line, lineIndex) => lineIndex === editLineIndex ? line.filter((_, pointIndex) => pointIndex !== index) : line))}>Quitar vértice {index + 1}</Button>
                </li>
              ))}
            </ol>
            {errors.geom && <span className="error-text" role="alert">{errors.geom}</span>}
          </div>
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
            <Button disabled={saving} onClick={requestClose}>Cancelar edición</Button>
          </div>
        </form>
      </Modal>)}
    {modal === "micro" && (
      <Modal title="Nueva microrruta" onClose={requestClose}>
        <form noValidate onSubmit={saveMicro}>
          <div className="form-grid">
            <SelectField error={errors.macrorouteId} label="Macrorruta" required value={draft.parent} onChange={set("parent")}>
              <option value="">Seleccionar</option>{macroroutes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </SelectField>
            <Field label="Código" value={draft.code} onChange={set("code")} error={errors.code} required />
            <Field label="Nombre" value={draft.name} onChange={set("name")} error={errors.name} required />
          </div>
          {routeSketch}
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear microrruta"}</Button>
            <Button onClick={requestClose}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {modal === "schedule" && (
      <Modal title={scheduleTarget ? "Editar horario" : "Programar horario"} onClose={close}>
      <Modal title="Programar horario" onClose={requestClose}>
        <form noValidate onSubmit={saveSchedule}>
          <div className="form-grid">
            <Field label="Nombre del horario" value={draft.name} onChange={set("name")} error={errors.name} placeholder="Ej.: Turno mañana" hint={`Máximo ${SCHEDULE_NAME_MAX} caracteres.`} required />
            <SelectField error={errors.microrouteId} label="Microrruta" required value={micro} onChange={setMicro}><option value="">Seleccionar</option>{microroutes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</SelectField>
            <Field label="Hora de inicio" required type="time" value={start} onChange={setStart} error={errors.startTime} />
            <Field label="Hora de finalización" required type="time" value={end} onChange={setEnd} error={errors.endTime} />
          </div>
          <fieldset style={{ border: 0, margin: "16px 0 0", padding: 0 }}>
            <legend style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>Días de la semana</legend>
            <div className="filters" style={{ marginTop: 6 }}>
              {DAYS.map((d) => (
                <label className="map-toggle" key={d.n}>
                  <input checked={days.includes(d.n)} onChange={(e) => setDays((c) => e.target.checked ? [...c, d.n] : c.filter((x) => x !== d.n))} type="checkbox" />{d.short}
                </label>))}
            </div>
            {errors.daysOfWeek && <span style={{ color: "var(--danger)", fontSize: "var(--text-xs)" }}>{errors.daysOfWeek}</span>}
          </fieldset>
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : scheduleTarget ? "Guardar cambios" : "Guardar horario"}</Button>
            <Button onClick={close}>Cancelar</Button>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar horario"}</Button>
            <Button onClick={requestClose}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {toast}
  </>
}

/** `GET /microrutas/{id}/barrios`: barrios ordenados por `orderVisit`. */
function MicrorouteNeighborhoods({ microrouteId, neighborhoods, canManage, onSaved }: { microrouteId: string; neighborhoods: Neighborhood[]; canManage: boolean; onSaved: () => void }) {
  const query = useApiQuery(() => routesApi.listMicrorouteNeighborhoods(microrouteId), microrouteId)
  const [orderedIds, setOrderedIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    if (query.data) setOrderedIds([...query.data].sort((a, b) => a.orderVisit - b.orderVisit).map((item) => item.neighborhoodId))
  }, [query.data])

  function toggle(id: string, checked: boolean) {
    setOrderedIds((current) => checked ? [...current, id] : current.filter((item) => item !== id))
  }
  function move(id: string, delta: -1 | 1) {
    setOrderedIds((current) => {
      const index = current.indexOf(id)
      const nextIndex = index + delta
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current
      const next = [...current]
      ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
      return next
    })
  }
  async function saveOrder() {
    setSaving(true)
    setError("")
    try {
      await routesApi.replaceMicrorouteNeighborhoods(microrouteId, {
        items: orderedIds.map((neighborhoodId, index) => ({ neighborhoodId, orderVisit: index + 1 })),
      })
      query.reload()
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudieron guardar los barrios.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <PendingQueryView query={query} what="los barrios" title="La consulta de barrios por microrruta no está disponible" operations={["GET /microrutas/{id}/barrios"]}>
      {(items) => items.length
        ? <>
            {canManage && <fieldset style={{ border: 0, margin: "12px 0", padding: 0 }}>
              <legend style={{ fontWeight: 600, marginBottom: 8 }}>Barrios y orden de visita</legend>
              <div style={{ display: "grid", gap: 8 }}>
                {neighborhoods.filter((n) => n.isActive).map((neighborhood) => {
                  const index = orderedIds.indexOf(neighborhood.id)
                  return <div className="panel" key={neighborhood.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: 10 }}>
                    <input aria-label={`Incluir ${neighborhood.name}`} checked={index >= 0} onChange={(e) => toggle(neighborhood.id, e.target.checked)} type="checkbox" />
                    <span style={{ flex: 1 }}>{neighborhood.name}{neighborhood.commune && <span className="muted"> · {neighborhood.commune}</span>}</span>
                    {index >= 0 && <><Badge tone="info">{index + 1}</Badge><Button quiet disabled={index === 0} onClick={() => move(neighborhood.id, -1)}>Subir</Button><Button quiet disabled={index === orderedIds.length - 1} onClick={() => move(neighborhood.id, 1)}>Bajar</Button></>}
                  </div>
                })}
              </div>
              {error && <p className="form-alert" role="alert">{error}</p>}
              <div className="actions" style={{ marginTop: 12 }}><Button primary disabled={saving} onClick={() => void saveOrder()}>{saving ? "Guardando…" : "Guardar barrios y orden"}</Button></div>
            </fieldset>}
            <ol className="ordered-list">{[...items].sort((a, b) => a.orderVisit - b.orderVisit).map((item) => (
              <li key={item.id}><strong>{item.neighborhood.name}</strong>{item.neighborhood.commune && <span className="muted"> · {item.neighborhood.commune}</span>}</li>
            ))}</ol>
          </>
        : <>
            {canManage && <fieldset style={{ border: 0, margin: "12px 0", padding: 0 }}>
              <legend style={{ fontWeight: 600, marginBottom: 8 }}>Asocia barrios a esta microrruta</legend>
              <div style={{ display: "grid", gap: 8 }}>{neighborhoods.filter((n) => n.isActive).map((neighborhood) => {
                const index = orderedIds.indexOf(neighborhood.id)
                return <div className="panel" key={neighborhood.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: 10 }}>
                  <input aria-label={`Incluir ${neighborhood.name}`} checked={index >= 0} onChange={(e) => toggle(neighborhood.id, e.target.checked)} type="checkbox" />
                  <span style={{ flex: 1 }}>{neighborhood.name}</span>
                  {index >= 0 && <><Badge tone="info">{index + 1}</Badge><Button quiet disabled={index === 0} onClick={() => move(neighborhood.id, -1)}>Subir</Button><Button quiet disabled={index === orderedIds.length - 1} onClick={() => move(neighborhood.id, 1)}>Bajar</Button></>}
                </div>
              })}</div>
              {error && <p className="form-alert" role="alert">{error}</p>}
              <div className="actions" style={{ marginTop: 12 }}><Button primary disabled={saving} onClick={() => void saveOrder()}>{saving ? "Guardando…" : "Guardar barrios"}</Button></div>
            </fieldset>}
            {!orderedIds.length && <EmptyState title="Sin barrios asociados"><p>Esta microrruta todavía no tiene barrios asignados.</p></EmptyState>}
            {orderedIds.length > 0 && <p className="muted">Orden propuesto: {orderedIds.map((id) => neighborhoods.find((item) => item.id === id)?.name ?? id).join(" → ")}</p>}
          </>}
    </PendingQueryView>
  )
}
