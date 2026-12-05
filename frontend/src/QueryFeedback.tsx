import type { ReactNode } from "react"
import { isPendingService } from "./api/client"
import type { ApiError } from "./api/client"
import { Button, EmptyState } from "./ui"

/** Marcador mientras llega la primera respuesta de la API. */
export function LoadingBlock({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} role="status" style={{ display: "grid", gap: 10 }}>
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton" style={{ width: "60%" }} />
    </div>
  )
}

/** Error al consultar: explica qué falló y permite reintentar. */
export function LoadError({ what, error, onRetry }: { what: string; error: ApiError; onRetry: () => void }) {
  return (
    <EmptyState title={`No se pudieron cargar ${what}`} action={<Button onClick={onRetry}>Reintentar</Button>}>
      <p role="alert">{error.message}</p>
    </EmptyState>
  )
}

/**
 * Funcionalidad cuyo contrato existe en docs/openapi.yaml pero que el backend
 * todavía no implementa. Se muestra en lugar de datos simulados.
 */
export function PendingService({ title, operations, children }: { title: string; operations: string[]; children?: ReactNode }) {
  return (
    <EmptyState title={title}>
      {children}
      <p className="muted">
        Disponible cuando el backend publique {operations.map((op, i) => (
          <span key={op}>{i > 0 && (i === operations.length - 1 ? " y " : ", ")}<code>{op}</code></span>
        ))}.
      </p>
    </EmptyState>
  )
}

/**
 * Elige qué mostrar según el estado de una consulta: cargando, error o el
 * contenido. Mientras recarga con datos previos, sigue mostrando el contenido.
 * Si la operación aún no existe en el backend (404) y se indica `pending`,
 * muestra ese aviso en lugar de un error.
 */
export function QueryView<T>({
  query, what, pending, children,
}: {
  query: { data: T | undefined; error: ApiError | null; loading: boolean; reload: () => void }
  what: string
  pending?: ReactNode
  children: (data: T) => ReactNode
}) {
  if (query.error && query.data === undefined) {
    if (pending && isPendingService(query.error)) return <>{pending}</>
    return <LoadError error={query.error} onRetry={query.reload} what={what} />
  }
  if (query.data === undefined) return <LoadingBlock label={`Cargando ${what}`} />
  return <>{children(query.data)}</>
 */
export function QueryView<T>({
  query, what, children,
}: {
  query: { data: T | undefined; error: ApiError | null; loading: boolean; reload: () => void }
  what: string
  children: (data: T) => ReactNode
}) {
  if (query.error && query.data === undefined) return <LoadError error={query.error} onRetry={query.reload} what={what} />
  if (query.data === undefined) return <LoadingBlock label={`Cargando ${what}`} />
  return <>{query.error && <LoadError error={query.error} onRetry={query.reload} what={what} />}{children(query.data)}</>
}
