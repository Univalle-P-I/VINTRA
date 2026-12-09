import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import OverviewPanel from "./OverviewPanel"
import { DriverPanel, MapPage } from "./RolePanels"
import { ApiError } from "./api/client"
import { fleetApi, operationsApi, peopleApi, routesApi } from "./api/resources"

vi.mock("./api/resources", () => ({
  operationsApi: { getDashboardSummary: vi.fn(), myAssignments: vi.fn(), getMapData: vi.fn() },
  peopleApi: { listCrews: vi.fn() },
  fleetApi: { listVehicles: vi.fn() },
  routesApi: { listMacroroutes: vi.fn(), listMicroroutes: vi.fn(), listNeighborhoods: vi.fn() },
}))
vi.mock("./MapView", () => ({
  default: ({ data }: { data?: { microroutes: { features: unknown[] }; positions: unknown[] } }) => (
    <div data-testid="map">{data ? `${data.microroutes.features.length} micro · ${data.positions.length} posiciones` : "mapa base"}</div>
  ),
}))
vi.mock("./ConnectionStatus", () => ({ default: () => null }))

const NOT_FOUND = new ApiError(404, "NOT_FOUND")
const LINE = { type: "MultiLineString" as const, coordinates: [[[-77.03, 3.88], [-77.02, 3.89]] as [number, number][]] }

describe("Resumen", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fleetApi.listVehicles).mockResolvedValue([])
    vi.mocked(peopleApi.listCrews).mockResolvedValue([])
    vi.mocked(routesApi.listMicroroutes).mockResolvedValue([])
  })

  it("usa las cifras y alertas de GET /dashboard/summary cuando existe", async () => {
    vi.mocked(operationsApi.getDashboardSummary).mockResolvedValue({
      serviceDate: "2026-12-03", assignmentsToday: 4, vehiclesAvailable: 2, crews: 3, microroutes: 5,
      alerts: [{ code: "ASSIGNMENT_CONFLICT", count: 1 }, { code: "VEHICLE_UNAVAILABLE", count: 0 }],
    })
    const onNavigate = vi.fn()
    const user = userEvent.setup()
    render(<OverviewPanel role="ops" onNavigate={onNavigate} />)

    expect(await screen.findByLabelText("Asignaciones de hoy: 4")).toBeInTheDocument()
    expect(screen.getByText(/1 asignación\(es\) con conductor/)).toBeInTheDocument()
    expect(screen.queryByText(/vehículo\(s\) en mantenimiento/)).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Revisar asignaciones" }))
    expect(onNavigate).toHaveBeenCalledWith("operations")
  })

  it("sin el resumen, cuenta lo que exponen los recursos implementados y no inventa asignaciones", async () => {
    vi.mocked(operationsApi.getDashboardSummary).mockRejectedValue(NOT_FOUND)
    vi.mocked(fleetApi.listVehicles).mockResolvedValue([
      { isAssignable: true }, { isAssignable: false },
    ] as never)
    render(<OverviewPanel role="admin" onNavigate={vi.fn()} />)

    expect(await screen.findByText("El resumen de la operación aún no está disponible")).toBeInTheDocument()
    expect(await screen.findByLabelText("Vehículos disponibles: 1")).toBeInTheDocument()
    expect(screen.queryByLabelText(/Asignaciones de hoy/)).not.toBeInTheDocument()
    expect(screen.getByText("Crear las cuadrillas")).toBeInTheDocument()
  })

  it("si un recurso falla, muestra la cifra sin dato en lugar de 0 y no lo ofrece como paso pendiente", async () => {
    vi.mocked(operationsApi.getDashboardSummary).mockRejectedValue(NOT_FOUND)
    vi.mocked(fleetApi.listVehicles).mockRejectedValue(new ApiError(500, "INTERNAL_ERROR"))
    render(<OverviewPanel role="admin" onNavigate={vi.fn()} />)

    expect(await screen.findByLabelText("Vehículos disponibles: sin dato")).toHaveTextContent("—")
    expect(await screen.findByText("No se pudo cargar")).toBeInTheDocument()
    expect(screen.queryByLabelText("Vehículos disponibles: 0")).not.toBeInTheDocument()
    expect(screen.queryByText("Registrar los vehículos")).not.toBeInTheDocument()
  })
})

describe("Mi recorrido (conductor)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("consulta GET /assignments/me con la fecha de hoy y muestra la asignación", async () => {
    vi.mocked(operationsApi.myAssignments).mockResolvedValue([{
      id: "a-1", driverId: "d-1", driver: { id: "d-1", fullName: "Ana García" }, microrouteScheduleId: "ms-1", vehicleId: "v-1", assignmentStatus: "SCHEDULED",
      scheduledStartAt: "2026-12-03T11:00:00Z", scheduledEndAt: "2026-12-03T15:00:00Z", isActive: true,
      microroute: { id: "mi-1", name: "Cascajal mañana" }, vehicle: { id: "v-1", plate: "ABC123" }, crew: { id: "c-1", name: "Cuadrilla 1" },
    }])
    render(<DriverPanel />)

    expect(await screen.findByText("Cascajal mañana")).toBeInTheDocument()
    expect(screen.getByText(/Vehículo ABC123/)).toBeInTheDocument()
    expect(operationsApi.myAssignments).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
  })

  it("indica que el servicio está pendiente", async () => {
    vi.mocked(operationsApi.myAssignments).mockRejectedValue(NOT_FOUND)
    render(<DriverPanel />)

    expect(await screen.findByText("Tu recorrido aún no está disponible")).toBeInTheDocument()
  })
})

describe("Mapa", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(routesApi.listMacroroutes).mockResolvedValue([])
    vi.mocked(routesApi.listMicroroutes).mockResolvedValue([{ id: "mi-1", macrorouteId: "ma-1", code: "MIC-01", name: "Cascajal", geom: LINE, isActive: true }])
    vi.mocked(routesApi.listNeighborhoods).mockResolvedValue([])
  })

  it("dibuja GET /map-data con posiciones cuando existe", async () => {
    vi.mocked(operationsApi.getMapData).mockResolvedValue({
      macroroutes: { type: "FeatureCollection", features: [] },
      microroutes: { type: "FeatureCollection", features: [] },
      neighborhoods: { type: "FeatureCollection", features: [] },
      positions: [{ id: "p-1", assignmentId: "a-1", lat: 3.88, lng: -77.03, recordedAt: "2026-12-03T12:00:00Z" }],
    } as never)
    render(<MapPage />)

    expect(await screen.findByTestId("map")).toHaveTextContent("1 posiciones")
  })

  it("sin /map-data, dibuja al menos los trazados de las rutas", async () => {
    vi.mocked(operationsApi.getMapData).mockRejectedValue(NOT_FOUND)
    render(<MapPage />)

    expect(await screen.findByText(/Las posiciones en vivo llegarán/)).toBeInTheDocument()
    expect(await screen.findByTestId("map")).toHaveTextContent("1 micro · 0 posiciones")
  })

  it("si /map-data falla por otro motivo, muestra el error en lugar de un mapa vacío", async () => {
    vi.mocked(operationsApi.getMapData).mockRejectedValue(new ApiError(500, "INTERNAL_ERROR"))
    render(<MapPage />)

    expect(await screen.findByText("No se pudieron cargar los datos del mapa")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument()
    expect(screen.queryByTestId("map")).not.toBeInTheDocument()
  })

  it("sin /map-data, también avisa si fallan los trazados de las rutas", async () => {
    vi.mocked(operationsApi.getMapData).mockRejectedValue(NOT_FOUND)
    vi.mocked(routesApi.listMicroroutes).mockRejectedValue(new ApiError(0, "NETWORK_ERROR"))
    render(<MapPage />)

    expect(await screen.findByText("No se pudieron cargar los datos del mapa")).toBeInTheDocument()
  })
})
