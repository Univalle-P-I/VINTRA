import { EmptyState, PageHeading, Section } from "./ui"
import MapView from "./MapView"

/** Vista de mapa a pantalla completa para administración y jefatura. */
export function MapPage() {
  return <>
    <PageHeading title="Mapa" description="Territorio de Buenaventura con las rutas y posiciones registradas." />
    <MapView label="Mapa operativo de Buenaventura" />
  </>
}

/** Conductor: solo lo necesario para ejecutar su recorrido. */
export function DriverPanel() {
  return <>
    <PageHeading title="Mi recorrido" description="Tu asignación de hoy: microrruta, horario y vehículo." />
    <Section title="Asignación de hoy">
      <EmptyState title="No se encontró una asignación para hoy">
        <p>Cuando el jefe de operaciones te asigne una microrruta, aquí verás la cuadrilla, el vehículo y el horario. Si esperabas una asignación, consúltalo con tu jefe de operaciones.</p>
      </EmptyState>
    </Section>
    <Section title="Mi microrruta en el mapa">
      <MapView label="Mapa de mi recorrido en Buenaventura" />
    </Section>
  </>
}
