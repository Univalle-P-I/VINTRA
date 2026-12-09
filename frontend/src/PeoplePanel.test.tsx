import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PeoplePanel from "./PeoplePanel"
import { operationsApi, peopleApi, usersApi } from "./api/resources"
import { ApiError } from "./api/client"
import { fetchCurrentUser, requestPasswordReset } from "./auth/auth-api"

vi.mock("./api/resources", () => ({
  ASSIGNMENTS_PAGE_LIMIT: 100,
  peopleApi: {
    listCrews: vi.fn(),
    createCrew: vi.fn(),
    listCrewMembers: vi.fn(),
    createCrewMember: vi.fn(),
    updateCrewMember: vi.fn(),
    deactivateCrewMember: vi.fn(),
    listDrivers: vi.fn(),
    createDriver: vi.fn(),
    updateDriver: vi.fn(),
    deactivateDriver: vi.fn(),
    updateCrew: vi.fn(),
    getDriverAvailability: vi.fn(),
    replaceDriverAvailability: vi.fn(),
    getMemberAvailability: vi.fn(),
    replaceMemberAvailability: vi.fn(),
  },
  usersApi: { listUsers: vi.fn(), createUser: vi.fn(), updateUser: vi.fn(), addUserProfile: vi.fn() },
  operationsApi: { listAssignments: vi.fn() },
}))
vi.mock("./auth/auth-api", () => ({ fetchCurrentUser: vi.fn(), requestPasswordReset: vi.fn() }))

const api = vi.mocked(peopleApi)
const stamps = { createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" }
const CREW = { id: "c-1", name: "Cuadrilla del Cascajal", isActive: true, ...stamps }
const MEMBER = { id: "m-1", crewId: "c-1", fullName: "Julio Garavito", isActive: true, ...stamps }
const DRIVER = { id: "d-1", userAccountId: "00000003-aaaa-4000-8000-000000000003", crewId: "c-1", startedAt: "2026-12-01T00:00:00Z", endedAt: null, isActive: true, ...stamps }

describe("PeoplePanel conectado a la API", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listCrews.mockResolvedValue([CREW])
    api.listCrewMembers.mockResolvedValue([MEMBER])
    api.listDrivers.mockResolvedValue([DRIVER])
    vi.mocked(usersApi.listUsers).mockRejectedValue(new ApiError(404, "NOT_FOUND"))
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    vi.mocked(fetchCurrentUser).mockResolvedValue(null)
  })

  it("muestra cuadrillas, integrantes y conductores del backend", async () => {
    render(<PeoplePanel />)

    const crewRow = (await screen.findByText("Cuadrilla del Cascajal", { selector: "strong" })).closest("tr") as HTMLElement
    expect(within(crewRow).getAllByText("1")).toHaveLength(2)
    expect(await screen.findByText("Julio Garavito")).toBeInTheDocument()
    expect(screen.getByText("00000003")).toBeInTheDocument()
    expect(screen.getByLabelText("Cuadrillas activas: 1")).toBeInTheDocument()
  })

  it("crea una cuadrilla y evita nombres repetidos", async () => {
    api.createCrew.mockResolvedValue({ ...CREW, id: "c-2", name: "Cuadrilla Norte" })
    const user = userEvent.setup()
    render(<PeoplePanel />)
    await screen.findByText("Julio Garavito")

    await user.click(screen.getByRole("button", { name: "Crear cuadrilla" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Nombre de la cuadrilla"), "cuadrilla del cascajal")
    await user.click(within(dialog).getByRole("button", { name: "Crear cuadrilla" }))
    expect(within(dialog).getByText("Ya existe una cuadrilla con ese nombre.")).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText("Nombre de la cuadrilla"))
    await user.type(within(dialog).getByLabelText("Nombre de la cuadrilla"), "  Cuadrilla Norte ")
    await user.click(within(dialog).getByRole("button", { name: "Crear cuadrilla" }))

    expect(api.createCrew).toHaveBeenCalledWith({ name: "Cuadrilla Norte" })
    expect(await screen.findByRole("status")).toHaveTextContent("Cuadrilla Cuadrilla Norte creada.")
  })

  it("registra un integrante con cuadrilla o sin ella", async () => {
    api.createCrewMember.mockResolvedValue(MEMBER)
    const user = userEvent.setup()
    render(<PeoplePanel />)
    await screen.findByText("Julio Garavito")

    await user.click(screen.getByRole("button", { name: "Registrar integrante" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Nombre completo"), "Ana Ríos")
    await user.selectOptions(within(dialog).getByLabelText("Cuadrilla"), "")
    await user.click(within(dialog).getByRole("button", { name: "Registrar integrante" }))

    expect(api.createCrewMember).toHaveBeenCalledWith({ fullName: "Ana Ríos", crewId: null })
  })

  it("mueve a un conductor de cuadrilla con PATCH", async () => {
    api.updateDriver.mockResolvedValue({ ...DRIVER, crewId: null })
    const user = userEvent.setup()
    render(<PeoplePanel />)

    const row = (await screen.findByText("00000003")).closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    await user.selectOptions(within(dialog).getByLabelText("Cuadrilla"), "")
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(api.updateDriver).toHaveBeenCalledWith("d-1", expect.objectContaining({ crewId: null, startedAt: expect.any(String), endedAt: null }))
  })

  it("edita el nombre y la cuadrilla de un integrante", async () => {
    api.updateCrewMember.mockResolvedValue({ ...MEMBER, fullName: "Ana Ríos", crewId: null })
    const user = userEvent.setup()
    render(<PeoplePanel />)
    const row = (await screen.findByText("Julio Garavito")).closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    await user.clear(within(dialog).getByLabelText("Nombre completo"))
    await user.type(within(dialog).getByLabelText("Nombre completo"), "Ana Ríos")
    await user.selectOptions(within(dialog).getByLabelText("Cuadrilla"), "")
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(api.updateCrewMember).toHaveBeenCalledWith("m-1", { fullName: "Ana Ríos", crewId: null })
  })

  it("consulta y guarda un periodo de disponibilidad para un integrante", async () => {
    api.getMemberAvailability.mockResolvedValue({ crewMemberId: "m-1", windows: [] })
    api.replaceMemberAvailability.mockResolvedValue({ crewMemberId: "m-1", windows: [] })
    const user = userEvent.setup()
    render(<PeoplePanel />)
    const row = (await screen.findByText("Julio Garavito")).closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Disponibilidad" }))
    const dialog = screen.getByRole("dialog")
    expect(await within(dialog).findByText("No hay periodos registrados.")).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Guardar periodo" }))

    expect(api.getMemberAvailability).toHaveBeenCalledWith("m-1", expect.any(String), expect.any(String))
    expect(api.replaceMemberAvailability).toHaveBeenCalledWith("m-1", expect.any(String), expect.any(String), [expect.objectContaining({ isAvailable: true })])
  })

  it("filtra integrantes por nombre y cuadrilla", async () => {
    api.listCrewMembers.mockResolvedValue([MEMBER, { ...MEMBER, id: "m-2", fullName: "Jostein Gaarder", crewId: null }])
    const user = userEvent.setup()
    render(<PeoplePanel />)
    await screen.findByText("Jostein Gaarder")

    await user.selectOptions(screen.getByLabelText("Cuadrilla"), "Sin cuadrilla")
    expect(screen.queryByText("Julio Garavito")).not.toBeInTheDocument()
    expect(screen.getByText("Jostein Gaarder")).toBeInTheDocument()
  })

  it("indica que las cuentas esperan el backend y oculta acciones cuando no hay permisos", async () => {
    const { unmount } = render(<PeoplePanel />)

    expect(await screen.findByText("La gestión de cuentas aún no está disponible")).toBeInTheDocument()
    expect(screen.getByText("GET /users")).toBeInTheDocument()
    expect(screen.getByText("POST /users")).toBeInTheDocument()

    unmount()
    render(<PeoplePanel canManage={false} />)
    expect(screen.queryByRole("button", { name: "Crear cuadrilla" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Registrar conductor" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Desactivar" })).not.toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Ver" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Cuentas de usuario" })).not.toBeInTheDocument()
  })

  describe("conductores", () => {
    const account = (id: string, firstName: string) => ({
      id, documentType: "CC" as const, documentId: `10${id.slice(-2)}`, firstName, lastName: "Pérez",
      email: `${firstName.toLowerCase()}@vintra.test`, phone: null, userStatus: "ACTIVE" as const, isActive: true, userRole: "DRIVER" as const,
    })
    const ROSA = account(DRIVER.userAccountId, "Rosa")
    const LUIS = account("00000009-aaaa-4000-8000-000000000009", "Luis")

    it("muestra el nombre de cada conductor aunque se filtre el buscador de cuentas", async () => {
      vi.mocked(usersApi.listUsers).mockImplementation(async (params = {}) =>
        params.userRole === "DRIVER" && !params.q ? [ROSA] : [])
      const user = userEvent.setup()
      render(<PeoplePanel />)

      expect(await screen.findByText("Rosa Pérez")).toBeInTheDocument()
      await user.type(screen.getByLabelText("Buscar cuenta"), "zzz")
      expect(await screen.findByText("No hay cuentas que coincidan")).toBeInTheDocument()
      expect(screen.getByText("Rosa Pérez")).toBeInTheDocument()
    })

    it("registra como conductor solo una cuenta que aún no lo es", async () => {
      vi.mocked(usersApi.listUsers).mockResolvedValue([ROSA, LUIS])
      api.createDriver.mockResolvedValue({ ...DRIVER, id: "d-2", userAccountId: LUIS.id })
      const user = userEvent.setup()
      render(<PeoplePanel />)
      await within(await screen.findByRole("table", { name: "Conductores" })).findByText("Rosa Pérez")

      await user.click(screen.getByRole("button", { name: "Registrar conductor" }))
      const dialog = screen.getByRole("dialog")
      const options = within(within(dialog).getByLabelText("Cuenta")).getAllByRole("option")
      expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining("Luis Pérez")])
      await user.click(within(dialog).getByRole("button", { name: "Registrar conductor" }))

      expect(api.createDriver).toHaveBeenCalledWith({ userAccountId: LUIS.id, crewId: "c-1", startedAt: expect.any(String) })
      expect(await screen.findByText("Luis Pérez quedó registrado como conductor. Configura su disponibilidad antes de asignarle recorridos.")).toBeInTheDocument()
    })

    it("al crear una cuenta con rol Conductor también la registra como conductor", async () => {
      vi.mocked(usersApi.listUsers).mockResolvedValue([])
      vi.mocked(usersApi.createUser).mockResolvedValue(LUIS)
      api.createDriver.mockResolvedValue({ ...DRIVER, id: "d-2", userAccountId: LUIS.id })
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(await screen.findByRole("button", { name: "Crear cuenta" }))
      const dialog = screen.getByRole("dialog")
      await user.type(within(dialog).getByLabelText("Número de documento"), "1009")
      await user.type(within(dialog).getByLabelText("Nombres"), "Luis")
      await user.type(within(dialog).getByLabelText("Apellidos"), "Pérez")
      await user.type(within(dialog).getByLabelText("Correo electrónico"), "luis@vintra.test")
      await user.selectOptions(within(dialog).getByLabelText("Rol"), "DRIVER")
      await user.selectOptions(within(dialog).getByLabelText("Cuadrilla del conductor"), "c-1")
      await user.click(within(dialog).getByRole("button", { name: "Crear cuenta" }))

      expect(usersApi.createUser).toHaveBeenCalledWith(expect.objectContaining({ userRole: "DRIVER", email: "luis@vintra.test" }))
      expect(api.createDriver).toHaveBeenCalledWith({ userAccountId: LUIS.id, crewId: "c-1" })
      expect(await screen.findByText("Cuenta de Luis Pérez creada y registrada como conductor. Configura su disponibilidad antes de asignarle recorridos.")).toBeInTheDocument()
    })

    it("avisa de las asignaciones pendientes antes de desactivar a un conductor", async () => {
      vi.mocked(usersApi.listUsers).mockResolvedValue([ROSA])
      vi.mocked(operationsApi.listAssignments).mockResolvedValue([{
        id: "a-1", driverId: "d-1", driver: { id: "d-1", fullName: "Rosa Pérez" }, microrouteScheduleId: "ms-1", vehicleId: "v-1", assignmentStatus: "SCHEDULED",
        scheduledStartAt: "2099-01-05T11:00:00Z", scheduledEndAt: "2099-01-05T15:00:00Z", startedAt: null, endedAt: null,
        isActive: true, crew: null, microroute: { id: "mr-1", name: "Microrruta Cascajal" }, vehicle: { id: "v-1", plate: "ABC123" }, conflicts: [],
      } as never])
      api.deactivateDriver.mockResolvedValue({ ...DRIVER, isActive: false })
      const user = userEvent.setup()
      render(<PeoplePanel />)

      const row = (await within(await screen.findByRole("table", { name: "Conductores" })).findByText("Rosa Pérez")).closest("tr") as HTMLElement
      await user.click(within(row).getByRole("button", { name: "Desactivar" }))
      const dialog = screen.getByRole("dialog", { name: "Desactivar a Rosa Pérez" })
      expect(await within(dialog).findByText(/Tiene 1 asignación programada/)).toBeInTheDocument()
      expect(within(dialog).getByText(/Microrruta Cascajal/)).toBeInTheDocument()
      expect(api.deactivateDriver).not.toHaveBeenCalled()

      await user.click(within(dialog).getByRole("button", { name: "Desactivar conductor" }))
      expect(api.deactivateDriver).toHaveBeenCalledWith("d-1")
      expect(await screen.findByText("Rosa Pérez fue desactivado.")).toBeInTheDocument()
    })

    it("muestra el detalle del conductor con su cuenta y sus asignaciones", async () => {
      vi.mocked(usersApi.listUsers).mockResolvedValue([ROSA])
      const user = userEvent.setup()
      render(<PeoplePanel />)

      const row = (await within(await screen.findByRole("table", { name: "Conductores" })).findByText("Rosa Pérez")).closest("tr") as HTMLElement
      await user.click(within(row).getByRole("button", { name: "Ver" }))
      const dialog = screen.getByRole("dialog", { name: "Rosa Pérez" })
      expect(within(dialog).getByText("rosa@vintra.test")).toBeInTheDocument()
      expect(within(dialog).getByText("Cuadrilla del Cascajal")).toBeInTheDocument()
      expect(await within(dialog).findByText("No tiene asignaciones programadas en los próximos 30 días.")).toBeInTheDocument()
      expect(operationsApi.listAssignments).toHaveBeenCalledWith(expect.objectContaining({ driverId: "d-1", limit: 100 }))
    })
  })

  describe("cuentas de usuario", () => {
    const users = vi.mocked(usersApi)
    const ANA = {
      id: "u-ana", documentType: "CC" as const, documentId: "1006482201", firstName: "Ana", lastName: "Ríos",
      email: "ana@vintra.test", phone: null, userStatus: "ACTIVE" as const, isActive: true, userRole: "OP" as const,
    }
    const LAURA = { ...ANA, id: "u-laura", documentId: "1006482299", firstName: "Laura", lastName: "Admin", email: "laura@vintra.test", userRole: "ADMIN" as const }
    const accountRow = async (name: string) =>
      (await within(await screen.findByRole("table", { name: "Cuentas de usuario" })).findByText(name)).closest("tr") as HTMLElement

    beforeEach(() => {
      users.listUsers.mockImplementation(async (params = {}) => (params.userRole === "DRIVER" ? [] : [ANA, LAURA]))
    })

    it("edita los datos de una cuenta enviando solo lo que cambió", async () => {
      users.updateUser.mockResolvedValue({ ...ANA, phone: "3101234567", email: "ana.rios@vintra.test" })
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Editar" }))
      const dialog = screen.getByRole("dialog", { name: "Editar cuenta · Ana Ríos" })
      await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))
      expect(within(dialog).getByText("No hay cambios para guardar.")).toBeInTheDocument()

      await user.clear(within(dialog).getByLabelText("Correo electrónico"))
      await user.type(within(dialog).getByLabelText("Correo electrónico"), "Ana.Rios@vintra.test")
      expect(within(dialog).getByText(/el enlace anterior deja de servir/)).toBeInTheDocument()
      await user.type(within(dialog).getByLabelText("Teléfono (opcional)"), "3101234567")
      await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

      expect(users.updateUser).toHaveBeenCalledWith("u-ana", { email: "ana.rios@vintra.test", phone: "3101234567" })
      expect(await screen.findByRole("status")).toHaveTextContent("Cuenta de Ana Ríos actualizada.")
    })

    it("muestra el correo repetido que rechaza el backend (409)", async () => {
      users.updateUser.mockRejectedValue(new ApiError(409, "CONFLICT"))
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Editar" }))
      const dialog = screen.getByRole("dialog")
      await user.clear(within(dialog).getByLabelText("Correo electrónico"))
      await user.type(within(dialog).getByLabelText("Correo electrónico"), "laura@vintra.test")
      await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))
      expect(await within(dialog).findByText("Ya existe una cuenta con ese correo.")).toBeInTheDocument()
    })

    it("desactiva y activa una cuenta, pero no la propia", async () => {
      vi.mocked(fetchCurrentUser).mockResolvedValue({ id: "u-laura", firstName: "Laura", lastName: "Admin", roles: ["ADMIN"] })
      users.updateUser.mockResolvedValue({ ...ANA, userStatus: "INACTIVE" })
      const user = userEvent.setup()
      render(<PeoplePanel />)

      const mine = await accountRow("Laura Admin")
      expect(await within(mine).findByText("Tu cuenta")).toBeInTheDocument()
      expect(within(mine).getByRole("button", { name: "Desactivar" })).toBeDisabled()

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Desactivar" }))
      const dialog = screen.getByRole("dialog", { name: "Desactivar cuenta · Ana Ríos" })
      expect(within(dialog).getByText(/se cerrarán las sesiones/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole("button", { name: "Desactivar cuenta" }))
      expect(users.updateUser).toHaveBeenCalledWith("u-ana", { userStatus: "INACTIVE" })
      expect(await screen.findByRole("status")).toHaveTextContent("Cuenta de Ana Ríos desactivada.")
    })

    it("activa una cuenta inactiva enviando los dos campos que la habilitan", async () => {
      users.listUsers.mockImplementation(async (params = {}) =>
        params.userRole === "DRIVER" ? [] : [{ ...ANA, userStatus: "INACTIVE" as const, isActive: false }])
      users.updateUser.mockResolvedValue(ANA)
      const user = userEvent.setup()
      render(<PeoplePanel />)

      const row = await accountRow("Ana Ríos")
      expect(within(row).getByRole("button", { name: "Enviar enlace" })).toBeDisabled()
      await user.click(within(row).getByRole("button", { name: "Activar" }))
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Activar cuenta" }))
      expect(users.updateUser).toHaveBeenCalledWith("u-ana", { userStatus: "ACTIVE", isActive: true })
    })

    it("agrega el rol Conductor y registra al conductor en la cuadrilla elegida", async () => {
      users.addUserProfile.mockResolvedValue({ id: "p-2", userAccountId: "u-ana", userRole: "DRIVER", isActive: true })
      api.createDriver.mockResolvedValue({ ...DRIVER, id: "d-9", userAccountId: "u-ana" })
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Agregar rol" }))
      const dialog = screen.getByRole("dialog", { name: "Agregar rol · Ana Ríos" })
      const roleSelect = within(dialog).getByLabelText("Rol que se agrega")
      const options = within(roleSelect).getAllByRole("option").map((o) => o.textContent)
      expect(options).toEqual(["Selecciona un rol", "Administrador", "Conductor"])
      expect(roleSelect).toHaveValue("")
      await user.selectOptions(roleSelect, "DRIVER")
      expect(within(dialog).getByLabelText("Cuadrilla del conductor")).toHaveValue("c-1")
      const submit = within(dialog).getByRole("button", { name: "Agregar rol" })
      await waitFor(() => expect(submit).toBeEnabled())
      await user.click(submit)

      expect(users.addUserProfile).toHaveBeenCalledWith("u-ana", "DRIVER")
      expect(api.createDriver).toHaveBeenCalledWith({ userAccountId: "u-ana", crewId: "c-1" })
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Ana Ríos quedó registrada como conductor. Configura su disponibilidad antes de asignarle recorridos.",
      )
    })

    it("explica cuando la cuenta ya tiene el rol (409)", async () => {
      users.addUserProfile.mockRejectedValue(new ApiError(409, "CONFLICT"))
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Agregar rol" }))
      const dialog = screen.getByRole("dialog")
      await user.selectOptions(within(dialog).getByLabelText("Rol que se agrega"), "DRIVER")
      const submit = within(dialog).getByRole("button", { name: "Agregar rol" })
      await waitFor(() => expect(submit).toBeEnabled())
      await user.click(submit)
      expect(await within(dialog).findByText("La cuenta ya tiene el rol Conductor.")).toBeInTheDocument()
      expect(api.createDriver).not.toHaveBeenCalled()
    })

    it("envía el enlace de contraseña al correo de la cuenta", async () => {
      vi.mocked(requestPasswordReset).mockResolvedValue()
      const user = userEvent.setup()
      render(<PeoplePanel />)

      await user.click(within(await accountRow("Ana Ríos")).getByRole("button", { name: "Enviar enlace" }))
      const dialog = screen.getByRole("dialog", { name: "Enviar enlace de contraseña · Ana Ríos" })
      expect(within(dialog).getByText("ana@vintra.test")).toBeInTheDocument()
      await user.click(within(dialog).getByRole("button", { name: "Enviar enlace" }))
      expect(requestPasswordReset).toHaveBeenCalledWith("ana@vintra.test")
      expect(await screen.findByRole("status")).toHaveTextContent("Solicitud de enlace registrada para ana@vintra.test.")
    })
  })
})
