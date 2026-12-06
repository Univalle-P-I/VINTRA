import { FormEvent, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Modal, PageHeading, Section, SelectField, Figure } from "./ui"
import type { Column } from "./ui"
import { peopleApi, usersApi } from "./api/resources"
import type { Crew, CrewMember, Driver, CreateUser, User, UserRole } from "./api/types"
import { ApiError } from "./api/client"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { PendingQueryView, QueryView } from "./QueryFeedback"
import { useToast } from "./useToast"

type ModalKind = "crew" | "member" | "user" | null
const NO_CREW = ""
const FIELD_MESSAGES: Record<string, string> = {
  name: "Escribe un nombre de 1 a 100 caracteres.",
  fullName: "Escribe el nombre completo (máximo 120 caracteres).",
  crewId: "Selecciona una cuadrilla válida.",
  documentId: "Escribe un documento válido (máximo 20 caracteres).",
  firstName: "Escribe los nombres (máximo 80 caracteres).",
  lastName: "Escribe los apellidos (máximo 80 caracteres).",
  email: "Escribe un correo válido.",
  phone: "El teléfono admite máximo 20 caracteres.",
  userRole: "Selecciona un rol válido.",
}
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { dateStyle: "medium" })
const ROLE_LABEL: Record<UserRole, string> = { ADMIN: "Administrador", OP: "Jefe de operaciones", DRIVER: "Conductor" }
const BLANK_USER: CreateUser = { documentType: "CC", documentId: "", firstName: "", lastName: "", email: "", phone: "", userRole: "OP", userStatus: "ACTIVE", isActive: true }
/** El contrato solo entrega el id de la cuenta; el nombre llegará con `GET /users`. */
const shortId = (id: string) => id.slice(-8)

export default function PeoplePanel({ canManage = true }: { canManage?: boolean }) {
  const crewsQuery = useApiQuery(peopleApi.listCrews)
  const membersQuery = useApiQuery(peopleApi.listCrewMembers)
  const driversQuery = useApiQuery(peopleApi.listDrivers)
  const [userSearch, setUserSearch] = useState("")
  const [userRole, setUserRole] = useState<UserRole | "">("")
  const userQueryKey = `${canManage}|${userSearch.trim()}|${userRole}`
  const usersQuery = useApiQuery(() => canManage && usersApi?.listUsers
    ? usersApi.listUsers({ q: userSearch.trim() || undefined, userRole: userRole || undefined })
    : Promise.reject(new ApiError(404, "NOT_FOUND")), userQueryKey)
  const crews = useMemo(() => crewsQuery.data ?? [], [crewsQuery.data])
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data])
  const drivers = useMemo(() => driversQuery.data ?? [], [driversQuery.data])

  const [search, setSearch] = useState("")
  const [crewFilter, setCrewFilter] = useState("Todas")
  const [modal, setModal] = useState<ModalKind>(null)
  const [crewName, setCrewName] = useState("")
  const [memberDraft, setMemberDraft] = useState({ fullName: "", crewId: NO_CREW })
  const [driverTarget, setDriverTarget] = useState<Driver | null>(null)
  const [userDraft, setUserDraft] = useState<CreateUser>(BLANK_USER)
  const [userErrors, setUserErrors] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const { show, toast } = useToast()

  const activeCrews = crews.filter((c) => c.isActive)
  const crewLabel = (id: string | null) => (id ? crews.find((c) => c.id === id)?.name ?? "Cuadrilla no encontrada" : "Sin cuadrilla")

  const filteredMembers = useMemo(() => members.filter((m) => {
    const q = search.trim().toLowerCase()
    return (!q || m.fullName.toLowerCase().includes(q)) &&
      (crewFilter === "Todas" || (crewFilter === "Sin cuadrilla" ? m.crewId === null : m.crewId === crewFilter))
  }), [members, search, crewFilter])

  function close() { setModal(null); setCrewName(""); setMemberDraft({ fullName: "", crewId: NO_CREW }); setUserDraft(BLANK_USER); setUserErrors({}); setErrors({}) }

  /** Ejecuta la creación y traduce los errores del backend a los campos del formulario. */
  async function submit(work: () => Promise<unknown>, done: () => void) {
    setSaving(true)
    try {
      await work()
      done()
    } catch (error) {
      setErrors({ ...fieldErrors(error, FIELD_MESSAGES), form: error instanceof Error ? error.message : "" })
    } finally {
      setSaving(false)
    }
  }

  function saveCrew(e: FormEvent) {
    e.preventDefault()
    const name = crewName.trim()
    // El backend admite nombres repetidos; se evita aquí para no confundir cuadrillas.
    if (!name) return setErrors({ name: "Escribe un nombre para la cuadrilla." })
    if (crews.some((c) => c.name.toLowerCase() === name.toLowerCase())) return setErrors({ name: "Ya existe una cuadrilla con ese nombre." })
    void submit(() => peopleApi.createCrew({ name }), () => { close(); show(`Cuadrilla ${name} creada.`); crewsQuery.reload() })
  }

  function saveMember(e: FormEvent) {
    e.preventDefault()
    const fullName = memberDraft.fullName.trim()
    if (!fullName) return setErrors({ fullName: "Escribe el nombre completo." })
    void submit(
      () => peopleApi.createCrewMember({ fullName, crewId: memberDraft.crewId || null }),
      () => { close(); show(`${fullName} fue registrado.`); membersQuery.reload() },
    )
  }

  function saveUser(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const draft = { ...userDraft, documentId: userDraft.documentId.trim(), firstName: userDraft.firstName.trim(), lastName: userDraft.lastName.trim(), email: userDraft.email.trim(), phone: userDraft.phone?.trim() || null }
    if (!draft.documentId || draft.documentId.length > 20) next.documentId = FIELD_MESSAGES.documentId
    if (!draft.firstName || draft.firstName.length > 80) next.firstName = FIELD_MESSAGES.firstName
    if (!draft.lastName || draft.lastName.length > 80) next.lastName = FIELD_MESSAGES.lastName
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email) || draft.email.length > 254) next.email = FIELD_MESSAGES.email
    if (draft.phone && draft.phone.length > 20) next.phone = FIELD_MESSAGES.phone
    setUserErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    void usersApi.createUser(draft).then(() => {
      close()
      show(`Cuenta de ${draft.firstName} ${draft.lastName} creada.`)
      usersQuery.reload()
    }).catch((error: unknown) => {
      const servicePending = error instanceof ApiError && error.status === 404
      setUserErrors({
        ...fieldErrors(error, FIELD_MESSAGES),
        form: servicePending ? "La creación de cuentas aún está pendiente de implementación en el backend." : error instanceof Error ? error.message : "No se pudo crear la cuenta.",
      })
    }).finally(() => setSaving(false))
  }

  const crewColumns: Column<Crew>[] = [
    { header: "Cuadrilla", render: (c) => <strong>{c.name}</strong> },
    { header: "Integrantes", numeric: true, render: (c) => members.filter((m) => m.crewId === c.id && m.isActive).length },
    { header: "Conductores", numeric: true, render: (c) => drivers.filter((d) => d.crewId === c.id && d.isActive).length },
    { header: "Estado", render: (c) => <Badge tone={c.isActive ? "ok" : "neutral"}>{c.isActive ? "Activa" : "Inactiva"}</Badge> },
  ]
  const memberColumns: Column<CrewMember>[] = [
    { header: "Nombre", render: (m) => <strong>{m.fullName}</strong> },
    { header: "Cuadrilla", render: (m) => crewLabel(m.crewId) },
    { header: "Estado", render: (m) => <Badge tone={m.isActive ? "ok" : "neutral"}>{m.isActive ? "Activo" : "Inactivo"}</Badge> },
  ]
  const driverColumns: Column<Driver>[] = [
    { header: "Conductor", render: (d) => {
      const account = usersQuery.data?.find((user) => user.id === d.userAccountId)
      return account ? <><strong>{account.firstName} {account.lastName}</strong> <code title={d.userAccountId}>{shortId(d.userAccountId)}</code></> : <code title={d.userAccountId}>{shortId(d.userAccountId)}</code>
    } },
    { header: "Cuadrilla", render: (d) => crewLabel(d.crewId) },
    { header: "Desde", render: (d) => fmtDate(d.startedAt) },
    { header: "Estado", render: (d) => <Badge tone={d.isActive ? "ok" : "neutral"}>{d.isActive ? "Activo" : "Inactivo"}</Badge> },
    ...(canManage ? [{ header: "Acciones", render: (d: Driver) => <Button quiet onClick={() => setDriverTarget(d)}>Cambiar cuadrilla</Button> }] : []),
  ]
  const userColumns: Column<User>[] = [
    { header: "Nombre", render: (u) => <strong>{u.firstName} {u.lastName}</strong> },
    { header: "Documento", render: (u) => `${u.documentType} ${u.documentId}` },
    { header: "Correo", render: (u) => u.email ?? "—" },
    { header: "Rol", render: (u) => ROLE_LABEL[u.userRole] },
    { header: "Estado", render: (u) => <Badge tone={u.isActive && u.userStatus === "ACTIVE" ? "ok" : "neutral"}>{u.isActive && u.userStatus === "ACTIVE" ? "Activa" : "Inactiva"}</Badge> },
  ]

  return <>
    <PageHeading
      title="Gestión de personal"
      description="Organiza las cuadrillas de recolección, sus integrantes y los conductores que las acompañan."
      action={canManage ? <div className="actions">
        <Button icon="plus" primary onClick={() => setModal("crew")}>Crear cuadrilla</Button>
        <Button onClick={() => { setMemberDraft({ fullName: "", crewId: activeCrews[0]?.id ?? NO_CREW }); setModal("member") }}>Registrar integrante</Button>
      </div> : undefined}
    />
    {crewsQuery.data && membersQuery.data && driversQuery.data && <div className="figures">
      <Figure lead label="Cuadrillas activas" value={activeCrews.length} />
      <Figure label="Integrantes activos" value={members.filter((m) => m.isActive).length} />
      <Figure label="Conductores activos" value={drivers.filter((d) => d.isActive).length} />
    </div>}

    <Section title="Cuadrillas" subtitle="En una asignación la cuadrilla se deduce del conductor; por eso cada conductor debe pertenecer a una.">
      <QueryView query={crewsQuery} what="las cuadrillas">
        {() => <DataTable caption="Cuadrillas" columns={crewColumns} rows={crews} empty={
          <EmptyState title="Todavía no hay cuadrillas" action={canManage ? <Button primary onClick={() => setModal("crew")}>Crear la primera cuadrilla</Button> : undefined}>
            <p>Una cuadrilla agrupa a los integrantes que trabajan con un conductor.</p>
          </EmptyState>} />}
      </QueryView>
    </Section>

    <Section title="Integrantes de cuadrilla" subtitle="Personas que apoyan la recolección; no tienen cuenta en VINTRA.">
      <div className="filters">
        <Field label="Buscar" value={search} onChange={setSearch} placeholder="Nombre" />
        <SelectField label="Cuadrilla" value={crewFilter} onChange={setCrewFilter}>
          <option>Todas</option><option>Sin cuadrilla</option>
          {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
      </div>
      <QueryView query={membersQuery} what="los integrantes">
        {() => <DataTable caption="Integrantes de cuadrilla" columns={memberColumns} rows={filteredMembers} empty={
          <EmptyState title={members.length ? "Nadie coincide con la búsqueda" : "Todavía no hay integrantes registrados"}>
            <p>{members.length ? "Prueba con otro nombre o cambia la cuadrilla." : "Registra a los integrantes y asígnalos a una cuadrilla."}</p>
          </EmptyState>} />}
      </QueryView>
    </Section>

    <Section title="Conductores" subtitle="Cada conductor es una cuenta de VINTRA con perfil de conductor.">
      <QueryView query={driversQuery} what="los conductores">
        {() => <DataTable caption="Conductores" columns={driverColumns} rows={drivers} empty={
          <EmptyState title="Todavía no hay conductores"><p>Un conductor se registra a partir de una cuenta de usuario existente.</p></EmptyState>} />}
      </QueryView>
    </Section>

    {canManage && <Section title="Cuentas de usuario" subtitle="Quién puede ingresar a VINTRA y con qué rol: administrador, jefe de operaciones o conductor.">
      {canManage && <div className="actions" style={{ marginBottom: 16 }}><Button primary icon="plus" onClick={() => setModal("user")}>Crear cuenta</Button></div>}
      <div className="filters">
        <Field label="Buscar cuenta" value={userSearch} onChange={setUserSearch} placeholder="Nombre o documento" />
        <SelectField label="Rol" value={userRole} onChange={(value) => setUserRole(value as UserRole | "")}>
          <option value="">Todos</option><option value="ADMIN">Administrador</option><option value="OP">Jefe de operaciones</option><option value="DRIVER">Conductor</option>
        </SelectField>
      </div>
      <PendingQueryView query={usersQuery} what="las cuentas" title="La gestión de cuentas aún no está disponible" operations={["GET /users", "POST /users"]}>
        {(users) => <DataTable caption="Cuentas de usuario" columns={userColumns} rows={users} empty={<EmptyState title="No hay cuentas que coincidan"><p>Cambia la búsqueda o el filtro de rol.</p></EmptyState>} />}
      </PendingQueryView>
      {modal === "user" && (
        <Modal title="Crear cuenta" onClose={close}>
          <form noValidate onSubmit={saveUser}>
            <div className="form-grid">
              <div className="field"><span className="field-label">Tipo de documento</span><p>CC · Cédula de ciudadanía</p></div>
              <Field label="Número de documento" required value={userDraft.documentId} onChange={(v) => setUserDraft((d) => ({ ...d, documentId: v }))} error={userErrors.documentId} />
              <Field label="Nombres" required value={userDraft.firstName} onChange={(v) => setUserDraft((d) => ({ ...d, firstName: v }))} error={userErrors.firstName} />
              <Field label="Apellidos" required value={userDraft.lastName} onChange={(v) => setUserDraft((d) => ({ ...d, lastName: v }))} error={userErrors.lastName} />
              <Field label="Correo electrónico" required type="email" value={userDraft.email ?? ""} onChange={(v) => setUserDraft((d) => ({ ...d, email: v }))} error={userErrors.email} />
              <Field label="Teléfono (opcional)" type="tel" value={userDraft.phone ?? ""} onChange={(v) => setUserDraft((d) => ({ ...d, phone: v }))} error={userErrors.phone} />
              <SelectField label="Rol" required value={userDraft.userRole} onChange={(v) => setUserDraft((d) => ({ ...d, userRole: v as UserRole }))}>
                <option value="ADMIN">Administrador</option><option value="OP">Jefe de operaciones</option><option value="DRIVER">Conductor</option>
              </SelectField>
            </div>
            {userErrors.form && <p className="form-alert" role="alert">{userErrors.form}</p>}
            <div className="actions" style={{ marginTop: 16 }}><Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear cuenta"}</Button><Button onClick={close}>Cancelar</Button></div>
          </form>
        </Modal>
      )}
    </Section>}

    {modal === "crew" && (
      <Modal title="Crear cuadrilla" onClose={close}>
        <form noValidate onSubmit={saveCrew}>
          <Field label="Nombre de la cuadrilla" value={crewName} onChange={setCrewName} error={errors.name} required />
          {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Crear cuadrilla"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    )}
    {modal === "member" && (
      <Modal title="Registrar integrante" onClose={close}>
        <form noValidate onSubmit={saveMember}>
          <div className="form-grid">
            <Field autoComplete="name" label="Nombre completo" required value={memberDraft.fullName} onChange={(v) => setMemberDraft((d) => ({ ...d, fullName: v }))} error={errors.fullName} />
            <SelectField label="Cuadrilla" value={memberDraft.crewId} onChange={(v) => setMemberDraft((d) => ({ ...d, crewId: v }))} error={errors.crewId}>
              <option value={NO_CREW}>Sin cuadrilla</option>
              {activeCrews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          </div>
          {errors.form && <p className="form-alert" role="alert">{errors.form}</p>}
          <div className="actions" style={{ marginTop: 16 }}>
            <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Registrar integrante"}</Button>
            <Button onClick={close}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    )}
    {driverTarget && (
      <DriverCrewModal
        driver={driverTarget}
        crews={activeCrews}
        onClose={() => setDriverTarget(null)}
        onSaved={() => { setDriverTarget(null); show("Cuadrilla del conductor actualizada."); driversQuery.reload() }}
      />
    )}
    {toast}
  </>
}

/** `PATCH /personal/drivers/{id}` con `crewId`: une o separa al conductor de una cuadrilla. */
function DriverCrewModal({ driver, crews, onClose, onSaved }: { driver: Driver; crews: Crew[]; onClose: () => void; onSaved: () => void }) {
  const [crewId, setCrewId] = useState(driver.crewId ?? NO_CREW)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await peopleApi.updateDriver(driver.id, { crewId: crewId || null })
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Cuadrilla del conductor ${shortId(driver.userAccountId)}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <SelectField label="Cuadrilla" value={crewId} onChange={setCrewId}>
          <option value={NO_CREW}>Sin cuadrilla</option>
          {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}
