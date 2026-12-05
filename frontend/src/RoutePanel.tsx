import { FormEvent, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Figure, Modal, PageHeading, Section, SelectField, TextAreaField } from "./ui"
import type { Column } from "./ui"
import { ApiError, isPendingService } from "./api/client"
import { routesApi, schedulesApi } from "./api/resources"
import type { Macroroute } from "./api/types"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { PendingService, QueryView } from "./QueryFeedback"
import { parseRouteGeometry } from "./geometry"
import { useRouteMapData } from "./route-map"
import type { Feature, FeatureCollection } from "geojson"
import { Badge, Button, DataTable, EmptyState, Field, Figure, Modal, PageHeading, Section, SelectField, TextAreaField } from "./ui"
import type { Column } from "./ui"
import { ApiError } from "./api/client"
import { routesApi } from "./api/resources"
import type { Macroroute, Microroute, Neighborhood } from "./api/types"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { QueryView } from "./QueryFeedback"
import { parseRouteGeometry } from "./geometry"
import { useToast } from "./useToast"
import { ScheduleTable } from "./ScheduleTable"
import { DAYS } from "./days"
import { NO_MAP_DATA } from "./mapData"
import type { MapData } from "./mapData"
import MapView from "./MapView"

type ModalKind = "macro" | "micro" | "schedule" | null
const FIELD_MESSAGES: Record<string, string> = {
  code: "Escribe un código de hasta 30 caracteres.",
  name: "Escribe un nombre de hasta 120 caracteres.",
  geom: "El trazado no es un MultiLineString válido.",
  macrorouteId: "Selecciona una macrorruta existente.",
}
const GEOM_HINT = "GeoJSON en EPSG:4326 ([longitud, latitud]). Acepta LineString, MultiLineString, Feature o FeatureCollection."
const GEOM_EXAMPLE = '{"type":"LineString","coordinates":[[-77.03,3.88],[-77.02,3.89]]}'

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

export default function RoutePanel({ canManage = true }: { canManage?: boolean }) {
  const macrosQuery = useApiQuery(routesApi.listMacroroutes)
  const microsQuery = useApiQuery(() => routesApi.listMicroroutes())
  const barriosQuery = useApiQuery(routesApi.listNeighborhoods)
  const schedulesQuery = useApiQuery(routesApi.listSchedules)
  const macroroutes = useMemo(() => macrosQuery.data ?? [], [macrosQuery.data])
  const microroutes = useMemo(() => microsQuery.data ?? [], [microsQuery.data])
  const schedules = useMemo(() => (schedulesQuery.data ?? []).map((item) => ({
    id: item.id,
    name: item.name ?? "Horario",
    start: item.startTime.slice(0, 5),
    end: item.endTime.slice(0, 5),
    microrouteId: item.microrouteId,
    days: item.daysOfWeek,
    active: item.isActive,
  })), [schedulesQuery.data])

  const [modal, setModal] = useState<ModalKind>(null)
  const [draft, setDraft] = useState({ code: "", name: "", geom: "", parent: "" })
  const [micro, setMicro] = useState("")
  const [start, setStart] = useState("06:00")
  const [end, setEnd] = useState("10:00")
  const [days, setDays] = useState<number[]>([])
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
  const close = () => { setModal(null); setDraft({ code: "", name: "", geom: "", parent: "" }); setMicro(""); setDays([]); setErrors({}) }
  const open = (k: ModalKind) => {
    setDraft((d) => ({ ...d, parent: macroroutes[0]?.id ?? "" }))
    setMicro(microroutes[0]?.id ?? "")
    setModal(k)
  }

  /** Validación común de macro y microrrutas; devuelve el trazado si todo está bien. */
  function validate(kind: "macro" | "micro") {
    const next: Record<string, string> = {}
    if (!draft.code.trim()) next.code = "Escribe el código de la ruta."
    if (!draft.name.trim()) next.name = "Escribe el nombre de la ruta."
    if (kind === "micro" && !draft.parent) next.macrorouteId = "Selecciona una macrorruta."
    const parsed = parseRouteGeometry(draft.geom)
    if (!parsed.ok) next.geom = parsed.error
    setErrors(next)
    return Object.keys(next).length || !parsed.ok ? null : parsed.geometry
  }

  /** Guarda y traduce los errores; `conflict` es el mensaje para un 409. */
  async function submit(work: () => Promise<unknown>, done: () => void, conflict: Record<string, string> = { code: "Ya existe una ruta con ese código." }) {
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
      () => { close(); show(`Macrorruta ${name} creada.`); macrosQuery.reload() },
    )
  }

  function saveMicro(e: FormEvent) {
    e.preventDefault()
    const geom = validate("micro")
    if (!geom) return
    const name = draft.name.trim()
    void submit(
      () => routesApi.createMicroroute({ macrorouteId: draft.parent, code: draft.code.trim(), name, geom }),
      () => { close(); show(`Microrruta ${name} creada.`); microsQuery.reload() },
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
    void submit(
      () => schedulesApi.createSchedule({ name, microrouteId: micro, startTime: start, endTime: end, daysOfWeek: [...days].sort((a, b) => a - b) }),
      () => { close(); show(`Horario ${name} guardado.`); schedulesQuery.reload() },
      { form: "Ese horario se cruza con otro de la misma microrruta." },
    )
  }

  const macroColumns: Column<Macroroute>[] = [
    { header: "Código", render: (m) => <code>{m.code}</code> },
    { header: "Macrorruta", render: (m) => <strong>{m.name}</strong> },
    { header: "Microrrutas", render: (m) => microroutes.filter((x) => x.macrorouteId === m.id).map((x) => x.name).join(", ") || "Sin microrrutas" },
    { header: "Estado", render: (m) => <Badge tone={m.isActive ? "ok" : "neutral"}>{m.isActive ? "Activa" : "Inactiva"}</Badge> },
  ]

  const geomField = <TextAreaField label="Trazado (GeoJSON)" value={draft.geom} onChange={set("geom")} error={errors.geom} hint={GEOM_HINT} placeholder={GEOM_EXAMPLE} required />
  const formAlert = errors.form && <p className="form-alert" role="alert">{errors.form}</p>

  return <>
    <PageHeading
      title="Gestión de rutas"
      description="Organiza las macrorrutas, las microrrutas que las componen y los horarios en que se recolecta."
      action={canManage ? (
        <div className="actions">
          <Button icon="plus" primary onClick={() => open("macro")}>Nueva macrorruta</Button>
          <Button disabled={!macroroutes.length} onClick={() => open("micro")}>Nueva microrruta</Button>
          <Button disabled={!microroutes.length || schedulesPending} onClick={() => open("schedule")}>Programar horario</Button>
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
          ? <MicrorouteNeighborhoods microrouteId={selectedMicro} />
          : <EmptyState title="Selecciona una microrruta"><p>Verás sus barrios en el orden en que se recorren.</p></EmptyState>}
      </Section>
    </div>

    <Section title="Horarios de recolección" subtitle="Días y horas en que cada microrruta presta el servicio.">
      <QueryView query={schedulesQuery} what="los horarios">
        {() => <ScheduleTable schedules={schedules} microroutes={microroutes} emptyText={microroutes.length ? "Programa un horario para una microrruta." : "Crea una microrruta para poder programar su horario."} />}
      </QueryView>
    </Section>

    {modal === "macro" && (
      <Modal title="Nueva macrorruta" onClose={close}>
        <form noValidate onSubmit={saveMacro}>
          <div className="form-grid">
            <Field label="Código" value={draft.code} onChange={set("code")} error={errors.code} hint="Identificador corto, p. ej. MAC-01." required />
            <Field label="Nombre" value={draft.name} onChange={set("name")} error={errors.name} required />
          </div>
          {geomField}
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear macrorruta"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {modal === "micro" && (
      <Modal title="Nueva microrruta" onClose={close}>
        <form noValidate onSubmit={saveMicro}>
          <div className="form-grid">
            <SelectField error={errors.macrorouteId} label="Macrorruta" required value={draft.parent} onChange={set("parent")}>
              <option value="">Seleccionar</option>{macroroutes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </SelectField>
            <Field label="Código" value={draft.code} onChange={set("code")} error={errors.code} required />
            <Field label="Nombre" value={draft.name} onChange={set("name")} error={errors.name} required />
          </div>
          {geomField}
          {formAlert}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear microrruta"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {modal === "schedule" && (
      <Modal title="Programar horario" onClose={close}>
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
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar horario"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>)}
    {toast}
  </>
}

/** `GET /microrutas/{id}/barrios`: barrios ordenados por `orderVisit`. */
function MicrorouteNeighborhoods({ microrouteId }: { microrouteId: string }) {
  const query = useApiQuery(() => routesApi.listMicrorouteNeighborhoods(microrouteId), microrouteId)
  return (
    <QueryView query={query} what="los barrios">
      {(items) => items.length
        ? <ol className="ordered-list">
            {[...items].sort((a, b) => a.orderVisit - b.orderVisit).map((item) => (
              <li key={item.id}><strong>{item.neighborhood.name}</strong>{item.neighborhood.commune && <span className="muted"> · {item.neighborhood.commune}</span>}</li>
            ))}
          </ol>
        : <EmptyState title="Sin barrios asociados"><p>Esta microrruta todavía no tiene barrios asignados.</p></EmptyState>}
    </QueryView>
  )
}
