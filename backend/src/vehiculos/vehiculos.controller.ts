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
import { ActualizarEstadoVehiculoDto } from './dto/actualizar-estado-vehiculo.dto';
import { ActualizarTipoVehiculoDto } from './dto/actualizar-tipo-vehiculo.dto';
import { ActualizarVehiculoDto } from './dto/actualizar-vehiculo.dto';
import { ConsultarVehiculosDto } from './dto/consultar-vehiculos.dto';
import { ListarTiposVehiculoDto } from './dto/listar-tipos-vehiculo.dto';
import { CrearTipoVehiculoDto } from './dto/crear-tipo-vehiculo.dto';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { toApiVehicleStatus } from './dto/vehicle-status.transformer';
import { EstadoVehiculo } from './entidades/vehiculo.entity';
import { VehiculosService } from './vehiculos.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class VehiculosController {
  constructor(private readonly vehiculosService: VehiculosService) {}

  @Get('vehicle-types')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async listarTipos(@Query() query: ListarTiposVehiculoDto = {}) {
    const tipos = await this.vehiculosService.listarTipos(query.isActive);
    return tipos.map((tipo) => ({
      id: tipo.id,
      code: tipo.codigo,
      name: tipo.nombre,
      isActive: tipo.activo,
    }));
  }

  @Post('vehicle-types')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async crearTipo(
    @Body() dto: CrearTipoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const tipo = await this.vehiculosService.crearTipo(dto, actor.id, ip);
    return {
      id: tipo.id,
      code: tipo.codigo,
      name: tipo.nombre,
      isActive: tipo.activo,
    };
  }

  @Patch('vehicle-types/:id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async actualizarTipo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarTipoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (
      dto.code === undefined &&
      dto.name === undefined &&
      dto.isActive === undefined
    ) {
      throw new BadRequestException(
        'Debe enviar al menos un campo para actualizar.',
      );
    }
    const tipo = await this.vehiculosService.actualizarTipo(
      id,
      dto,
      actor.id,
      ip,
    );
    return {
      id: tipo.id,
      code: tipo.codigo,
      name: tipo.nombre,
      isActive: tipo.activo,
    };
  }

  @Get('vehicles/statuses')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  listarEstados() {
    return this.vehiculosService.listarEstados().map((status) => ({
      code: status.dbCode,
      label: status.label,
      allowsAssignment: status.allowsAssignment,
      allowedNextStatuses: status.allowedNextStatuses.map(toApiVehicleStatus),
    }));
  }

  @Get('vehicles')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  async listar(
    @Query() query: ConsultarVehiculosDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    const vehiculos = await this.vehiculosService.listar(query, actor);
    return vehiculos.map((vehiculo) => this.toVehicleResponse(vehiculo));
  }

  @Get('vehicles/:id')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  async obtener(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.toVehicleResponse(
      await this.vehiculosService.obtener(id, actor),
    );
  }

  @Post('vehicles')
  @Roles(roles.ADMIN)
  async crear(
    @Body() dto: CrearVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.toVehicleResponse(
      await this.vehiculosService.crear(dto, actor.id, ip),
    );
  }

  @Patch('vehicles/:id/status')
  @Roles(roles.ADMIN, roles.OPERATOR)
  async actualizarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarEstadoVehiculoDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.toVehicleResponse(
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
    if (
      dto.vehicleTypeId === undefined &&
      dto.vehicleStatus === undefined &&
      dto.plate === undefined &&
      dto.capacityKg === undefined &&
      dto.capacityYd3 === undefined &&
      dto.isActive === undefined
    ) {
      throw new BadRequestException(
        'Debe enviar al menos un campo para actualizar.',
      );
    }
    return this.toVehicleResponse(
      await this.vehiculosService.actualizar(id, dto, actor.id, ip),
    );
  }

  private toVehicleResponse(vehiculo: {
    id: string;
    tipoVehiculo: { id: string };
    estado: EstadoVehiculo;
    placa: string;
    capacidadKg: string;
    capacidadYd3: string;
    activo: boolean;
    creadoEn: Date;
    actualizadoEn: Date;
    esAsignable: boolean;
    motivoInhabilitacion: string | null;
  }) {
    return {
      id: vehiculo.id,
      vehicleTypeId: vehiculo.tipoVehiculo.id,
      vehicleStatus: toApiVehicleStatus(vehiculo.estado),
      plate: vehiculo.placa.trim(),
      capacityKg: Number(vehiculo.capacidadKg),
      capacityYd3: Number(vehiculo.capacidadYd3),
      isActive: vehiculo.activo,
      isAssignable: vehiculo.esAsignable,
      outOfServiceReason: vehiculo.motivoInhabilitacion,
      createdAt: vehiculo.creadoEn.toISOString(),
      updatedAt: vehiculo.actualizadoEn.toISOString(),
    };
  }
}
