import { EmptyState, PageHeading, Section } from "./ui"
import MapView from "./MapView"
import { LoadError, LoadingBlock } from "./QueryFeedback"
import { useRouteMapData } from "./useRouteMapData"

/** Vista de mapa a pantalla completa para administración y jefatura. */
export function MapPage() {
  const map = useRouteMapData()
  return <>
    <PageHeading title="Mapa" description="Territorio de Buenaventura con las rutas y posiciones registradas." />
    {map.loading && <LoadingBlock label="Cargando trazados del mapa" />}
    {map.error && <LoadError what="rutas y barrios para el mapa" error={map.error} onRetry={map.reload} />}
    <MapView data={map.data} label="Mapa operativo de Buenaventura" />
    <p className="muted">Las posiciones en tiempo real se mostrarán cuando el backend publique <code>GET /map-data</code>. El mapa carga trazados desde las consultas de rutas existentes.</p>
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
