import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import ChangePasswordModal from "./ChangePasswordModal"
import AppShell from "./AppShell"
import { ApiError } from "./api/client"
import { changePassword, fetchCurrentUser } from "./auth/auth-api"
import { passwordIsValid } from "./auth/password-rules"

vi.mock("./auth/auth-api", () => ({ changePassword: vi.fn(), fetchCurrentUser: vi.fn() }))

async function fill(current: string, next: string, confirm = next) {
  const user = userEvent.setup()
  if (current) await user.type(screen.getByLabelText("Contraseña actual"), current)
  await user.type(screen.getByLabelText("Nueva contraseña"), next)
  await user.type(screen.getByLabelText("Confirmar nueva contraseña"), confirm)
  await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }))
}

describe("ChangePasswordModal", () => {
  beforeEach(() => vi.clearAllMocks())

  it("exige las reglas del contrato y que la confirmación coincida antes de llamar a la API", async () => {
    render(<ChangePasswordModal onClose={vi.fn()} onSaved={vi.fn()} />)
    await fill("", "corta", "otra")

    expect(screen.getByText("Escribe tu contraseña actual.")).toBeInTheDocument()
    expect(screen.getByText("La nueva contraseña no cumple todos los requisitos.")).toBeInTheDocument()
    expect(screen.getByText("Las contraseñas no coinciden.")).toBeInTheDocument()
    expect(changePassword).not.toHaveBeenCalled()
  })

  it("cambia la contraseña con PATCH /auth/password", async () => {
    vi.mocked(changePassword).mockResolvedValue(undefined)
    const onSaved = vi.fn()
    render(<ChangePasswordModal onClose={vi.fn()} onSaved={onSaved} />)
    await fill("Vieja-2026!", "Nueva-2026!")

    expect(changePassword).toHaveBeenCalledWith("Vieja-2026!", "Nueva-2026!")
    expect(onSaved).toHaveBeenCalled()
  })

  it("marca la contraseña actual cuando el backend responde 401", async () => {
    vi.mocked(changePassword).mockRejectedValue(new ApiError(401, "AUTHENTICATION_REQUIRED"))
    const onSaved = vi.fn()
    render(<ChangePasswordModal onClose={vi.fn()} onSaved={onSaved} />)
    await fill("Equivocada-1!", "Nueva-2026!")

    expect(await screen.findByText("La contraseña actual no es correcta.")).toBeInTheDocument()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("reproduce el criterio IsStrongPassword y MaxLength del backend", () => {
    expect(passwordIsValid("Nueva-2026!")).toBe(true)
    expect(passwordIsValid("Nueva 2026A")).toBe(true)

    // validator.js solo reconoce A-Z, a-z y 0-9; sus símbolos son una lista cerrada.
    expect(passwordIsValid("ñandú-2026!Ñ")).toBe(false)
    expect(passwordIsValid("ABÇDEFG1!")).toBe(false)
    for (const symbol of ["¿", "¡", "€", "°"]) {
      expect(passwordIsValid(`Nueva2026${symbol}`)).toBe(false)
    }

    expect(passwordIsValid(`A${"a".repeat(125)}1!`)).toBe(true)
    expect(passwordIsValid(`A${"a".repeat(126)}1!`)).toBe(false)
    // MaxLength cuenta una pareja sustituta como un carácter.
    expect(passwordIsValid(`A${"a".repeat(124)}1!😀`)).toBe(true)
    expect(passwordIsValid("Ab1!")).toBe(false)
  })
})

describe("AppShell", () => {
  it("muestra el nombre de quien inició sesión y abre el cambio de contraseña", async () => {
    vi.mocked(fetchCurrentUser).mockResolvedValue({ id: "u1", firstName: "Laura", lastName: "Mina", roles: ["ADMIN"] })
    const user = userEvent.setup()
    render(<AppShell role="admin" screen="overview" onNavigate={vi.fn()} onLogout={vi.fn()} onHome={vi.fn()}><p>Contenido</p></AppShell>)

    expect(await screen.findByText("Laura Mina · Administrador")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }))
    expect(screen.getByRole("dialog", { name: "Cambiar contraseña" })).toBeInTheDocument()
  })
})
