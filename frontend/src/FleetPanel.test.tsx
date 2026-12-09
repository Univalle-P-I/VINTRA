import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import FleetPanel from "./FleetPanel"
import { ApiError } from "./api/client"
import { fleetApi, operationsApi } from "./api/resources"
import type { Assignment, Vehicle } from "./api/types"

vi.mock("./api/resources", () => ({
  ASSIGNMENTS_PAGE_LIMIT: 100,
  fleetApi: {
    listVehicles: vi.fn(),
    createVehicle: vi.fn(),
    changeVehicleStatus: vi.fn(),
    listVehicleTypes: vi.fn(),
    listStatusRules: vi.fn(),
    getVehicle: vi.fn(),
    updateVehicle: vi.fn(),
    createVehicleType: vi.fn(),
    updateVehicleType: vi.fn(),
  },
  operationsApi: { listAssignments: vi.fn() },
}))

const api = vi.mocked(fleetApi)
const ops = vi.mocked(operationsApi)
const TYPE = { id: "t-1", code: "7YD", name: "Camión de 7 yardas cúbicas", isActive: true }
const RULES = [
  { code: "AVAILABLE" as const, label: "Disponible", allowsAssignment: true, allowedNextStatuses: ["IN_USE" as const, "MAINTENANCE" as const, "OUT_OF_SERVICE" as const] },
  { code: "IN_USE" as const, label: "En servicio", allowsAssignment: false, allowedNextStatuses: ["AVAILABLE" as const] },
  { code: "MAINTENANCE" as const, label: "En mantenimiento", allowsAssignment: false, allowedNextStatuses: ["AVAILABLE" as const] },
  { code: "OUT_OF_SERVICE" as const, label: "Fuera de servicio (Inhabilitado)", allowsAssignment: false, allowedNextStatuses: ["MAINTENANCE" as const] },
]
const OLD_TYPE = { id: "t-0", code: "VOLQ", name: "Volqueta antigua", isActive: false }
const HOUR = 60 * 60 * 1000
const assignment = (overrides: Partial<Assignment> = {}): Assignment => ({
  id: "a-1", driverId: "d-1", driver: { id: "d-1", fullName: "Ana García" }, microrouteScheduleId: "s-1", vehicleId: "v-1", assignmentStatus: "SCHEDULED",
  scheduledStartAt: new Date(Date.now() + 24 * HOUR).toISOString(), scheduledEndAt: new Date(Date.now() + 28 * HOUR).toISOString(),
  isActive: true, crew: { id: "c-1", name: "Cuadrilla Norte" }, microroute: { id: "m-1", name: "Microrruta Centro" },
  ...overrides,
})
const vehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: "v-1", vehicleTypeId: "t-1", vehicleStatus: "AVAILABLE", plate: "ABC123", capacityKg: 8000, capacityYd3: 7,
  isActive: true, isAssignable: true, outOfServiceReason: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  ...overrides,
})

const vehicleRow = async (plate = "ABC123") => (await screen.findByText(plate)).closest("tr") as HTMLElement

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: /registrar (el primer )?vehículo/i }))
  return screen.getByRole("dialog")
}

describe("FleetPanel conectado a la API", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listVehicles.mockResolvedValue([])
    api.listVehicleTypes.mockImplementation(async (isActive) => (isActive === false ? [OLD_TYPE] : [TYPE]))
    api.listStatusRules.mockResolvedValue(RULES)
    ops.listAssignments.mockResolvedValue([])
  })

  it("lista los vehículos con el tipo, el estado y la capacidad del backend", async () => {
    api.listVehicles.mockResolvedValue([
      vehicle(),
      vehicle({ id: "v-2", plate: "XYZ987", vehicleStatus: "OUT_OF_SERVICE", isAssignable: false, outOfServiceReason: "Falla en el motor" }),
    ])
    render(<FleetPanel />)

    const row = (await screen.findByText("ABC123")).closest("tr") as HTMLElement
    expect(within(row).getByText("Camión de 7 yardas cúbicas")).toBeInTheDocument()
    expect(within(row).getByText("8000 kg · 7 yd³")).toBeInTheDocument()
    expect(within(row).getByText("Disponible")).toBeInTheDocument()
    const broken = screen.getByText("XYZ987").closest("tr") as HTMLElement
    expect(within(broken).getByText("Fuera de servicio (Inhabilitado)")).toBeInTheDocument()
    expect(within(broken).getByText("Falla en el motor")).toBeInTheDocument()
  })

  it("muestra el error de carga y permite reintentar", async () => {
    api.listVehicles.mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR")).mockResolvedValueOnce([vehicle()])
    const user = userEvent.setup()
    render(<FleetPanel />)

    expect(await screen.findByText("No se pudieron cargar los vehículos")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("ABC123")).toBeInTheDocument()
  })

  it("registra un vehículo con el cuerpo que exige el contrato", async () => {
    api.createVehicle.mockResolvedValue(vehicle())
    const user = userEvent.setup()
    render(<FleetPanel />)

    const dialog = await openForm(user)
    await user.type(within(dialog).getByLabelText("Placa"), "abc 123")
    await user.type(within(dialog).getByLabelText("Capacidad (kg)"), "8000")
    await user.type(within(dialog).getByLabelText("Capacidad (yd³)"), "0")
    await user.click(within(dialog).getByRole("button", { name: "Guardar vehículo" }))

    expect(api.createVehicle).toHaveBeenCalledWith({
      plate: "ABC123", vehicleTypeId: "t-1", vehicleStatus: "AVAILABLE", capacityKg: 8000, capacityYd3: 0, isActive: true,
    })
    expect(await screen.findByRole("status")).toHaveTextContent("Vehículo ABC123 registrado.")
    expect(api.listVehicles).toHaveBeenCalledTimes(2)
  })

  it("valida la placa de seis caracteres y las capacidades obligatorias", async () => {
    const user = userEvent.setup()
    render(<FleetPanel />)

    const dialog = await openForm(user)
    await user.type(within(dialog).getByLabelText("Placa"), "AB1")
    await user.type(within(dialog).getByLabelText("Capacidad (kg)"), "-5")
    await user.click(within(dialog).getByRole("button", { name: "Guardar vehículo" }))

    expect(within(dialog).getByText(/6 caracteres: letras, números o guion/)).toBeInTheDocument()
    expect(within(dialog).getByText(/capacidad en kg/)).toBeInTheDocument()
    expect(within(dialog).getByText(/capacidad en yd³/)).toBeInTheDocument()
    expect(api.createVehicle).not.toHaveBeenCalled()
  })

  it("exige el motivo al registrar un vehículo fuera de servicio", async () => {
    const user = userEvent.setup()
    render(<FleetPanel />)

    const dialog = await openForm(user)
    await user.selectOptions(within(dialog).getByLabelText("Estado operativo"), "OUT_OF_SERVICE")
    await user.click(within(dialog).getByRole("button", { name: "Guardar vehículo" }))

    expect(within(dialog).getByText("Describe el motivo con al menos 5 caracteres.")).toBeInTheDocument()
  })

  it("muestra la placa duplicada que rechaza el backend (409)", async () => {
    api.createVehicle.mockRejectedValue(new ApiError(409, "CONFLICT"))
    const user = userEvent.setup()
    render(<FleetPanel />)

    const dialog = await openForm(user)
    await user.type(within(dialog).getByLabelText("Placa"), "ABC123")
    await user.type(within(dialog).getByLabelText("Capacidad (kg)"), "1")
    await user.type(within(dialog).getByLabelText("Capacidad (yd³)"), "1")
    await user.click(within(dialog).getByRole("button", { name: "Guardar vehículo" }))

    expect(await within(dialog).findByText("La placa ya está registrada.")).toBeInTheDocument()
  })

  it("cambia el estado solo a las transiciones permitidas", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    api.changeVehicleStatus.mockResolvedValue(vehicle({ vehicleStatus: "MAINTENANCE", isAssignable: false }))
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(await screen.findByRole("button", { name: "Cambiar estado" }))
    const dialog = screen.getByRole("dialog")
    const options = within(within(dialog).getByLabelText("Nuevo estado")).getAllByRole("option").map((o) => o.textContent)
    expect(options).toEqual(["En servicio", "En mantenimiento", "Fuera de servicio (Inhabilitado)"])

    await user.selectOptions(within(dialog).getByLabelText("Nuevo estado"), "MAINTENANCE")
    await user.click(within(dialog).getByRole("button", { name: "Guardar estado" }))

    expect(api.changeVehicleStatus).toHaveBeenCalledWith("v-1", { vehicleStatus: "MAINTENANCE" })
    expect(await screen.findByRole("status")).toHaveTextContent("ABC123: En mantenimiento.")
  })

  it("oculta registrar y cambiar estado sin permisos", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    render(<FleetPanel canManage={false} canChangeStatus={false} />)

    expect(await screen.findByText("ABC123")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /registrar vehículo/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cambiar estado" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Nuevo tipo" })).not.toBeInTheDocument()
  })

  it("muestra la hoja de vida con el detalle y las asignaciones del vehículo", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    api.getVehicle.mockResolvedValue(vehicle({ capacityKg: 8500 }))
    ops.listAssignments.mockResolvedValue([
      assignment(),
      assignment({ id: "a-2", assignmentStatus: "COMPLETED", scheduledStartAt: new Date(Date.now() - 50 * HOUR).toISOString(), scheduledEndAt: new Date(Date.now() - 46 * HOUR).toISOString(), microroute: { id: "m-2", name: "Microrruta Puerto" } }),
    ])
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(await screen.findByRole("button", { name: "Ver" }))
    const dialog = screen.getByRole("dialog", { name: "Hoja de vida · ABC123" })
    expect(api.getVehicle).toHaveBeenCalledWith("v-1")
    expect(ops.listAssignments).toHaveBeenCalledWith(expect.objectContaining({ vehicleId: "v-1" }))
    expect(await within(dialog).findByText("8500 kg · 7 yd³")).toBeInTheDocument()
    expect(within(dialog).getByText(/Microrruta Centro/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Microrruta Puerto/)).toBeInTheDocument()
    expect(within(dialog).getByText("1 asignación, 1 completada.")).toBeInTheDocument()
  })

  it("edita un vehículo enviando solo los campos que cambiaron", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    api.updateVehicle.mockResolvedValue(vehicle({ plate: "ABC124", capacityKg: 9000 }))
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(within(await vehicleRow()).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog", { name: "Editar vehículo ABC123" })
    await user.clear(within(dialog).getByLabelText("Placa"))
    await user.type(within(dialog).getByLabelText("Placa"), "abc124")
    await user.clear(within(dialog).getByLabelText("Capacidad (kg)"))
    await user.type(within(dialog).getByLabelText("Capacidad (kg)"), "9000")
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(api.updateVehicle).toHaveBeenCalledWith("v-1", { plate: "ABC124", capacityKg: 9000 })
    expect(await screen.findByRole("status")).toHaveTextContent("Vehículo ABC124 actualizado.")
  })

  it("no envía la edición sin cambios y muestra la placa duplicada (409)", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    api.updateVehicle.mockRejectedValue(new ApiError(409, "CONFLICT"))
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(within(await vehicleRow()).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))
    expect(within(dialog).getByText("No hay cambios para guardar.")).toBeInTheDocument()
    expect(api.updateVehicle).not.toHaveBeenCalled()

    await user.clear(within(dialog).getByLabelText("Placa"))
    await user.type(within(dialog).getByLabelText("Placa"), "XYZ987")
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))
    expect(await within(dialog).findByText("La placa ya está registrada.")).toBeInTheDocument()
  })

  it("avisa de las asignaciones pendientes al desactivar un vehículo", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    ops.listAssignments.mockResolvedValue([assignment(), assignment({ id: "a-3", assignmentStatus: "CANCELLED" })])
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(within(await vehicleRow()).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    await user.selectOptions(within(dialog).getByLabelText("Registro activo"), "No")

    expect(await within(dialog).findByText(/Tiene 1 asignación pendiente/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Microrruta Centro/)).toBeInTheDocument()
  })

  it("avisa de un recorrido en curso que ya pasó su hora de fin", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    const overdue = assignment({
      assignmentStatus: "IN_PROGRESS",
      scheduledStartAt: new Date(Date.now() - 6 * HOUR).toISOString(),
      scheduledEndAt: new Date(Date.now() - 2 * HOUR).toISOString(),
    })
    ops.listAssignments.mockImplementation(async (filters) => (filters?.assignmentStatus === "IN_PROGRESS" ? [overdue] : []))
    const user = userEvent.setup()
    render(<FleetPanel />)

    await user.click(within(await vehicleRow()).getByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    await user.selectOptions(within(dialog).getByLabelText("Registro activo"), "No")

    expect(await within(dialog).findByText(/Tiene 1 asignación pendiente/)).toBeInTheDocument()
    expect(ops.listAssignments).toHaveBeenCalledWith({ vehicleId: "v-1", assignmentStatus: "IN_PROGRESS", page: 1 })
  })

  it("lista los vehículos inactivos con el filtro de registro", async () => {
    api.listVehicles.mockImplementation(async (isActive) => (isActive === false ? [vehicle({ id: "v-9", plate: "OLD001", isActive: false, vehicleTypeId: "t-0" })] : [vehicle()]))
    const user = userEvent.setup()
    render(<FleetPanel />)

    await screen.findByText("ABC123")
    await user.selectOptions(screen.getByLabelText("Registro"), "inactive")

    const row = (await screen.findByText("OLD001")).closest("tr") as HTMLElement
    expect(api.listVehicles).toHaveBeenCalledWith(false)
    expect(within(row).getByText("Volqueta antigua")).toBeInTheDocument()
    expect(within(row).getByText("Inactivo")).toBeInTheDocument()
    expect(within(row).queryByRole("button", { name: "Cambiar estado" })).not.toBeInTheDocument()
  })

  it("crea, edita y desactiva tipos de vehículo", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    api.createVehicleType.mockResolvedValue({ id: "t-2", code: "COMP", name: "Compactador", isActive: true })
    api.updateVehicleType.mockResolvedValue({ ...TYPE, isActive: false })
    const user = userEvent.setup()
    render(<FleetPanel />)

    const table = await screen.findByRole("table", { name: "Tipos de vehículo" })
    const row = within(table).getByText("7YD").closest("tr") as HTMLElement
    expect(within(row).getByText("1")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Nuevo tipo" }))
    let dialog = screen.getByRole("dialog", { name: "Nuevo tipo de vehículo" })
    await user.type(within(dialog).getByLabelText("Código"), "7yd")
    await user.type(within(dialog).getByLabelText("Nombre"), "Otro")
    await user.click(within(dialog).getByRole("button", { name: "Crear tipo" }))
    expect(within(dialog).getByText("Ya existe un tipo con ese código.")).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText("Código"))
    await user.type(within(dialog).getByLabelText("Código"), " comp ")
    await user.clear(within(dialog).getByLabelText("Nombre"))
    await user.type(within(dialog).getByLabelText("Nombre"), "Compactador")
    await user.click(within(dialog).getByRole("button", { name: "Crear tipo" }))
    expect(api.createVehicleType).toHaveBeenCalledWith({ code: "COMP", name: "Compactador", isActive: true })
    expect(await screen.findByRole("status")).toHaveTextContent("Tipo COMP creado.")

    await user.click(within(row).getByRole("button", { name: "Editar" }))
    dialog = screen.getByRole("dialog", { name: "Editar tipo 7YD" })
    await user.selectOptions(within(dialog).getByLabelText("Activo"), "No")
    expect(within(dialog).getByText(/1 vehículo activo lo usa y lo conservan/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))
    expect(api.updateVehicleType).toHaveBeenCalledWith("t-1", { isActive: false })
  })

  it("solo ADMIN edita vehículos; OP consulta la hoja de vida, cambia estados y gestiona tipos", async () => {
    api.listVehicles.mockResolvedValue([vehicle()])
    render(<FleetPanel canManage={false} canChangeStatus />)

    const row = (await screen.findByText("ABC123")).closest("tr") as HTMLElement
    expect(within(row).getByRole("button", { name: "Ver" })).toBeInTheDocument()
    expect(within(row).getByRole("button", { name: "Cambiar estado" })).toBeInTheDocument()
    expect(within(row).queryByRole("button", { name: "Editar" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Nuevo tipo" })).toBeInTheDocument()
  })
})
