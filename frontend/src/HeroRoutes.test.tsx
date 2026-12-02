import { render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import HeroRoutes from "./HeroRoutes"

afterEach(() => vi.unstubAllGlobals())

describe("HeroRoutes", () => {
  it("es decorativa: oculta a lectores de pantalla y sin controles ni clics", () => {
    const { container } = render(<HeroRoutes />)
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("button, a, [tabindex]").length).toBe(0)
    expect(container.querySelectorAll(".hero-layer").length).toBe(3)
  })

  it("los camiones salen solos hacia un punto y lo marcan como destino", async () => {
    const { container } = render(<HeroRoutes />)

    await waitFor(() => expect(container.querySelector(".sim-route")).not.toBeNull(), { timeout: 4000 })
    expect(container.querySelector(".sim-node.is-target")).not.toBeNull()
  })

  it("con movimiento reducido los camiones no se mueven", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }))
    const { container } = render(<HeroRoutes />)

    await new Promise((r) => setTimeout(r, 2200))
    expect(container.querySelector(".sim-route")).toBeNull()
  })
})
