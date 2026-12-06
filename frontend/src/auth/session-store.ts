/**
 * Guarda los tokens de la sesión en `sessionStorage`: sobreviven a recargar la
 * página pero se borran al cerrar la pestaña. Si el navegador bloquea el
 * almacenamiento, se usa una copia en memoria.
 */
export type StoredTokens = { accessToken: string; refreshToken: string }

const STORAGE_KEY = "vintra.session"
let memoryTokens: StoredTokens | null = null

function isTokens(value: unknown): value is StoredTokens {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as StoredTokens).accessToken === "string" &&
    typeof (value as StoredTokens).refreshToken === "string"
  )
}

export function readTokens(): StoredTokens | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isTokens(parsed)) return parsed
    }
  } catch {
    // Almacenamiento no disponible o contenido dañado: se usa la memoria.
  }
  return memoryTokens
}

export function saveTokens(tokens: StoredTokens): void {
  memoryTokens = { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(memoryTokens))
  } catch {
    // Se conserva solo en memoria.
  }
}

export function clearTokens(): void {
  memoryTokens = null
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nada que limpiar.
  }
}
