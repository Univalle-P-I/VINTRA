import { FormEvent, useEffect, useMemo, useState } from "react"
import { Badge, Button, DataTable, EmptyState, Field, Modal, PageHeading, Section, SelectField, Figure } from "./ui"
import type { Column } from "./ui"
import { peopleApi, usersApi } from "./api/resources"
import type { Crew, CrewMember, Driver, CreateUser, User, UserRole, AvailabilityWindow } from "./api/types"
import { ApiError } from "./api/client"
import { fieldErrors, useApiQuery } from "./api/useApiQuery"
import { PendingQueryView, QueryView } from "./QueryFeedback"
import { useToast } from "./useToast"
import { DeactivateDriverModal, DriverDetailModal, RegisterDriverModal } from "./DriverModals"
import { driverName, registrableAccounts } from "./drivers"
import { AddRoleModal, EditUserModal, ResetLinkModal, UserAccessModal } from "./UserModals"
import { canSignIn, fullName, roleLabel } from "./users"
import { fetchCurrentUser } from "./auth/auth-api"

type ModalKind = "crew" | "member" | "user" | "driver" | null
type UserAction = { kind: "edit" | "access" | "role" | "reset"; user: User }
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
const bogotaDateInput = (iso: string | null) => {
  if (!iso) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(iso))
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${value.year}-${value.month}-${value.day}`
}
const bogotaDayStart = (date: string) => new Date(`${date}T00:00:00-05:00`).toISOString()
const bogotaDayEnd = (date: string) => new Date(`${date}T23:59:59-05:00`).toISOString()
const BLANK_USER: CreateUser = { documentType: "CC", documentId: "", firstName: "", lastName: "", email: "", phone: "", userRole: "OP", userStatus: "ACTIVE", isActive: true }
/** Final del id de la cuenta: identifica al conductor cuando no se puede leer su cuenta (`GET /users` es solo para ADMIN). */
const shortId = (id: string) => id.slice(-8)

export default function PeoplePanel({ canManage = true, canManageAvailability = canManage }: { canManage?: boolean; canManageAvailability?: boolean }) {
  const [staffActive, setStaffActive] = useState(true)
  const crewsQuery = useApiQuery(() => peopleApi.listCrews(), "all")
  const membersQuery = useApiQuery(() => peopleApi.listCrewMembers(staffActive), String(staffActive))
  const driversQuery = useApiQuery(() => peopleApi.listDrivers(staffActive), String(staffActive))
  const [userSearch, setUserSearch] = useState("")
  const [userRole, setUserRole] = useState<UserRole | "">("")
  const userQueryKey = `${canManage}|${userSearch.trim()}|${userRole}`
  const usersQuery = useApiQuery(() => canManage && usersApi?.listUsers
    ? usersApi.listUsers({ q: userSearch.trim() || undefined, userRole: userRole || undefined })
    : Promise.reject(new ApiError(404, "NOT_FOUND")), userQueryKey)
  // Nombres de los conductores: consulta propia, sin los filtros del buscador de cuentas.
  const driverAccountsQuery = useApiQuery(
    () => canManage ? usersApi.listUsers({ userRole: "DRIVER" }) : Promise.resolve([] as User[]),
    `driver-accounts|${canManage}`,
  )
  // Todas las filas de conductor (activas e inactivas), para no registrar dos veces una cuenta.
  const allDriverRowsQuery = useApiQuery(
    () => canManage
      ? Promise.all([peopleApi.listDrivers(true), peopleApi.listDrivers(false)]).then(([active, inactive]) => [...active, ...inactive])
      : Promise.resolve([] as Driver[]),
    `driver-rows|${canManage}`,
  )
  // Cuenta en sesión: no se ofrece desactivarla desde aquí para no dejarse fuera.
  const meQuery = useApiQuery(() => (canManage ? fetchCurrentUser() : Promise.resolve(null)), `me|${canManage}`)
  const myId = meQuery.data?.id
  const driverAccounts = useMemo(() => new Map((driverAccountsQuery.data ?? []).map((account) => [account.id, account])), [driverAccountsQuery.data])
  const registrableDriverAccounts = useMemo(
    () => registrableAccounts(driverAccountsQuery.data ?? [], allDriverRowsQuery.data ?? []),
    [driverAccountsQuery.data, allDriverRowsQuery.data],
  )
  const crews = useMemo(() => crewsQuery.data ?? [], [crewsQuery.data])
  const visibleCrews = useMemo(() => crews.filter((crew) => crew.isActive === staffActive), [crews, staffActive])
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data])
  const drivers = useMemo(() => driversQuery.data ?? [], [driversQuery.data])

  const [search, setSearch] = useState("")
  const [crewFilter, setCrewFilter] = useState("Todas")
  const [modal, setModal] = useState<ModalKind>(null)
  const [crewName, setCrewName] = useState("")
  const [memberDraft, setMemberDraft] = useState({ fullName: "", crewId: NO_CREW })
  const [memberCrewTouched, setMemberCrewTouched] = useState(false)
  const [driverTarget, setDriverTarget] = useState<Driver | null>(null)
  const [detailTarget, setDetailTarget] = useState<Driver | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Driver | null>(null)
  const [userCrewId, setUserCrewId] = useState(NO_CREW)
  const [userCrewTouched, setUserCrewTouched] = useState(false)
  const [crewTarget, setCrewTarget] = useState<Crew | null>(null)
  const [memberTarget, setMemberTarget] = useState<CrewMember | null>(null)
  const [availabilityTarget, setAvailabilityTarget] = useState<{ kind: "driver" | "member"; id: string; label: string } | null>(null)
  const [userDraft, setUserDraft] = useState<CreateUser>(BLANK_USER)
  const [userAction, setUserAction] = useState<UserAction | null>(null)
  const [userErrors, setUserErrors] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const { show, toast } = useToast()

  const activeCrews = useMemo(() => crews.filter((c) => c.isActive), [crews])
  useEffect(() => {
    if (!userCrewTouched && !crewsQuery.loading) setUserCrewId(activeCrews[0]?.id ?? NO_CREW)
  }, [activeCrews, crewsQuery.loading, userCrewTouched])
  const crewLabel = (id: string | null) => (id ? crews.find((c) => c.id === id)?.name ?? "Cuadrilla no encontrada" : "Sin cuadrilla")

  // Si las cuadrillas llegan con el formulario ya abierto, se preselecciona la primera.
  useEffect(() => {
    if (modal !== "member" || memberCrewTouched || !activeCrews.length) return
    setMemberDraft((current) => current.crewId ? current : { ...current, crewId: activeCrews[0].id })
  }, [modal, memberCrewTouched, activeCrews])

  const filteredMembers = useMemo(() => members.filter((m) => {
    const q = search.trim().toLowerCase()
    return (!q || m.fullName.toLowerCase().includes(q)) &&
      (crewFilter === "Todas" || (crewFilter === "Sin cuadrilla" ? m.crewId === null : m.crewId === crewFilter))
  }), [members, search, crewFilter])

  function close() { setModal(null); setCrewName(""); setMemberDraft({ fullName: "", crewId: NO_CREW }); setMemberCrewTouched(false); setUserDraft(BLANK_USER); setUserCrewId(NO_CREW); setUserCrewTouched(false); setUserErrors({}); setErrors({}) }

  /** Recarga todo lo que cambia al crear, registrar, activar o desactivar un conductor. */
  function reloadDrivers() {
    driversQuery.reload()
    allDriverRowsQuery.reload()
    driverAccountsQuery.reload()
  }
  const nameOf = (driver: Driver) => driverName(driver, driverAccounts)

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
    const fullName = `${draft.firstName} ${draft.lastName}`
    void usersApi.createUser(draft).then(async (created) => {
      // Una cuenta con rol Conductor solo se puede asignar si además es conductor (`POST /personal/drivers`).
      if (draft.userRole === "DRIVER") {
        try {
          await peopleApi.createDriver({ userAccountId: created.id, crewId: userCrewId || null })
          show(`Cuenta de ${fullName} creada y registrada como conductor. Configura su disponibilidad antes de asignarle recorridos.`)
        } catch (error) {
          show(`La cuenta de ${fullName} se creó, pero no se pudo registrar como conductor (${error instanceof Error ? error.message : "error"}). Usa Registrar conductor.`)
        }
      } else {
        show(`Cuenta de ${fullName} creada.`)
      }
      close()
      usersQuery.reload()
      reloadDrivers()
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
    { header: "Integrantes", numeric: true, render: (c) => members.filter((m) => m.crewId === c.id && m.isActive === staffActive).length },
    { header: "Conductores", numeric: true, render: (c) => drivers.filter((d) => d.crewId === c.id && d.isActive === staffActive).length },
    { header: "Estado", render: (c) => <Badge tone={c.isActive ? "ok" : "neutral"}>{c.isActive ? "Activa" : "Inactiva"}</Badge> },
    ...(canManage ? [{ header: "Acciones", render: (c: Crew) => <div className="actions"><Button quiet onClick={() => setCrewTarget(c)}>Editar</Button><Button quiet onClick={() => void toggleCrew(c)}>{c.isActive ? "Desactivar" : "Activar"}</Button></div> }] : []),
  ]
  const memberColumns: Column<CrewMember>[] = [
    { header: "Nombre", render: (m) => <strong>{m.fullName}</strong> },
    { header: "Cuadrilla", render: (m) => crewLabel(m.crewId) },
    { header: "Estado", render: (m) => <Badge tone={m.isActive ? "ok" : "neutral"}>{m.isActive ? "Activo" : "Inactivo"}</Badge> },
    ...((canManage || canManageAvailability) ? [{ header: "Acciones", render: (m: CrewMember) => <div className="actions">{canManage && <><Button quiet onClick={() => setMemberTarget(m)}>Editar</Button><Button quiet onClick={() => void toggleMember(m)}>{m.isActive ? "Desactivar" : "Activar"}</Button></>}{canManageAvailability && <Button quiet onClick={() => setAvailabilityTarget({ kind: "member", id: m.id, label: m.fullName })}>Disponibilidad</Button>}</div> }] : []),
  ]
  const driverColumns: Column<Driver>[] = [
    { header: "Conductor", render: (d) => {
      const account = driverAccounts.get(d.userAccountId)
      return account ? <><strong>{account.firstName} {account.lastName}</strong> <code title={d.userAccountId}>{shortId(d.userAccountId)}</code></> : <code title={d.userAccountId}>{shortId(d.userAccountId)}</code>
    } },
    { header: "Cuadrilla", render: (d) => crewLabel(d.crewId) },
    { header: "Desde", render: (d) => fmtDate(d.startedAt) },
    { header: "Estado", render: (d) => <Badge tone={d.isActive ? "ok" : "neutral"}>{d.isActive ? "Activo" : "Inactivo"}</Badge> },
    { header: "Acciones", render: (d: Driver) => <div className="actions"><Button quiet onClick={() => setDetailTarget(d)}>Ver</Button>{canManage && <><Button quiet onClick={() => setDriverTarget(d)}>Editar</Button><Button quiet onClick={() => void toggleDriver(d)}>{d.isActive ? "Desactivar" : "Activar"}</Button></>}{canManageAvailability && <Button quiet onClick={() => setAvailabilityTarget({ kind: "driver", id: d.id, label: nameOf(d) })}>Disponibilidad</Button>}</div> },
  ]
  const userColumns: Column<User>[] = [
    { header: "Nombre", render: (u) => <><strong>{u.firstName} {u.lastName}</strong>{u.id === myId && <small className="muted account-note">Tu cuenta</small>}</> },
    { header: "Documento", render: (u) => `${u.documentType} ${u.documentId}` },
    { header: "Correo", render: (u) => u.email ?? "—" },
    { header: "Rol", render: (u) => roleLabel(u.userRole) },
    { header: "Estado", render: (u) => <Badge tone={canSignIn(u) ? "ok" : "neutral"}>{canSignIn(u) ? "Activa" : "Inactiva"}</Badge> },
    { header: "Acciones", render: (u: User) => {
      const self = u.id === myId
      const cannotVerifySession = !myId || meQuery.loading || Boolean(meQuery.error)
      return <div className="account-actions">
        <Button quiet onClick={() => setUserAction({ kind: "edit", user: u })}>Editar</Button>
        <Button quiet disabled={canSignIn(u) && (self || cannotVerifySession)} onClick={() => setUserAction({ kind: "access", user: u })}>{canSignIn(u) ? "Desactivar" : "Activar"}</Button>
        <Button quiet onClick={() => setUserAction({ kind: "role", user: u })}>Agregar rol</Button>
        <Button quiet disabled={!canSignIn(u) || !u.email} onClick={() => setUserAction({ kind: "reset", user: u })}>Enviar enlace</Button>
      </div>
    } },
  ]
  const driverRowOf = (user: User) => (allDriverRowsQuery.data ?? []).find((d) => d.userAccountId === user.id)
  function userSaved(text: string) {
    setUserAction(null)
    show(text)
    usersQuery.reload()
    reloadDrivers()
  }

  async function toggleCrew(crew: Crew) {
    if (crew.isActive && !window.confirm(`¿Desactivar la cuadrilla ${crew.name}? Se conservarán los registros históricos.`)) return
    try { await peopleApi.updateCrew(crew.id, { isActive: !crew.isActive }); show(`Cuadrilla ${crew.isActive ? "desactivada" : "activada"}.`); crewsQuery.reload() }
    catch (error) { show(error instanceof Error ? error.message : "No se pudo actualizar la cuadrilla.") }
  }
  async function toggleMember(member: CrewMember) {
    if (member.isActive && !window.confirm(`¿Desactivar a ${member.fullName}? Se conservará su historial.`)) return
    try { if (member.isActive) await peopleApi.deactivateCrewMember(member.id); else await peopleApi.updateCrewMember(member.id, { isActive: true }); show(`Integrante ${member.isActive ? "desactivado" : "activado"}.`); membersQuery.reload() }
    catch (error) { show(error instanceof Error ? error.message : "No se pudo actualizar el integrante.") }
  }
  async function toggleDriver(driver: Driver) {
    // Desactivar pide confirmación y avisa de sus asignaciones pendientes.
    if (driver.isActive) return setDeactivateTarget(driver)
    try { await peopleApi.updateDriver(driver.id, { isActive: true }); show(`${nameOf(driver)} fue activado.`); reloadDrivers() }
    catch (error) { show(error instanceof Error ? error.message : "No se pudo activar el conductor.") }
  }

  return <>
    <PageHeading
      title="Gestión de personal"
      description="Organiza las cuadrillas de recolección, sus integrantes y los conductores que las acompañan."
      action={canManage ? <div className="actions">
        <Button icon="plus" primary onClick={() => setModal("crew")}>Crear cuadrilla</Button>
        <Button onClick={() => { setMemberDraft({ fullName: "", crewId: activeCrews[0]?.id ?? NO_CREW }); setModal("member") }}>Registrar integrante</Button>
        <Button onClick={() => setModal("driver")}>Registrar conductor</Button>
      </div> : undefined}
    />
    {staffActive && crewsQuery.data && membersQuery.data && driversQuery.data && <div className="figures">
      <Figure lead label="Cuadrillas activas" value={activeCrews.length} />
      <Figure label="Integrantes activos" value={members.filter((m) => m.isActive).length} />
      <Figure label="Conductores activos" value={drivers.filter((d) => d.isActive).length} />
    </div>}

    <div className="filters"><SelectField label="Estado del personal" value={staffActive ? "active" : "inactive"} onChange={(value) => setStaffActive(value === "active")}><option value="active">Activos</option><option value="inactive">Inactivos</option></SelectField></div>

    <Section title="Cuadrillas" subtitle="En una asignación, la cuadrilla se toma del conductor. También puedes asignar conductores que no pertenezcan a una cuadrilla.">
      <QueryView query={crewsQuery} what="las cuadrillas">
        {() => <DataTable caption="Cuadrillas" columns={crewColumns} rows={visibleCrews} empty={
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

    <Section title="Conductores" subtitle="Cada conductor es una cuenta de VINTRA con rol Conductor. Puede pertenecer a una cuadrilla o quedar sin cuadrilla.">
      {!canManage && <p className="muted">Los nombres de las cuentas solo los ve el administrador; aquí cada conductor se identifica por el final de su id.</p>}
      <QueryView query={driversQuery} what="los conductores">
        {() => <DataTable caption="Conductores" columns={driverColumns} rows={drivers} empty={
          <EmptyState title={staffActive ? "Todavía no hay conductores" : "No hay conductores inactivos"} action={canManage && staffActive ? <Button primary onClick={() => setModal("driver")}>Registrar conductor</Button> : undefined}>
            <p>Un conductor se registra a partir de una cuenta con rol Conductor.</p>
          </EmptyState>} />}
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
      {canManage && meQuery.loading && !myId && <p className="muted" role="status">Comprobando la cuenta de esta sesión…</p>}
      {canManage && !meQuery.loading && !myId && (
        <p className="attention" role="alert">
          No se pudo identificar tu cuenta; las acciones para desactivar cuentas están bloqueadas.{" "}
          <Button quiet onClick={meQuery.reload}>Reintentar</Button>
        </p>
      )}
      <PendingQueryView query={usersQuery} what="las cuentas" title="La gestión de cuentas aún no está disponible" operations={["GET /users", "POST /users"]}>
        {(users) => <DataTable caption="Cuentas de usuario" columns={userColumns} rows={users} empty={<EmptyState title="No hay cuentas que coincidan"><p>Cambia la búsqueda o el filtro de rol.</p></EmptyState>} />}
      </PendingQueryView>
      {userAction?.kind === "edit" && <EditUserModal user={userAction.user} onClose={() => setUserAction(null)} onSaved={(u) => userSaved(`Cuenta de ${fullName(u)} actualizada.`)} />}
      {userAction?.kind === "access" && <UserAccessModal user={userAction.user} driverRow={driverRowOf(userAction.user)} onClose={() => setUserAction(null)} onSaved={(u) => userSaved(`Cuenta de ${fullName(u)} ${canSignIn(u) ? "activada" : "desactivada"}.`)} />}
      {userAction?.kind === "role" && <AddRoleModal
        user={userAction.user}
        driverRow={driverRowOf(userAction.user)}
        driverRowsLoading={allDriverRowsQuery.loading}
        driverRowsError={allDriverRowsQuery.error}
        crews={activeCrews}
        crewsLoading={crewsQuery.loading}
        crewsError={crewsQuery.error}
        onRetryDriverRows={allDriverRowsQuery.reload}
        onRetryCrews={crewsQuery.reload}
        onClose={() => setUserAction(null)}
        onSaved={(text) => userSaved(text)}
      />}
      {userAction?.kind === "reset" && <ResetLinkModal user={userAction.user} onClose={() => setUserAction(null)} onSent={(text) => { setUserAction(null); show(text) }} />}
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
              {userDraft.userRole === "DRIVER" && (crewsQuery.loading || crewsQuery.error ? (
                <div className="field"><span className="field-label">Cuadrilla del conductor</span>
                  {crewsQuery.loading ? <p role="status">Cargando cuadrillas…</p> : <p className="form-alert" role="alert">No se pudieron cargar las cuadrillas. <Button quiet onClick={crewsQuery.reload}>Reintentar</Button></p>}
                </div>
              ) : <SelectField label="Cuadrilla del conductor" value={userCrewId} onChange={(value) => { setUserCrewTouched(true); setUserCrewId(value) }}>
                <option value={NO_CREW}>Sin cuadrilla</option>
                {activeCrews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectField>)}
            </div>
            {userDraft.userRole === "DRIVER" && <p className="muted">La cuenta también quedará registrada como conductor. Configura su disponibilidad antes de asignarle recorridos.</p>}
            {userErrors.form && <p className="form-alert" role="alert">{userErrors.form}</p>}
            <div className="actions" style={{ marginTop: 16 }}><Button primary type="submit" disabled={saving || (userDraft.userRole === "DRIVER" && (crewsQuery.loading || Boolean(crewsQuery.error)))}>{saving ? "Guardando…" : "Crear cuenta"}</Button><Button onClick={close}>Cancelar</Button></div>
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
            <SelectField label="Cuadrilla" value={memberDraft.crewId} onChange={(v) => { setMemberCrewTouched(true); setMemberDraft((d) => ({ ...d, crewId: v })) }} error={errors.crewId}>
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
    {modal === "driver" && (
      <RegisterDriverModal
        candidates={registrableDriverAccounts}
        crews={activeCrews}
        crewsLoading={crewsQuery.loading}
        crewsError={crewsQuery.error}
        accountsLoading={driverAccountsQuery.loading}
        accountsError={driverAccountsQuery.error}
        driversLoading={allDriverRowsQuery.loading}
        driversError={allDriverRowsQuery.error}
        onRetry={() => { driverAccountsQuery.reload(); allDriverRowsQuery.reload(); crewsQuery.reload() }}
        onClose={close}
        onSaved={(name) => { close(); show(`${name} quedó registrado como conductor. Configura su disponibilidad antes de asignarle recorridos.`); reloadDrivers() }}
      />
    )}
    {detailTarget && (
      <DriverDetailModal
        driver={detailTarget}
        account={driverAccounts.get(detailTarget.userAccountId)}
        crewName={crewLabel(detailTarget.crewId)}
        onClose={() => setDetailTarget(null)}
      />
    )}
    {deactivateTarget && (
      <DeactivateDriverModal
        driver={deactivateTarget}
        name={nameOf(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onDone={() => { show(`${nameOf(deactivateTarget)} fue desactivado.`); setDeactivateTarget(null); reloadDrivers() }}
      />
    )}
    {driverTarget && (
      <DriverCrewModal
        name={nameOf(driverTarget)}
        driver={driverTarget}
        crews={activeCrews}
        onClose={() => setDriverTarget(null)}
        onSaved={() => { setDriverTarget(null); show("Cuadrilla del conductor actualizada."); driversQuery.reload() }}
      />
    )}
    {crewTarget && <CrewEditModal crew={crewTarget} onClose={() => setCrewTarget(null)} onSaved={() => { setCrewTarget(null); show("Cuadrilla actualizada."); crewsQuery.reload() }} />}
    {memberTarget && <MemberEditModal member={memberTarget} crews={crews} onClose={() => setMemberTarget(null)} onSaved={() => { setMemberTarget(null); show("Integrante actualizado."); membersQuery.reload() }} />}
    {availabilityTarget && <AvailabilityModal target={availabilityTarget} onClose={() => setAvailabilityTarget(null)} onSaved={() => { setAvailabilityTarget(null); show("Disponibilidad guardada.") }} />}
    {toast}
  </>
}

/** `PATCH /personal/drivers/{id}` con `crewId`: une o separa al conductor de una cuadrilla. */
function DriverCrewModal({ name, driver, crews, onClose, onSaved }: { name: string; driver: Driver; crews: Crew[]; onClose: () => void; onSaved: () => void }) {
  const [crewId, setCrewId] = useState(driver.crewId ?? NO_CREW)
  const initialStartedAt = bogotaDateInput(driver.startedAt)
  const initialEndedAt = bogotaDateInput(driver.endedAt)
  const [startedAt, setStartedAt] = useState(initialStartedAt)
  const [endedAt, setEndedAt] = useState(initialEndedAt)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await peopleApi.updateDriver(driver.id, {
        crewId: crewId || null,
        startedAt: startedAt !== initialStartedAt ? bogotaDayStart(startedAt) : driver.startedAt,
        endedAt: endedAt !== initialEndedAt
          ? endedAt ? bogotaDayEnd(endedAt) : null
          : driver.endedAt,
      })
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Editar conductor: ${name}`} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <Field label="Fecha de inicio" type="date" value={startedAt} onChange={setStartedAt} required />
        <Field label="Fecha de fin (opcional)" type="date" value={endedAt} onChange={setEndedAt} />
        <SelectField label="Cuadrilla" value={crewId} onChange={setCrewId}>
          <option value={NO_CREW}>Sin cuadrilla</option>
          {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <div className="actions" style={{ marginTop: 16 }}>
          <Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Modal>
  )
}

function CrewEditModal({ crew, onClose, onSaved }: { crew: Crew; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(crew.name)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("")
    try { await peopleApi.updateCrew(crew.id, { name: name.trim() }); onSaved() }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo guardar.") }
    finally { setSaving(false) }
  }
  return <Modal title="Editar cuadrilla" onClose={onClose}><form onSubmit={submit}><Field label="Nombre" value={name} onChange={setName} required />{error && <p className="form-alert" role="alert">{error}</p>}<div className="actions"><Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button><Button onClick={onClose}>Cancelar</Button></div></form></Modal>
}

function MemberEditModal({ member, crews, onClose, onSaved }: { member: CrewMember; crews: Crew[]; onClose: () => void; onSaved: () => void }) {
  const [fullName, setFullName] = useState(member.fullName)
  const [crewId, setCrewId] = useState(member.crewId ?? NO_CREW)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("")
    try { await peopleApi.updateCrewMember(member.id, { fullName: fullName.trim(), crewId: crewId || null }); onSaved() }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo guardar.") }
    finally { setSaving(false) }
  }
  return <Modal title="Editar integrante" onClose={onClose}><form onSubmit={submit}><Field label="Nombre completo" value={fullName} onChange={setFullName} required /><SelectField label="Cuadrilla" value={crewId} onChange={setCrewId}><option value={NO_CREW}>Sin cuadrilla</option>{crews.filter((c) => c.isActive).map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}</SelectField>{error && <p className="form-alert" role="alert">{error}</p>}<div className="actions"><Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button><Button onClick={onClose}>Cancelar</Button></div></form></Modal>
}

function AvailabilityModal({ target, onClose, onSaved }: { target: { kind: "driver" | "member"; id: string; label: string }; onClose: () => void; onSaved: () => void }) {
  const [nowTimestamp] = useState(() => Date.now())
  const now = new Date(nowTimestamp)
  const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  const [startAt, setStartAt] = useState(localInput(now))
  const [endAt, setEndAt] = useState(localInput(new Date(now.getTime() + 8 * 60 * 60 * 1000)))
  const [isAvailable, setIsAvailable] = useState(true)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 31).toISOString()
  const availabilityQuery = useApiQuery(() => (target.kind === "driver"
    ? peopleApi.getDriverAvailability(target.id, from, to)
    : peopleApi.getMemberAvailability(target.id, from, to)).then((result) => ({ windows: result.windows })), `${target.id}:${from}`)
  const windows = availabilityQuery.data?.windows ?? []
  async function submit(event: FormEvent) {
    event.preventDefault(); setError("")
    const start = new Date(startAt), end = new Date(endAt)
    if (end <= start) { setError("La fecha final debe ser posterior a la inicial."); return }
    setSaving(true)
    const window: AvailabilityWindow = { startAt: start.toISOString(), endAt: end.toISOString(), isAvailable }
    try {
      if (target.kind === "driver") await peopleApi.replaceDriverAvailability(target.id, window.startAt, window.endAt, [window])
      else await peopleApi.replaceMemberAvailability(target.id, window.startAt, window.endAt, [window])
      onSaved()
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo guardar la disponibilidad.") }
    finally { setSaving(false) }
  }
  return <Modal title={`Disponibilidad · ${target.label}`} onClose={onClose}><p className="hint">Los intervalos existentes de los próximos 30 días:</p>{availabilityQuery.loading ? <p>Cargando…</p> : availabilityQuery.error ? <p className="form-alert" role="alert">No se pudo consultar la disponibilidad.</p> : windows.length ? <ul>{windows.map((window, index) => <li key={`${window.startAt}-${index}`}>{fmtDate(window.startAt)} {new Date(window.startAt).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}–{new Date(window.endAt).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}: {window.isAvailable ? "Disponible" : "No disponible"}</li>)}</ul> : <p>No hay periodos registrados.</p>}<form onSubmit={submit}><Field label="Desde" type="datetime-local" value={startAt} onChange={setStartAt} required /><Field label="Hasta" type="datetime-local" value={endAt} onChange={setEndAt} required /><SelectField label="Estado del periodo" value={isAvailable ? "yes" : "no"} onChange={(value) => setIsAvailable(value === "yes")}><option value="yes">Disponible</option><option value="no">No disponible</option></SelectField>{error && <p className="form-alert" role="alert">{error}</p>}<div className="actions"><Button primary type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar periodo"}</Button><Button onClick={onClose}>Cerrar</Button></div></form></Modal>
}
