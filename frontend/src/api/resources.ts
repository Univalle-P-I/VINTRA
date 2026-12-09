/**
 * Operaciones HTTP de la API agrupadas por recurso.
 * Rutas, métodos y cuerpos siguen `docs/openapi.yaml`; los tipos vienen de
 * `./types`, generados desde ese contrato.
 */
import { apiRequest } from "./client"
import type {
  CreateCrew,
  CreateCrewMember,
  CreateMacroroute,
  CreateMicroroute,
  CreateSchedule,
  CreateAssignment,
  UpdateAssignment,
  WorkOrder,
  AssignmentLog,
  CreateUser,
  UpdateUser,
  Profile,
  CreateVehicle,
  CreateVehicleType,
  Assignment,
  AssignmentStatus,
  Crew,
  CrewMember,
  CreateDriver, Driver,
  Macroroute,
  Microroute,
  Neighborhood,
  Schedule,
  User,
  DashboardSummary,
  MapData,
  UpdateDriver,
  UpdateCrew,
  UpdateCrewMember,
  Availability,
  AvailabilityWindow,
  MemberAvailability,
  UpdateMacrorouteGeometry,
  UpdateVehicle,
  UpdateVehicleStatus,
  UpdateVehicleType,
  UpdateSchedule,
  Vehicle,
  VehicleType,
} from "./types"
import type { components } from "./schema"

type Schemas = components["schemas"]
export type VehicleStatusRule = Schemas["VehicleStatusRule"]
export type MicrorouteNeighborhood = Schemas["MicrorouteNeighborhood"]
export type NeighborhoodOrder = Schemas["NeighborhoodOrder"]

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
const put = <T>(path: string, body: unknown) => apiRequest<T>(path, { method: "PUT", body })

// ── Flota (HU2/HU3) ──────────────────────────────────────────────
export const fleetApi = {
  /** Sin `isActive` el backend devuelve solo los activos; `false` lista los inactivos. */
  listVehicles: (isActive?: boolean) => apiRequest<Vehicle[]>(`/vehicles${query({ isActive })}`),
  getVehicle: (id: string) => apiRequest<Vehicle>(`/vehicles/${id}`),
  createVehicle: (body: CreateVehicle) => post<Vehicle>("/vehicles", body),
  updateVehicle: (id: string, body: UpdateVehicle) => patch<Vehicle>(`/vehicles/${id}`, body),
  changeVehicleStatus: (id: string, body: UpdateVehicleStatus) =>
    patch<Vehicle>(`/vehicles/${id}/status`, body),
  listVehicleTypes: (isActive?: boolean) =>
    apiRequest<VehicleType[]>(`/vehicle-types${query({ isActive })}`),
  createVehicleType: (body: CreateVehicleType) => post<VehicleType>("/vehicle-types", body),
  updateVehicleType: (id: string, body: UpdateVehicleType) => patch<VehicleType>(`/vehicle-types/${id}`, body),
  listStatusRules: () => apiRequest<VehicleStatusRule[]>("/vehicles/statuses"),
}

// ── Personal y cuadrillas (HU4) ──────────────────────────────────
export const peopleApi = {
  listCrews: (isActive?: boolean) => apiRequest<Crew[]>(`/cuadrillas${query({ isActive })}`),
  createCrew: (body: CreateCrew) => post<Crew>("/cuadrillas", body),
  updateCrew: (id: string, body: UpdateCrew) => patch<Crew>(`/cuadrillas/${id}`, body),
  deactivateCrew: (id: string) => apiRequest<Crew>(`/cuadrillas/${id}`, { method: "DELETE" }),
  listCrewMembers: (isActive?: boolean) => apiRequest<CrewMember[]>(`/personal/crew-members${query({ isActive })}`),
  createCrewMember: (body: CreateCrewMember) => post<CrewMember>("/personal/crew-members", body),
  updateCrewMember: (id: string, body: UpdateCrewMember) => patch<CrewMember>(`/personal/crew-members/${id}`, body),
  deactivateCrewMember: (id: string) => apiRequest<CrewMember>(`/personal/crew-members/${id}`, { method: "DELETE" }),
  listDrivers: (isActive?: boolean) => apiRequest<Driver[]>(`/personal/drivers${query({ isActive })}`),
  createDriver: (body: CreateDriver) => post<Driver>("/personal/drivers", body),
  updateDriver: (id: string, body: UpdateDriver) => patch<Driver>(`/personal/drivers/${id}`, body),
  deactivateDriver: (id: string) => apiRequest<Driver>(`/personal/drivers/${id}`, { method: "DELETE" }),
  getDriverAvailability: (id: string, from: string, to: string) =>
    apiRequest<Availability>(`/drivers/${id}/availability${query({ from, to })}`),
  replaceDriverAvailability: (id: string, from: string, to: string, windows: AvailabilityWindow[]) =>
    put<Availability>(`/drivers/${id}/availability${query({ from, to })}`, { driverId: id, windows }),
  getMemberAvailability: (id: string, from: string, to: string) =>
    apiRequest<MemberAvailability>(`/crew-members/${id}/availability${query({ from, to })}`),
  replaceMemberAvailability: (id: string, from: string, to: string, windows: AvailabilityWindow[]) =>
    put<MemberAvailability>(`/crew-members/${id}/availability${query({ from, to })}`, { crewMemberId: id, windows }),
}

// ── Rutas y barrios (HU7–HU9) ────────────────────────────────────
export const routesApi = {
  listMacroroutes: () => apiRequest<Macroroute[]>("/macrorutas"),
  createMacroroute: (body: CreateMacroroute) => post<Macroroute>("/macrorutas", body),
  updateMacrorouteGeometry: (id: string, body: UpdateMacrorouteGeometry) =>
    patch<Macroroute>(`/macrorutas/${id}`, body),
  listMicroroutes: (macrorouteId?: string) =>
    apiRequest<Microroute[]>(`/microrutas${query({ macrorouteId })}`),
  createMicroroute: (body: CreateMicroroute) => post<Microroute>("/microrutas", body),
  listNeighborhoods: () => apiRequest<Neighborhood[]>("/barrios"),
  listMicrorouteNeighborhoods: (microrouteId: string) =>
    apiRequest<MicrorouteNeighborhood[]>(`/microrutas/${microrouteId}/barrios`),
  replaceMicrorouteNeighborhoods: (microrouteId: string, body: NeighborhoodOrder) =>
    put<MicrorouteNeighborhood[]>(`/microrutas/${microrouteId}/barrios`, body),
}

// ── Horarios, asignaciones y vistas operativas ───────────────────
export const schedulesApi = {
  listSchedules: (isActive?: boolean) => apiRequest<Schedule[]>(`/schedules${query({ isActive })}`),
  createSchedule: (body: CreateSchedule) => post<Schedule>("/schedules", body),
  updateSchedule: (id: string, body: UpdateSchedule) => patch<Schedule>(`/schedules/${id}`, body),
  deactivateSchedule: (id: string) => apiRequest<Schedule>(`/schedules/${id}`, { method: "DELETE" }),
}

export type AssignmentFilters = {
  from?: string
  to?: string
  crewId?: string
  driverId?: string
  assignmentStatus?: AssignmentStatus
  vehicleId?: string
  microrouteId?: string
  page?: number
  limit?: number
}

/**
 * GET /assignments y /assignments/me paginan; el máximo es 100.
 */
export const ASSIGNMENTS_PAGE_LIMIT = 100

export const operationsApi = {
  listAssignments: (filters: AssignmentFilters = {}) =>
    apiRequest<Assignment[]>(
      `/assignments${query({ ...filters, limit: ASSIGNMENTS_PAGE_LIMIT })}`,
    ),
  createAssignment: (body: CreateAssignment) =>
    post<Assignment>("/assignments", body),
  /** Solo estado y horas reales; ADMIN y OP. Las transiciones las valida el backend. */
  updateAssignment: (id: string, body: UpdateAssignment) =>
    patch<Assignment>(`/assignments/${id}`, body),
  getWorkOrder: (id: string) => apiRequest<WorkOrder>(`/assignments/${id}/work-order`),
  getAssignmentHistory: (id: string) => apiRequest<AssignmentLog[]>(`/assignments/${id}/history`),
  myAssignments: (date: string) =>
    apiRequest<Assignment[]>(
      `/assignments/me${query({ date, limit: ASSIGNMENTS_PAGE_LIMIT })}`,
    ),
  getMapData: () => apiRequest<MapData>("/map-data"),
  getDashboardSummary: (date: string) =>
    apiRequest<DashboardSummary>(`/dashboard/summary${query({ date })}`),
}

export const usersApi = {
  listUsers: (
    params: { q?: string; userRole?: User["userRole"]; isActive?: boolean } = {},
  ) => apiRequest<User[]>(`/users${query(params)}`),
  createUser: (body: CreateUser) => post<User>("/users", body),
  updateUser: (id: string, body: UpdateUser) => patch<User>(`/users/${id}`, body),
  /** Agrega (o reactiva) un perfil; `409` si la cuenta ya lo tiene activo. */
  addUserProfile: (id: string, userRole: User["userRole"]) => post<Profile>(`/users/${id}/profiles`, { userRole }),
}
