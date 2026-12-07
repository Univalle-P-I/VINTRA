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
  operationsApi: { listAssignments: vi.fn(), getMapData: vi.fn() },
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

    expect(operationsApi.listAssignments).toHaveBeenLastCalledWith({ ...dayRange("2026-12-03"), crewId: "c-1", vehicleId: undefined, microrouteId: undefined })
  })

  it("avisa cuando llega la página máxima de asignaciones", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue(
      Array.from({ length: 100 }, (_, i) => assignment({ id: `a-${i}` })),
    )
    render(<OperationsPanel />)

    expect(await screen.findByText(/Se muestran las primeras 100 asignaciones/)).toBeInTheDocument()
  })

  it("no permite crear asignaciones y explica por qué", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    render(<OperationsPanel />)

    expect(await screen.findByText("Crear asignaciones aún no está disponible")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Nueva asignación" })).toBeDisabled()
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

  it("muestra el error del mapa con la opción de reintentar si /map-data falla", async () => {
    vi.mocked(operationsApi.listAssignments).mockResolvedValue([])
    vi.mocked(operationsApi.getMapData)
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL_ERROR"))
      .mockRejectedValue(NOT_FOUND)
    const user = userEvent.setup()
    render(<OperationsPanel />)

    expect(await screen.findByText("No se pudieron cargar los datos del mapa")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(operationsApi.getMapData).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(screen.queryByText("No se pudieron cargar los datos del mapa")).not.toBeInTheDocument())
  })
})

describe("dayRange", () => {
  it("cubre el día local completo, de medianoche a medianoche", () => {
    const { from, to } = dayRange("2026-12-03")
    expect(new Date(to).getTime() - new Date(from).getTime()).toBe(24 * 60 * 60 * 1000)
    expect(new Date(from).getDate()).toBe(3)
  })
})
