import { describe, expect, it } from "vitest"
import { isVehicleAssignable } from "./domain"

describe("isVehicleAssignable", () => {
  it("solo permite vehículos activos con estado disponible", () => {
    expect(isVehicleAssignable({ isActive: true, status: "Disponible" })).toBe(true)

    for (const status of ["En operación", "Mantenimiento", "Inhabilitado"] as const) {
      expect(isVehicleAssignable({ isActive: true, status })).toBe(false)
    }

    expect(isVehicleAssignable({ isActive: false, status: "Disponible" })).toBe(false)
  })
})
