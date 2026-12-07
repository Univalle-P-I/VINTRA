import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import OperationsPanel from "./OperationsPanel"
import { ApiError } from "./api/client"
import { fleetApi, operationsApi, peopleApi, routesApi, schedulesApi } from "./api/resources"
import type { Assignment } from "./api/types"
import { dayRange } from "./assignments"

vi.mock("./api/resources", () => ({
  ASSIGNMENTS_PAGE_LIMIT: 100,
  operationsApi: { listAssignments: vi.fn(), createAssignment: vi.fn(), getMapData: vi.fn() },
  schedulesApi: { listSchedules: vi.fn(), createSchedule: vi.fn() },
  peopleApi: { listCrews: vi.fn(), listDrivers: vi.fn() },
  fleetApi: { listVehicles: vi.fn() },
  routesApi: { listMacroroutes: vi.fn(), listMicroroutes: vi.fn(), listNeighborhoods: vi.fn() },
}))
vi.mock("./MapView", () => ({ default: () => null }))

const NOT_FOUND = new ApiError(404, "NOT_FOUND")
const assignment = (overrides: Partial<Assignment> = {}): Assignment => ({
  id: "a-1", driverId: "d-1", microrouteScheduleId: "ms-1", vehicleId: "v-1",
  assignmentStatus: "SCHEDULED", scheduledStartAt: "2026-12-03T11:00:00Z", scheduledEndAt: "2026-12-03T15:00:00Z",
  startedAt: null, endedAt: null, isActive: true,
  crew: { id: "c-1", name: "Cuadrilla del Cascajal" }, microroute: { id: "mi-1", name: "Cascajal mañana" }, vehicle: { id: "v-1", plate: "ABC123" },
  conflicts: [],
  ...overrides,
})

describe("OperationsPanel según el contrato", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(operationsApi.getMapData).mockRejectedValue(NOT_FOUND)
    vi.mocked(peopleApi.listCrews).mockResolvedValue([{ id: "c-1", name: "Cuadrilla del Cascajal", isActive: true, createdAt: "", updatedAt: "" }])
    vi.mocked(peopleApi.listDrivers).mockResolvedValue([])
    vi.mocked(fleetApi.listVehicles).mockResolvedValue([])
    vi.mocked(routesApi.listMacroroutes).mockResolvedValue([])
    vi.mocked(routesApi.listMicroroutes).mockResolvedValue([])
    vi.mocked(routesApi.listNeighborhoods).mockResolvedValue([])
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([])
  })

  it("indica que el servicio está pendiente mientras el backend responda 404", async () => {
    vi.mocked(operationsApi.listAssignments).mockRejectedValue(NOT_FOUND)
    render(<OperationsPanel />)

    expect(await screen.findByText("Las asignaciones aún no están disponibles")).toBeInTheDocument()
    expect(screen.getByText("GET /assignments")).toBeInTheDocument()
  })

  it("muestra las asignaciones con los datos derivados y los conflictos del backend", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([
      assignment(),
      assignment({ id: "a-2", assignmentStatus: "IN_PROGRESS", conflicts: ["VEHICLE_OVERLAP", "DRIVER_OVERLAP"] }),
    ])
    render(<OperationsPanel />)

    const rows = await screen.findAllByRole("row")
    expect(within(rows[1]).getByText("Cascajal mañana")).toBeInTheDocument()
    expect(within(rows[1]).getByText("Programada")).toBeInTheDocument()
    expect(within(rows[1]).getByText("Sin conflictos")).toBeInTheDocument()
    expect(within(rows[2]).getByText("Vehículo repetido")).toBeInTheDocument()
    expect(within(rows[2]).getByText("Conductor repetido")).toBeInTheDocument()
    expect(screen.getByLabelText("Con conflictos: 1")).toBeInTheDocument()
    expect(screen.getByLabelText("En curso: 1")).toBeInTheDocument()
  })

  it("envía los filtros del contrato: rango del día y cuadrilla por id", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    const user = userEvent.setup()
    render(<OperationsPanel />)
    await screen.findByText("Todavía no hay asignaciones")

    await user.type(screen.getByLabelText("Fecha"), "2026-12-03")
    await user.selectOptions(screen.getByLabelText("Cuadrilla"), "c-1")

    expect(operationsApi.listAssignments).toHaveBeenLastCalledWith({ ...dayRange("2026-12-03"), crewId: "c-1", vehicleId: undefined, microrouteId: undefined, limit: 100 })
  })

  it("avisa cuando llega la página máxima de asignaciones", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue(
      Array.from({ length: 100 }, (_, i) => assignment({ id: `a-${i}` })),
    )
    render(<OperationsPanel />)

    expect(await screen.findByText(/Se muestran hasta 100 asignaciones/)).toBeInTheDocument()
  })

  it("crea una asignación usando el id de la asociación del día seleccionado", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    vi.mocked(peopleApi.listDrivers).mockResolvedValue([{
      id: "d-1", userAccountId: "00000003-aaaa-4000-8000-000000000003", crewId: "c-1",
      startedAt: "2026-12-01T00:00:00Z", endedAt: null, isActive: true, createdAt: "", updatedAt: "",
    }])
    vi.mocked(fleetApi.listVehicles).mockResolvedValue([{
      id: "v-1", vehicleTypeId: "t-1", vehicleStatus: "AVAILABLE", plate: "ABC123", capacityKg: 8000,
      capacityYd3: 7, isActive: true, isAssignable: true, outOfServiceReason: null, createdAt: "", updatedAt: "",
    }])
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([{
      id: "s-1", name: "Horario diario", microrouteId: "mi-1", startTime: "06:00:00", endTime: "10:00:00",
      daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
      days: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({ dayOfWeek, microrouteScheduleId: `ms-${dayOfWeek}` })),
      dayAssociations: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({ dayOfWeek, microrouteScheduleId: `ms-${dayOfWeek}` })),
      isActive: true,
    }])
    vi.mocked(operationsApi.createAssignment).mockResolvedValue(assignment())
    const user = userEvent.setup()
    render(<OperationsPanel />)

    await screen.findByText("Todavía no hay asignaciones")
    await user.click(screen.getByRole("button", { name: "Nueva asignación" }))
    const dialog = screen.getByRole("dialog")
    await within(dialog).findByRole("option", { name: /Conductor 00000003/ })
    await within(dialog).findByRole("option", { name: "ABC123" })
    await within(dialog).findByRole("option", { name: /Horario diario/ })
    await user.selectOptions(within(dialog).getByLabelText("Conductor"), "d-1")
    await user.selectOptions(within(dialog).getByLabelText("Vehículo"), "v-1")
    await user.selectOptions(within(dialog).getByLabelText("Horario de microrruta"), "s-1")
    const save = within(dialog).getByRole("button", { name: "Guardar asignación" })
    expect(save).toBeEnabled()
    await user.click(save)

    expect(operationsApi.createAssignment).toHaveBeenCalledWith(expect.objectContaining({
      driverId: "d-1",
      vehicleId: "v-1",
      microrouteScheduleId: expect.stringMatching(/^ms-[1-7]$/),
      assignmentStatus: "SCHEDULED",
    }))
  })

  it("no muestra cifras en 0 cuando las asignaciones no se pudieron cargar", async () => {
    vi.mocked(operationsApi.listAssignments).mockRejectedValue(new ApiError(500, "INTERNAL_ERROR"))
    render(<OperationsPanel />)

    expect(await screen.findByText("No se pudieron cargar las asignaciones")).toBeInTheDocument()
    expect(screen.getByLabelText("Asignaciones listadas: sin dato")).toHaveTextContent("—")
    expect(screen.getByLabelText("Con conflictos: sin dato")).toBeInTheDocument()
    expect(screen.queryByLabelText("Asignaciones listadas: 0")).not.toBeInTheDocument()
    expect(screen.getAllByText("No se pudo cargar").length).toBeGreaterThan(0)
  })

  it("muestra el error de los trazados del mapa y permite reintentar", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    vi.mocked(routesApi.listMacroroutes)
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL_ERROR"))
      .mockResolvedValue([])
    const user = userEvent.setup()
    render(<OperationsPanel />)

    expect(await screen.findByText("No se pudieron cargar rutas y barrios para el mapa")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(routesApi.listMacroroutes).toHaveBeenCalledTimes(2)
    expect(operationsApi.getMapData).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(screen.queryByText("No se pudieron cargar rutas y barrios para el mapa")).not.toBeInTheDocument())
  })
})

describe("dayRange", () => {
  it("cubre el día local completo, de medianoche a medianoche", () => {
    const { from, to } = dayRange("2026-12-03")
    expect(new Date(to).getTime() - new Date(from).getTime()).toBe(24 * 60 * 60 * 1000)
    expect(new Date(from).getDate()).toBe(3)
  })
})
