import { Controller } from '@nestjs/common';
import { SeguimientoService } from './seguimiento.service';

/**
 * Base del módulo para las operaciones de posición por asignación, aún pendientes.
 * GET /map-data se expone en MapDataController.
 */
@Controller('seguimiento')
export class SeguimientoController {
  constructor(protected readonly seguimientoService: SeguimientoService) {}
}