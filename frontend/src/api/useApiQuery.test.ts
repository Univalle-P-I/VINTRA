import { describe, expect, it, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { ApiError } from "./client"
import { fieldErrors, useApiQuery } from "./useApiQuery"

describe("useApiQuery", () => {
  it("expone carga, datos y permite recargar", async () => {
    const load = vi.fn().mockResolvedValueOnce(["a"]).mockResolvedValueOnce(["a", "b"])
    const { result } = renderHook(() => useApiQuery(load))

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toEqual(["a"]))
    expect(result.current.loading).toBe(false)

    act(() => result.current.reload())
    // Mientras recarga conserva los datos anteriores.
    expect(result.current).toMatchObject({ loading: true, data: ["a"] })
    await waitFor(() => expect(result.current.data).toEqual(["a", "b"]))
  })

  it("informa el error de la API", async () => {
    const { result } = renderHook(() => useApiQuery(() => Promise.reject(new ApiError(403, "FORBIDDEN"))))

    await waitFor(() => expect(result.current.error?.code).toBe("FORBIDDEN"))
    expect(result.current.data).toBeUndefined()
  })

  it("no mezcla los datos de una clave con los de otra", async () => {
    const load = vi.fn((id: string) => new Promise<string>((resolve) => setTimeout(() => resolve(`barrios-${id}`), 5)))
    const { result, rerender } = renderHook(({ id }) => useApiQuery(() => load(id), id), { initialProps: { id: "m1" } })
    await waitFor(() => expect(result.current.data).toBe("barrios-m1"))

    rerender({ id: "m2" })
    expect(result.current.data).toBeUndefined()
    await waitFor(() => expect(result.current.data).toBe("barrios-m2"))
  })
})

describe("fieldErrors", () => {
  it("traduce los detalles de validación a mensajes por campo", () => {
    const error = new ApiError(400, "VALIDATION_ERROR", [
      { field: "plate", reason: "no válido" },
      { field: "capacityKg", reason: "no válido" },
      { field: "otro", reason: "motivo del backend" },
    ])

    expect(fieldErrors(error, { plate: "Placa inválida.", capacityKg: "Capacidad inválida." })).toEqual({
      plate: "Placa inválida.",
      capacityKg: "Capacidad inválida.",
      otro: "motivo del backend",
    })
    expect(fieldErrors(new Error("x"), {})).toEqual({})
  })
})
