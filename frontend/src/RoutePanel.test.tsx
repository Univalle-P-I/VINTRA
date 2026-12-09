import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import RoutePanel from "./RoutePanel"
import { ApiError } from "./api/client"
import { routesApi, schedulesApi } from "./api/resources"
import type { MultiLineString } from "./geometry"

vi.mock("./api/resources", () => ({
  routesApi: {
    listMacroroutes: vi.fn(),
    createMacroroute: vi.fn(),
    updateMacrorouteGeometry: vi.fn(),
    listMicroroutes: vi.fn(),
    createMicroroute: vi.fn(),
    listNeighborhoods: vi.fn(),
    listMicrorouteNeighborhoods: vi.fn(),
  },
  schedulesApi: { listSchedules: vi.fn(), createSchedule: vi.fn(), updateSchedule: vi.fn(), deactivateSchedule: vi.fn() },
}))
// El mapa (Leaflet) tiene sus propias pruebas; aquí solo importa qué datos recibe.
vi.mock("./MapView", () => ({
  default: ({ data, activeDraftLine, onMapPoint, onMoveMapPoint }: {
    data?: { macroroutes: { features: unknown[] }; microroutes: { features: unknown[] } }
    activeDraftLine?: number
    onMapPoint?: (point: [number, number]) => void
    onMoveMapPoint?: (lineIndex: number, pointIndex: number, point: [number, number]) => void
  }) => (
    <>
      <div data-testid="map">{data ? `${data.macroroutes.features.length} macro · ${data.microroutes.features.length} micro` : "sin datos"}</div>
      {onMapPoint && <>
        <button type="button" onClick={() => onMapPoint([3.88, -77.03])}>Añadir punto 1</button>
        <button type="button" onClick={() => onMapPoint([3.89, -77.02])}>Añadir punto 2</button>
        <button type="button" onClick={() => onMapPoint([92, 181])}>Añadir coordenada fuera de rango</button>
      </>}
      {onMoveMapPoint && <button type="button" onClick={() => onMoveMapPoint(activeDraftLine ?? 0, 0, [3.9, -77.04])}>Mover vértice 1</button>}
    </>
  ),
}))

const api = vi.mocked(routesApi)
const LINE: MultiLineString = { type: "MultiLineString", coordinates: [[[-77.03, 3.88], [-77.02, 3.89]]] }
const MACRO = { id: "ma-1", code: "MAC-01", name: "Zona Centro", geom: LINE, isActive: true }
const MICRO = { id: "mi-1", macrorouteId: "ma-1", code: "MIC-01", name: "Cascajal mañana", geom: LINE, isActive: true }
const renderPanel = (canManage = true) => render(<RoutePanel canManage={canManage} />)

describe("RoutePanel conectado a la API", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMacroroutes.mockResolvedValue([MACRO])
    api.listMicroroutes.mockResolvedValue([MICRO])
    api.listNeighborhoods.mockResolvedValue([])
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([])
    vi.mocked(schedulesApi.createSchedule).mockResolvedValue({ id: "schedule-1", name: "Horario", microrouteId: MICRO.id, startTime: "06:00:00", endTime: "10:00:00", daysOfWeek: [1], days: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }], dayAssociations: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }], isActive: true })

  })

  it("lista macro y microrrutas y dibuja sus trazados en el mapa", async () => {
    renderPanel()

    const row = (await screen.findByText("Zona Centro")).closest("tr") as HTMLElement
    expect(within(row).getByText("MAC-01")).toBeInTheDocument()
    expect(within(row).getByText("Cascajal mañana")).toBeInTheDocument()
    expect(screen.getByTestId("map")).toHaveTextContent("1 macro · 1 micro")
  })

  it("crea una macrorruta con código, nombre y trazado dibujado en el mapa", async () => {
    api.createMacroroute.mockResolvedValue(MACRO)
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Nueva macrorruta" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Código"), "MAC-02")
    await user.type(within(dialog).getByLabelText("Nombre"), "Zona Norte")
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 2" }))
    await user.click(within(dialog).getByRole("button", { name: "Finalizar trazado" }))
    await user.click(within(dialog).getByRole("button", { name: "Crear macrorruta" }))

    expect(api.createMacroroute).toHaveBeenCalledWith({ code: "MAC-02", name: "Zona Norte", geom: LINE })
  })

  it("exige dibujar al menos dos puntos y no envía un trazado incompleto", async () => {
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Nueva macrorruta" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Código"), "MAC-02")
    await user.type(within(dialog).getByLabelText("Nombre"), "Zona Norte")
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Crear macrorruta" }))

    expect(within(dialog).getByText(/al menos en dos puntos del mapa/)).toBeInTheDocument()
    expect(api.createMacroroute).not.toHaveBeenCalled()
  })

  it("rechaza coordenadas geográficas fuera de rango antes de crear", async () => {
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Nueva macrorruta" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Código"), "MAC-02")
    await user.type(within(dialog).getByLabelText("Nombre"), "Zona Norte")
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Añadir coordenada fuera de rango" }))
    await user.click(within(dialog).getByRole("button", { name: "Finalizar trazado" }))
    await user.click(within(dialog).getByRole("button", { name: "Crear macrorruta" }))

    expect(within(dialog).getByText(/coordenadas fuera de rango/i)).toBeInTheDocument()
    expect(api.createMacroroute).not.toHaveBeenCalled()
  })

  it("edita los vértices y guarda la geometría manteniendo la macrorruta", async () => {
    api.updateMacrorouteGeometry.mockResolvedValue(MACRO)
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Editar geometría" }))
    const dialog = screen.getByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Mover vértice 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(api.updateMacrorouteGeometry).toHaveBeenCalledWith("ma-1", {
      geom: { type: "MultiLineString", coordinates: [[[-77.04, 3.9], [-77.02, 3.89]]] },
    })
    expect(await screen.findByRole("status")).toHaveTextContent("Geometría de la macrorruta Zona Centro actualizada.")
  })

  it("conserva las líneas no seleccionadas al editar una geometría múltiple", async () => {
    const multiMacro = {
      ...MACRO,
      geom: {
        type: "MultiLineString" as const,
        coordinates: [
          [[-77.03, 3.88], [-77.02, 3.89]] as [number, number][],
          [[-77.01, 3.87], [-77.00, 3.86]] as [number, number][],
        ],
      },
    }
    api.listMacroroutes.mockResolvedValue([multiMacro])
    api.updateMacrorouteGeometry.mockResolvedValue(multiMacro)
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Editar geometría" }))
    const dialog = screen.getByRole("dialog")
    await user.selectOptions(within(dialog).getByLabelText("Línea a editar"), "1")
    await user.click(within(dialog).getByRole("button", { name: "Mover vértice 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(api.updateMacrorouteGeometry).toHaveBeenCalledWith("ma-1", {
      geom: {
        type: "MultiLineString",
        coordinates: [
          [[-77.03, 3.88], [-77.02, 3.89]],
          [[-77.04, 3.9], [-77.00, 3.86]],
        ],
      },
    })
  })

  it("impide guardar una línea de edición con menos de dos vértices", async () => {
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Editar geometría" }))
    const dialog = screen.getByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Quitar vértice 2" }))
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(within(dialog).getByRole("alert")).toHaveTextContent(/al menos dos puntos/i)
    expect(api.updateMacrorouteGeometry).not.toHaveBeenCalled()
  })

  it("descarta la edición cancelada y no envía cambios", async () => {
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Editar geometría" }))
    const dialog = screen.getByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Mover vértice 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Cancelar edición" }))

    expect(api.updateMacrorouteGeometry).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Editar geometría" }))
    expect(screen.getByText("Vértice 1: 3.88000, -77.03000")).toBeInTheDocument()
  })

  it("muestra el código repetido que rechaza el backend (409)", async () => {
    api.createMicroroute.mockRejectedValue(new ApiError(409, "CONFLICT"))
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.click(screen.getByRole("button", { name: "Nueva microrruta" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Código"), "MIC-01")
    await user.type(within(dialog).getByLabelText("Nombre"), "Otra")
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 1" }))
    await user.click(within(dialog).getByRole("button", { name: "Añadir punto 2" }))
    await user.click(within(dialog).getByRole("button", { name: "Finalizar trazado" }))
    await user.click(within(dialog).getByRole("button", { name: "Crear microrruta" }))

    expect(api.createMicroroute).toHaveBeenCalledWith({ macrorouteId: "ma-1", code: "MIC-01", name: "Otra", geom: LINE })
    expect(await within(dialog).findByText("Ya existe una ruta con ese código.")).toBeInTheDocument()
  })

  it("muestra los barrios de una microrruta en orden de visita", async () => {
    const barrio = (name: string, order: number) => ({
      id: `r-${order}`, microrouteId: "mi-1", neighborhoodId: `b-${order}`, orderVisit: order,
      neighborhood: { id: `b-${order}`, name, commune: "Comuna 1", geom: { type: "MultiPolygon" as const, coordinates: [] }, isActive: true },
    })
    api.listMicrorouteNeighborhoods.mockResolvedValue([barrio("La Playita", 2), barrio("Cascajal", 1)])
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")

    await user.selectOptions(screen.getByLabelText("Microrruta"), "mi-1")

    const items = await screen.findAllByRole("listitem")
    expect(items.map((li) => li.querySelector("strong")?.textContent)).toEqual(["Cascajal", "La Playita"])
    expect(api.listMicrorouteNeighborhoods).toHaveBeenCalledWith("mi-1")
  })

  it("mientras /schedules no exista, lo indica y bloquea programar horarios", async () => {
    vi.mocked(schedulesApi.listSchedules).mockRejectedValue(new ApiError(404, "NOT_FOUND"))
    renderPanel()

    expect(await screen.findByText("Los horarios aún no están disponibles")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Programar horario" })).toBeDisabled()
  })

  it("programa un horario con el cuerpo de CreateSchedule cuando el servicio existe", async () => {
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([])
    vi.mocked(schedulesApi.createSchedule).mockResolvedValue({ id: "s-1", name: "Turno mañana", microrouteId: "mi-1", startTime: "06:00", endTime: "10:00", daysOfWeek: [1, 3], days: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }, { dayOfWeek: 3, microrouteScheduleId: "link-3" }], dayAssociations: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }, { dayOfWeek: 3, microrouteScheduleId: "link-3" }], isActive: true })
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("Zona Centro")
    await screen.findByText("No hay horarios para mostrar")

    await user.click(screen.getByRole("button", { name: "Programar horario" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Nombre del horario"), "Turno mañana")
    await user.click(within(dialog).getByLabelText("Mié"))
    await user.click(within(dialog).getByLabelText("Lun"))
    await user.click(within(dialog).getByRole("button", { name: "Guardar horario" }))

    expect(schedulesApi.createSchedule).toHaveBeenCalledWith({ name: "Turno mañana", microrouteId: "mi-1", startTime: "06:00", endTime: "10:00", daysOfWeek: [1, 3] })
    expect(await screen.findByRole("status")).toHaveTextContent("Horario Turno mañana guardado.")
  })

  it("edita los campos y los días de un horario existente", async () => {
    const schedule = { id: "s-1", name: "Turno mañana", microrouteId: "mi-1", startTime: "06:00:00", endTime: "10:00:00", daysOfWeek: [1], days: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }], dayAssociations: [{ dayOfWeek: 1, microrouteScheduleId: "link-1" }], isActive: true }
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([schedule])
    vi.mocked(schedulesApi.updateSchedule).mockResolvedValue(schedule)
    const user = userEvent.setup()
    renderPanel()
    await user.click(await screen.findByRole("button", { name: "Editar" }))
    const dialog = screen.getByRole("dialog")
    const name = within(dialog).getByLabelText("Nombre del horario")
    await user.clear(name)
    await user.type(name, "Turno norte")
    await user.click(within(dialog).getByLabelText("Jue"))
    await user.click(within(dialog).getByRole("button", { name: "Guardar cambios" }))

    expect(schedulesApi.updateSchedule).toHaveBeenCalledWith("s-1", { name: "Turno norte", microrouteId: "mi-1", startTime: "06:00", endTime: "10:00", daysOfWeek: [1, 4] })
  })

  it("valida el nombre corto del horario (máximo 20 caracteres)", async () => {
    vi.mocked(schedulesApi.listSchedules).mockResolvedValue([])
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText("No hay horarios para mostrar")

    await user.click(screen.getByRole("button", { name: "Programar horario" }))
    const dialog = screen.getByRole("dialog")
    await user.type(within(dialog).getByLabelText("Nombre del horario"), "Recolección de la mañana")
    await user.click(within(dialog).getByRole("button", { name: "Guardar horario" }))

    expect(within(dialog).getByText("El nombre admite máximo 20 caracteres.")).toBeInTheDocument()
    expect(within(dialog).getByText("Selecciona al menos un día.")).toBeInTheDocument()
    expect(schedulesApi.createSchedule).not.toHaveBeenCalled()
  })

  it("solo consulta sin permisos de administración", async () => {
    renderPanel(false)

    expect(await screen.findByText("Zona Centro")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Nueva macrorruta" })).not.toBeInTheDocument()
  })
})
