import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest, onSessionExpired } from './client'
import { clearTokens, readTokens, saveTokens } from '../auth/session-store'
import { fetchCurrentUser, login, logout, uiRoleFor } from '../auth/auth-api'

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('cliente de la API', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const headersOf = (call: number) =>
    (fetchMock.mock.calls[call][1] ?? {}).headers as Record<string, string>
  const bodyOf = (call: number) =>
    JSON.parse(String((fetchMock.mock.calls[call][1] ?? {}).body))

  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3002/')
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearTokens()
  })

  afterEach(() => {
    onSessionExpired(null)
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('envía el access token guardado y usa el prefijo /api/v1', async () => {
    saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }))

    await expect(apiRequest('/personal/drivers')).resolves.toEqual({ ok: true })

    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3002/api/v1/personal/drivers')
    expect(headersOf(0).Authorization).toBe('Bearer access-1')
  })

  it('convierte el error común del backend en ApiError con mensaje en español', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, { statusCode: 409, code: 'CONFLICT', message: 'x', details: [], requestId: 'r' }),
    )

    const error: unknown = await apiRequest('/cuadrillas', { method: 'POST', body: {} }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'CONFLICT' })
    expect((error as ApiError).message).toMatch(/conflicto/i)
  })

  it('informa un error de red cuando el servidor no responde', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(apiRequest('/auth/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('renueva la sesión una vez ante un 401 y repite la petición', async () => {
    saveTokens({ accessToken: 'vencido', refreshToken: 'refresh-1' })
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 'AUTHENTICATION_REQUIRED' }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'access-2', refreshToken: 'refresh-2' }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'u-1' }))

    await expect(apiRequest('/auth/me')).resolves.toEqual({ id: 'u-1' })

    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:3002/api/v1/auth/refresh')
    expect(bodyOf(1)).toEqual({ refreshToken: 'refresh-1' })
    expect(headersOf(2).Authorization).toBe('Bearer access-2')
    expect(readTokens()).toEqual({ accessToken: 'access-2', refreshToken: 'refresh-2' })
  })

  it('comparte una sola renovación entre peticiones simultáneas', async () => {
    saveTokens({ accessToken: 'vencido', refreshToken: 'refresh-1' })
    fetchMock.mockImplementation(async (url, init) => {
      const auth = ((init ?? {}).headers as Record<string, string>).Authorization
      if (String(url).endsWith('/auth/refresh')) {
        return jsonResponse(200, { accessToken: 'access-2', refreshToken: 'refresh-2' })
      }
      return auth === 'Bearer access-2' ? jsonResponse(200, { ok: true }) : jsonResponse(401, {})
    })

    await Promise.all([apiRequest('/a'), apiRequest('/b')])

    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/refresh'))
    expect(refreshCalls).toHaveLength(1)
  })

  it('borra la sesión y avisa si no se puede renovar', async () => {
    saveTokens({ accessToken: 'vencido', refreshToken: 'usado' })
    const expired = vi.fn()
    onSessionExpired(expired)
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 'AUTHENTICATION_REQUIRED' }))
      .mockResolvedValueOnce(jsonResponse(401, { code: 'AUTHENTICATION_REQUIRED' }))

    await expect(apiRequest('/auth/me')).rejects.toMatchObject({ status: 401 })

    expect(readTokens()).toBeNull()
    expect(expired).toHaveBeenCalledOnce()
  })

  describe('autenticación', () => {
    it('inicia sesión sin token previo y guarda los tokens recibidos', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          user: { id: 'u-1', firstName: 'Ana', lastName: 'Ríos', roles: ['ADMIN'] },
        }),
      )

      const user = await login('  admin@vintra.test ', 'Clave-1!')

      expect(user.roles).toEqual(['ADMIN'])
      expect(readTokens()).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1' })
      expect(headersOf(0).Authorization).toBeUndefined()
      expect(bodyOf(0)).toEqual({ email: 'admin@vintra.test', password: 'Clave-1!' })
    })

    it('no consulta /me si no hay sesión guardada', async () => {
      await expect(fetchCurrentUser()).resolves.toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('cierra la sesión local aunque el backend falle', async () => {
      saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

      await expect(logout()).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })

      expect(readTokens()).toBeNull()
    })

    it('traduce los roles del backend al rol de mayor alcance de la interfaz', () => {
      expect(uiRoleFor(['DRIVER', 'ADMIN'])).toBe('admin')
      expect(uiRoleFor(['OP'])).toBe('ops')
      expect(uiRoleFor(['DRIVER'])).toBe('driver')
      expect(uiRoleFor([])).toBeNull()
    })
  })
})
