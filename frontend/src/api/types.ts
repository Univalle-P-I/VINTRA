/**
 * Tipos de la API tomados del contrato `docs/openapi.yaml`.
 *
 * `schema.d.ts` se GENERA con `npm run api:types`; no se edita a mano. Si el
 * contrato cambia, se regenera y TypeScript señala cada pantalla que quedó
 * desalineada (`npm run typecheck`). La CI falla si el archivo generado no
 * corresponde al contrato actual.
 */
import type { components } from "./schema"

type Schemas = components["schemas"]

// Autenticación y cuentas
export type AuthSession = Schemas["AuthSession"]
export type AuthUser = Schemas["AuthUser"]
export type TokenPair = Schemas["TokenPair"]
export type UserRole = Schemas["UserRole"]
export type User = Schemas["User"]
export type CreateUser = Schemas["CreateUser"]
export type UpdateUser = Schemas["UpdateUser"]
export type Profile = Schemas["Profile"]

// Errores
export type ApiErrorBody = Schemas["ApiError"]

// Flota
export type Vehicle = Schemas["Vehicle"]
export type CreateVehicle = Schemas["CreateVehicle"]
export type UpdateVehicle = Schemas["UpdateVehicle"]
export type UpdateVehicleStatus = Schemas["UpdateVehicleStatus"]
export type VehicleStatus = Schemas["VehicleStatus"]
export type VehicleType = Schemas["VehicleType"]
export type CreateVehicleType = Schemas["CreateVehicleType"]
export type UpdateVehicleType = Schemas["UpdateVehicleType"]

// Personal y cuadrillas
export type Driver = Schemas["Driver"]
export type CreateDriver = Schemas["CreateDriver"]
export type UpdateDriver = Schemas["UpdateDriver"]
export type CrewMember = Schemas["CrewMember"]
export type CreateCrewMember = Schemas["CreateCrewMember"]
export type UpdateCrewMember = Schemas["UpdateCrewMember"]
export type Crew = Schemas["Crew"]
export type CreateCrew = Schemas["CreateCrew"]
export type UpdateCrew = Schemas["UpdateCrew"]
export type Availability = Schemas["Availability"]
export type AvailabilityWindow = Schemas["AvailabilityWindow"]
export type MemberAvailability = Schemas["CrewMemberAvailability"]

// Rutas
export type Macroroute = Schemas["Macroroute"]
export type CreateMacroroute = Schemas["CreateMacroroute"]
export type UpdateMacrorouteGeometry = Schemas["UpdateMacrorouteGeometry"]
export type Microroute = Schemas["Microroute"]
export type CreateMicroroute = Schemas["CreateMicroroute"]
export type Neighborhood = Schemas["Neighborhood"]
export type Schedule = Schemas["Schedule"]
export type CreateSchedule = Schemas["CreateSchedule"]
export type UpdateSchedule = Schemas["UpdateSchedule"]

// Operación
export type Assignment = Schemas["Assignment"]
export type CreateAssignment = Schemas["CreateAssignment"]
export type AssignmentStatus = Schemas["AssignmentStatus"]
export type UpdateAssignment = Schemas["UpdateAssignment"]
export type WorkOrder = Schemas["WorkOrder"]
export type AssignmentLog = Schemas["AssignmentLog"]
export type MapData = Schemas["MapData"]
export type Position = Schemas["Position"]
export type DashboardSummary = Schemas["DashboardSummary"]
