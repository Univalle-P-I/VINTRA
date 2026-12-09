import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PeoplePanel from "./PeoplePanel"
import { peopleApi, usersApi } from "./api/resources"
import { ApiError } from "./api/client"

vi.mock("./api/resources", () => ({
  peopleApi: {
    listCrews: vi.fn(),
    createCrew: vi.fn(),
    listCrewMembers: vi.fn(),
    createCrewMember: vi.fn(),
    updateCrewMember: vi.fn(),
    deactivateCrewMember: vi.fn(),
    listDrivers: vi.fn(),
    updateDriver: vi.fn(),
    deactivateDriver: vi.fn(),
    updateCrew: vi.fn(),
    getDriverAvailability: vi.fn(),
    replaceDriverAvailability: vi.fn(),
    getMemberAvailability: vi.fn(),
    replaceMemberAvailability: vi.fn(),
  },
  usersApi: { listUsers: vi.fn(), createUser: vi.fn() },
}))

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

    await user.click(await screen.findByRole("button", { name: "Cambiar cuadrilla" }))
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
    expect(screen.queryByRole("button", { name: "Cambiar cuadrilla" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Cuentas de usuario" })).not.toBeInTheDocument()
  })
})
