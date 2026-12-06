import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import FleetPanel from "./FleetPanel"
import { ApiError } from "./api/client"
import { fleetApi } from "./api/resources"
import type { Vehicle } from "./api/types"

vi.mock("./api/resources", () => ({
  fleetApi: {
    listVehicles: vi.fn(),
    createVehicle: vi.fn(),
    changeVehicleStatus: vi.fn(),
    listVehicleTypes: vi.fn(),
    listStatusRules: vi.fn(),
  },
}))

const api = vi.mocked(fleetApi)
const TYPE = { id: "t-1", code: "7YD", name: "Camión de 7 yardas cúbicas", isActive: true }
const RULES = [
  { code: "AVAILABLE" as const, label: "Disponible", allowsAssignment: true, allowedNextStatuses: ["IN_USE" as const, "MAINTENANCE" as const, "OUT_OF_SERVICE" as const] },
  { code: "IN_USE" as const, label: "En servicio", allowsAssignment: false, allowedNextStatuses: ["AVAILABLE" as const] },
  { code: "MAINTENANCE" as const, label: "En mantenimiento", allowsAssignment: false, allowedNextStatuses: ["AVAILABLE" as const] },
  { code: "OUT_OF_SERVICE" as const, label: "Fuera de servicio (Inhabilitado)", allowsAssignment: false, allowedNextStatuses: ["MAINTENANCE" as const] },
]
const vehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
  id: "v-1", vehicleTypeId: "t-1", vehicleStatus: "AVAILABLE", plate: "ABC123", capacityKg: 8000, capacityYd3: 7,
  isActive: true, isAssignable: true, outOfServiceReason: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  ...overrides,
})

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: /registrar (el primer )?vehículo/i }))
  return screen.getByRole("dialog")
}

describe("FleetPanel conectado a la API", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listVehicles.mockResolvedValue([])
    api.listVehicleTypes.mockResolvedValue([TYPE])
    api.listStatusRules.mockResolvedValue(RULES)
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
  })
})
