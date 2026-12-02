import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ESTADO_VEHICULO_DATABASE_VALUES } from './entidades/vehiculo.entity';
import { ActualizarEstadoVehiculoDto } from './dto/actualizar-estado-vehiculo.dto';
import { ActualizarTipoVehiculoDto } from './dto/actualizar-tipo-vehiculo.dto';
import { ActualizarVehiculoDto } from './dto/actualizar-vehiculo.dto';
import { ConsultarVehiculosDto } from './dto/consultar-vehiculos.dto';
import { CrearTipoVehiculoDto } from './dto/crear-tipo-vehiculo.dto';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { VehiculosService } from './vehiculos.service';
import type { VehiculoConDisponibilidad } from './vehiculos.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class VehiculosController {
  constructor(private readonly vehiculosService: VehiculosService) {}

  @Get('vehicle-types')
  @Roles(roles.ADMIN, roles.OPERATOR)
  listarTipos() {
    return this.vehiculosService.listarTipos();
  }

  @Post('vehicle-types')
  @Roles(roles.ADMIN, roles.OPERATOR)
  crearTipo(
    @Body() dto: CrearTipoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vehiculosService.crearTipo(dto, actor.id, ip);
  }

  @Patch('vehicle-types/:id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  actualizarTipo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarTipoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vehiculosService.actualizarTipo(id, dto, actor.id, ip);
  }

  @Get('vehicles/statuses')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  listarEstados() {
    return this.vehiculosService.listarEstados().map((status) => ({
      code: status.dbCode,
      label: status.label,
      allowsAssignment: status.allowsAssignment,
      allowedNextStatuses: status.allowedNextStatuses.map(
        (nextStatus) => ESTADO_VEHICULO_DATABASE_VALUES[nextStatus],
      ),
    }));
  }

  @Get('vehicles')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  async listar(
    @Query() query: ConsultarVehiculosDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    const vehicles = await this.vehiculosService.listar(query, actor);
    return vehicles.map((vehicle) => this.toResponse(vehicle));
  }

  @Get('vehicles/:id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async obtener(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.toResponse(await this.vehiculosService.obtener(id, actor));
  }

  @Post('vehicles')
  @Roles(roles.ADMIN)
  async crear(
    @Body() dto: CrearVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.toResponse(await this.vehiculosService.crear(dto, actor.id, ip));
  }

  @Patch('vehicles/:id/status')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async actualizarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarEstadoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.toResponse(
      await this.vehiculosService.actualizarEstado(id, dto, actor.id, ip),
    );
  }

  @Patch('vehicles/:id')
  @Roles(roles.ADMIN)
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Debe indicar al menos un campo para actualizar.');
    }
    return this.toResponse(
      await this.vehiculosService.actualizar(id, dto, actor.id, ip),
    );
  }

  private toResponse(vehicle: VehiculoConDisponibilidad) {
    return {
      id: vehicle.id,
      vehicleTypeId: vehicle.tipoVehiculo.id,
      vehicleStatus: vehicle.estado,
      plate: vehicle.placa.trimEnd(),
      capacityKg: Number(vehicle.capacidadKg),
      capacityYd3: Number(vehicle.capacidadYd3),
      isActive: vehicle.activo,
      isAssignable: vehicle.esAsignable,
      outOfServiceReason: vehicle.motivoInhabilitacion,
      createdAt: vehicle.creadoEn,
      updatedAt: vehicle.actualizadoEn,
    };
  }
}
