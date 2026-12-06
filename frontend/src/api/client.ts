import { clearTokens, readTokens, saveTokens } from "../auth/session-store"

/** Todas las rutas de negocio del backend cuelgan de este prefijo. */
export const API_PREFIX = "/api/v1"

/**
 * Origen del backend. Con `VITE_API_URL` vacío se usa el mismo origen de la
 * página (útil detrás de un proxy); si no, se respeta la URL configurada.
 */
export function apiBaseUrl(): string {
  return (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")
}

export type ApiErrorDetail = { field: string; reason: string }

/** Mensajes para cada `code` del formato común de errores (ApiError en docs/openapi.yaml). */
export const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "Hay datos con un formato no válido.",
  AUTHENTICATION_REQUIRED: "Tu sesión no es válida. Vuelve a iniciar sesión.",
  FORBIDDEN: "No tienes permisos para realizar esta operación.",
  NOT_FOUND: "El recurso solicitado no existe.",
  CONFLICT: "La operación entra en conflicto con los datos actuales.",
  REQUEST_ERROR: "No se pudo procesar la solicitud.",
  INTERNAL_ERROR: "El servidor tuvo un problema. Intenta de nuevo en unos minutos.",
  NETWORK_ERROR: "No se pudo conectar con el servidor. Revisa tu conexión.",
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: ApiErrorDetail[]

  constructor(status: number, code: string, details: ApiErrorDetail[] = []) {
    super(ERROR_MESSAGES[code] ?? ERROR_MESSAGES.REQUEST_ERROR)
    this.name = "ApiError"
    this.status = status
    this.code = code
    this.details = details
  }
}

/**
 * El backend responde `404 NOT_FOUND` a una ruta que aún no implementa. Las
 * pantallas usan esto para mostrar "servicio pendiente" en lugar de un error;
 * cuando el backend publique la operación, la pantalla funciona sin cambios.
 */
export function isPendingService(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === "NOT_FOUND"
}

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  /** `false` para rutas públicas como el login: no envía ni renueva tokens. */
  auth?: boolean
  /** `false` para no intentar renovar la sesión si responde 401. */
  retryOnUnauthorized?: boolean
}

let refreshing: Promise<boolean> | null = null
let sessionExpiredHandler: (() => void) | null = null

/** La aplicación registra aquí qué hacer cuando la sesión ya no se puede renovar. */
export function onSessionExpired(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

async function send(path: string, { method = "GET", body, auth = true }: RequestOptions) {
  const headers: Record<string, string> = { Accept: "application/json" }
  if (body !== undefined) headers["Content-Type"] = "application/json"

  const tokens = auth ? readTokens() : null
  if (tokens) headers.Authorization = `Bearer ${tokens.accessToken}`

  try {
    return await fetch(`${apiBaseUrl()}${API_PREFIX}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "NETWORK_ERROR")
  }
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T

  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const record = (typeof data === "object" && data !== null ? data : {}) as {
      code?: unknown
      details?: unknown
    }
    throw new ApiError(
      response.status,
      typeof record.code === "string" ? record.code : "REQUEST_ERROR",
      Array.isArray(record.details) ? (record.details as ApiErrorDetail[]) : [],
    )
  }
  return data as T
}

/**
 * Pide un par de tokens nuevo con el refresh token. Si varias peticiones
 * reciben 401 a la vez, comparten una sola renovación: el refresh token es de
 * un solo uso y dos renovaciones simultáneas cerrarían la sesión.
 */
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const tokens = readTokens()
    if (!tokens) return false
    try {
      const response = await send("/auth/refresh", {
        method: "POST",
        body: { refreshToken: tokens.refreshToken },
        auth: false,
      })
      if (!response.ok) return false
      saveTokens(await parse(response))
      return true
    } catch {
      return false
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/**
 * Llama a la API con el token de la sesión. Si el access token venció (401),
 * renueva la sesión una vez y repite la petición; si no se puede renovar,
 * borra la sesión y avisa a la aplicación.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options)

  const canRetry = options.auth !== false && options.retryOnUnauthorized !== false
  if (response.status === 401 && canRetry && readTokens()) {
    if (await refreshSession()) {
      return parse<T>(await send(path, options))
    }
    clearTokens()
    sessionExpiredHandler?.()
  }

  return parse<T>(response)
}
