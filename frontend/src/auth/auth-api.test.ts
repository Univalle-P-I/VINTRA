import { beforeEach, describe, expect, it, vi } from "vitest"
import { apiRequest } from "../api/client"
import { clearTokens, readTokens, saveTokens } from "./session-store"
import { logout } from "./auth-api"

vi.mock("../api/client", () => ({
  apiRequest: vi.fn(),
  isPendingService: vi.fn(),
}))

const apiRequestMock = vi.mocked(apiRequest)

describe("logout", () => {
  beforeEach(() => {
    clearTokens()
    apiRequestMock.mockReset()
  })

  it("revoca la sesión del servidor y limpia los tokens locales", async () => {
    saveTokens({ accessToken: "access-token", refreshToken: "refresh-token" })
    apiRequestMock.mockResolvedValue(undefined)

    await logout()

    expect(apiRequestMock).toHaveBeenCalledExactlyOnceWith("/auth/logout", {
      method: "POST",
    })
    expect(readTokens()).toBeNull()
  })

  it("limpia los tokens locales aunque no pueda contactar el servidor", async () => {
    const networkError = new Error("network unavailable")
    saveTokens({ accessToken: "access-token", refreshToken: "refresh-token" })
    apiRequestMock.mockRejectedValue(networkError)

    await expect(logout()).rejects.toBe(networkError)

    expect(readTokens()).toBeNull()
  })
})
