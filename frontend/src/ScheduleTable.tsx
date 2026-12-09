import { Badge, DataTable, EmptyState } from "./ui"
import type { Column } from "./ui"
import type { Schedule, Microroute } from "./api/types"
import { DAYS } from "./days"

export function ScheduleTable({ schedules, microroutes, emptyText, canManage = false, onEdit, onToggle }: { schedules: Schedule[]; microroutes: Microroute[]; emptyText: string; canManage?: boolean; onEdit?: (schedule: Schedule) => void; onToggle?: (schedule: Schedule) => void }) {
  const nameOf = (id: string) => microroutes.find((m) => m.id === id)?.name ?? "Microrruta no encontrada"
  const columns: Column<Schedule>[] = [
    { header: "Horario", render: (s) => <strong>{s.name ?? "Horario sin nombre"}</strong> },
    { header: "Microrruta", render: (s) => s.microrouteName ?? nameOf(s.microrouteId) },
    { header: "Días", render: (s) => s.daysOfWeek.map((d) => DAYS[d - 1]?.short ?? String(d)).join(", ") },
    { header: "Horario de recolección", render: (s) => `${s.startTime.slice(0, 5)} – ${s.endTime.slice(0, 5)}` },
    { header: "Estado", render: (s) => <Badge tone={s.isActive ? "ok" : "neutral"}>{s.isActive ? "Activo" : "Inactivo"}</Badge> },
    ...(canManage ? [{ header: "Acciones", render: (s: Schedule) => <div className="actions"><button className="button button-quiet" onClick={() => onEdit?.(s)} type="button">Editar</button><button className="button button-quiet" onClick={() => onToggle?.(s)} type="button">{s.isActive ? "Desactivar" : "Activar"}</button></div> }] : []),
  ]
  return <DataTable caption="Horarios de recolección" columns={columns} rows={schedules} empty={<EmptyState title="No hay horarios para mostrar"><p>{emptyText}</p></EmptyState>} />
}
