import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "./client"

export type QueryState<T> = {
  data: T | undefined
  error: ApiError | null
  loading: boolean
  /** Vuelve a consultar, por ejemplo después de crear un registro. */
  reload: () => void
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, "REQUEST_ERROR")
}

/**
 * Consulta la API al montar el componente y cada vez que cambia `key`.
 * Mientras recarga conserva los datos anteriores para que la tabla no parpadee.
 */
export function useApiQuery<T>(load: () => Promise<T>, key = ""): QueryState<T> {
  const [version, setVersion] = useState(0)
  // Cada consulta se identifica por su clave y versión; así "cargando" se
  // deriva de si ya llegó la respuesta de la consulta actual.
  const token = `${key}#${version}`
  const [result, setResult] = useState<{ token: string; data?: T; error: ApiError | null } | null>(null)
  // Últimos datos recibidos para esta misma clave (se muestran mientras recarga).
  const [lastData, setLastData] = useState<{ key: string; data: T } | null>(null)
  // La función puede cambiar en cada render; se usa siempre la última.
  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load })

  useEffect(() => {
    let active = true
    loadRef.current()
      .then((data) => {
        if (!active) return
        setLastData({ key, data })
        setResult({ token, data, error: null })
      })
      .catch((reason: unknown) => { if (active) setResult({ token, error: toApiError(reason) }) })
    return () => { active = false }
  }, [key, token])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const settled = result?.token === token
  return {
    data: settled && result.error === null ? result.data : lastData?.key === key ? lastData.data : undefined,
    error: settled ? result.error : null,
    loading: !settled,
    reload,
  }
}

/**
 * Convierte los `details` de un error 400 en mensajes por campo del formulario.
 * `messages` traduce cada campo del contrato a un texto para el usuario; si no
 * hay traducción se usa el motivo que envía el backend.
 */
export function fieldErrors(error: unknown, messages: Record<string, string>): Record<string, string> {
  if (!(error instanceof ApiError)) return {}
  const result: Record<string, string> = {}
  for (const detail of error.details) {
    const field = detail.field.split(".")[0]
    result[field] ??= messages[field] ?? detail.reason
  }
  return result
}
