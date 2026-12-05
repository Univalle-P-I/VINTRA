/**
 * Operaciones de la API implementadas en el backend, agrupadas por recurso.
 * Rutas, métodos y cuerpos siguen `docs/openapi.yaml`; los tipos vienen de
 * `./types`, generados desde ese contrato.
 */
import { apiRequest } from "./client"
import type {
  Assignment,
  CreateCrew,
  CreateCrewMember,
  CreateMacroroute,
  CreateMicroroute,
  CreateSchedule,
  CreateVehicle,
  Crew,
  CrewMember,
  DashboardSummary,
  Driver,
  Macroroute,
  MapData,
  Driver,
  Macroroute,
  Microroute,
  Neighborhood,
  Schedule,
  UpdateDriver,
  UpdateVehicleStatus,
  Vehicle,
  VehicleType,
} from "./types"
import type { components } from "./schema"

type Schemas = components["schemas"]
export type VehicleStatusRule = Schemas["VehicleStatusRule"]
export type MicrorouteNeighborhood = Schemas["MicrorouteNeighborhood"]

/** Arma `?a=1&b=2` omitiendo los valores vacíos. */
function query(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ""
}

const post = <T>(path: string, body: unknown) => apiRequest<T>(path, { method: "POST", body })
const patch = <T>(path: string, body: unknown) => apiRequest<T>(path, { method: "PATCH", body })

// ── Flota (HU2/HU3) ──────────────────────────────────────────────
export const fleetApi = {
  listVehicles: () => apiRequest<Vehicle[]>("/vehicles"),
  createVehicle: (body: CreateVehicle) => post<Vehicle>("/vehicles", body),
  changeVehicleStatus: (id: string, body: UpdateVehicleStatus) =>
    patch<Vehicle>(`/vehicles/${id}/status`, body),
  listVehicleTypes: (isActive?: boolean) =>
    apiRequest<VehicleType[]>(`/vehicle-types${query({ isActive })}`),
  listStatusRules: () => apiRequest<VehicleStatusRule[]>("/vehicles/statuses"),
}

// ── Personal y cuadrillas (HU4) ──────────────────────────────────
export const peopleApi = {
  listCrews: () => apiRequest<Crew[]>("/cuadrillas"),
  createCrew: (body: CreateCrew) => post<Crew>("/cuadrillas", body),
  listCrewMembers: () => apiRequest<CrewMember[]>("/personal/crew-members"),
  createCrewMember: (body: CreateCrewMember) => post<CrewMember>("/personal/crew-members", body),
  listDrivers: () => apiRequest<Driver[]>("/personal/drivers"),
  updateDriver: (id: string, body: UpdateDriver) => patch<Driver>(`/personal/drivers/${id}`, body),
}

// ── Rutas y barrios (HU7–HU9) ────────────────────────────────────
export const routesApi = {
  listMacroroutes: () => apiRequest<Macroroute[]>("/macrorutas"),
  createMacroroute: (body: CreateMacroroute) => post<Macroroute>("/macrorutas", body),
  listMicroroutes: (macrorouteId?: string) =>
    apiRequest<Microroute[]>(`/microrutas${query({ macrorouteId })}`),
  createMicroroute: (body: CreateMicroroute) => post<Microroute>("/microrutas", body),
  listNeighborhoods: () => apiRequest<Neighborhood[]>("/barrios"),
  listMicrorouteNeighborhoods: (microrouteId: string) =>
    apiRequest<MicrorouteNeighborhood[]>(`/microrutas/${microrouteId}/barrios`),
}

// ── Horarios de ruta (HU5) ───────────────────────────────────────
export const schedulesApi = {
  listSchedules: () => apiRequest<Schedule[]>("/schedules"),
  createSchedule: (body: CreateSchedule) => post<Schedule>("/schedules", body),
}

// ── Asignaciones, seguimiento y resumen (HU10–HU12) ──────────────
export type AssignmentFilters = { from?: string; to?: string; crewId?: string; vehicleId?: string; microrouteId?: string }

/**
 * `GET /assignments` y `/assignments/me` paginan (20 por defecto, máximo 100).
 * Se pide la página máxima; si llega completa, la pantalla avisa que puede
 * haber más resultados y sugiere filtrar.
 */
export const ASSIGNMENTS_PAGE_LIMIT = 100

export const operationsApi = {
  listAssignments: (filters: AssignmentFilters = {}) =>
    apiRequest<Assignment[]>(`/assignments${query({ ...filters, limit: ASSIGNMENTS_PAGE_LIMIT })}`),
  /** Asignaciones del conductor autenticado; `date` es YYYY-MM-DD en America/Bogota. */
  myAssignments: (date: string) =>
    apiRequest<Assignment[]>(`/assignments/me${query({ date, limit: ASSIGNMENTS_PAGE_LIMIT })}`),
  getMapData: () => apiRequest<MapData>("/map-data"),
  getDashboardSummary: (date: string) => apiRequest<DashboardSummary>(`/dashboard/summary${query({ date })}`),
}
