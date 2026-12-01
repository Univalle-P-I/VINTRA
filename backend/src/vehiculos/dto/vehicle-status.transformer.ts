import { EstadoVehiculo } from '../entidades/vehiculo.entity';

const API_TO_DOMAIN_STATUS: Record<string, EstadoVehiculo> = {
  AVAILABLE: EstadoVehiculo.DISPONIBLE,
  IN_USE: EstadoVehiculo.EN_SERVICIO,
  MAINTENANCE: EstadoVehiculo.MANTENIMIENTO,
  OUT_OF_SERVICE: EstadoVehiculo.FUERA_DE_SERVICIO,
};

export function toDomainVehicleStatus(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return API_TO_DOMAIN_STATUS[value] ?? value;
}

export function toApiVehicleStatus(value: EstadoVehiculo): string {
  return (
    Object.entries(API_TO_DOMAIN_STATUS).find(
      ([, domainStatus]) => domainStatus === value,
    )?.[0] ?? value
  );
}
