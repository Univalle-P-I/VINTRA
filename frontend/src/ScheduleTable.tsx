import { Badge, DataTable, EmptyState } from "./ui"
import type { Column } from "./ui"
import type { Schedule } from "./api/types"
import { DAYS } from "./days"

/** Recorta "HH:MM:SS" a "HH:MM" para mostrarlo. */
const hhmm = (time: string) => time.slice(0, 5)

/** Horarios de recolección (`Schedule` del contrato: días ISO 1–7 agrupados por horario). */
export function ScheduleTable({ schedules, emptyText }: { schedules: Schedule[]; emptyText: string }) {
  const columns: Column<Schedule>[] = [
    { header: "Horario", render: (s) => <strong>{s.name ?? "Sin nombre"}</strong> },
    { header: "Microrruta", render: (s) => s.microrouteName ?? "Microrruta no encontrada" },
    { header: "Días", render: (s) => [...s.daysOfWeek].sort((a, b) => a - b).map((d) => DAYS[d - 1]?.short ?? d).join(", ") },
    { header: "Horario de recolección", render: (s) => `${hhmm(s.startTime)} – ${hhmm(s.endTime)}` },
    { header: "Estado", render: (s) => <Badge tone={s.isActive ? "ok" : "neutral"}>{s.isActive ? "Activo" : "Inactivo"}</Badge> },
  ]
  return <DataTable caption="Horarios de recolección" columns={columns} rows={schedules} empty={<EmptyState title="No hay horarios para mostrar"><p>{emptyText}</p></EmptyState>} />
}
