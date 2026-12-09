import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import PasswordRecoveryPage from "./PasswordRecoveryPage"
import { resetPassword } from "./auth/auth-api"

vi.mock("./auth/auth-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./auth/auth-api")>()),
  resetPassword: vi.fn(),
}))

const resetPasswordMock = vi.mocked(resetPassword)

beforeEach(() => {
  resetPasswordMock.mockReset().mockResolvedValue(undefined)
})

describe("PasswordRecoveryPage", () => {
  it("accepts a valid 128-character password containing supplementary Unicode characters", async () => {
    const password = "Aa1!" + "😀".repeat(124)
    expect(Array.from(password)).toHaveLength(128)
    const user = userEvent.setup()
    render(<PasswordRecoveryPage token="reset-token" onBack={vi.fn()} />)

    const passwordInput = screen.getByLabelText("Nueva contraseña")
    const confirmationInput = screen.getByLabelText("Confirma la contraseña")
    expect(passwordInput).not.toHaveAttribute("maxlength")
    expect(confirmationInput).not.toHaveAttribute("maxlength")
    fireEvent.change(passwordInput, { target: { value: password } })
    fireEvent.change(confirmationInput, { target: { value: password } })
    await user.click(screen.getByRole("button", { name: "Guardar contraseña" }))

    expect(resetPasswordMock).toHaveBeenCalledExactlyOnceWith("reset-token", password)
    expect(await screen.findByRole("status")).toHaveTextContent("Tu contraseña quedó establecida.")
  })

  it("rejects a password longer than the shared Unicode-aware limit", async () => {
    const password = "Aa1!" + "😀".repeat(125)
    const user = userEvent.setup()
    render(<PasswordRecoveryPage token="reset-token" onBack={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: password } })
    fireEvent.change(screen.getByLabelText("Confirma la contraseña"), { target: { value: password } })
    await user.click(screen.getByRole("button", { name: "Guardar contraseña" }))

    expect(screen.getByRole("alert")).toHaveTextContent("Usa entre 8 y 128 caracteres")
    expect(resetPasswordMock).not.toHaveBeenCalled()
  })
})
