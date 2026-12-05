import { ApiProperty } from '@nestjs/swagger';
import { ApiMultiLineString } from '../../rutas/decorators/api-multilinestring.decorator';
import { MicrorouteNeighborhoodResponseDto } from '../../rutas/microrutas/dto/microroute-neighborhood-response.dto';
import { AssignmentStatus } from '../entities/assignment.entity';

export class WorkOrderShiftDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  name!: string | null;

  @ApiProperty({ type: String, example: '06:00:00' })
  startTime!: string;

  @ApiProperty({ type: String, example: '10:00:00' })
  endTime!: string;
}

export class WorkOrderScheduleDTO {
  @ApiProperty({ type: String, format: 'date', example: '2026-12-07' })
  date!: string;

  @ApiProperty({
    type: Number,
    minimum: 1,
    maximum: 7,
    description: 'ISO weekday: Monday is 1 and Sunday is 7.',
  })
  dayOfWeek!: number;

  @ApiProperty({ type: WorkOrderShiftDTO })
  shift!: WorkOrderShiftDTO;
}

export class WorkOrderExecutionDTO {
  @ApiProperty({ type: String, format: 'date-time' })
  scheduledStartAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  scheduledEndAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  startedAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endedAt!: string | null;
}

export class WorkOrderDriverDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  fullName!: string;
}

export class WorkOrderVehicleTypeDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  name!: string;
}

export class WorkOrderVehicleDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  plate!: string;

  @ApiProperty({ type: WorkOrderVehicleTypeDTO })
  type!: WorkOrderVehicleTypeDTO;

  @ApiProperty({ type: String, description: 'Capacity in kilograms.' })
  capacityKg!: string;

  @ApiProperty({ type: String, description: 'Capacity in cubic yards.' })
  capacityYd3!: string;
}

export class WorkOrderCrewMemberDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  fullName!: string;
}

export class WorkOrderCrewDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: WorkOrderCrewMemberDTO, isArray: true })
  members!: WorkOrderCrewMemberDTO[];
}

export class WorkOrderRouteDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  microrouteScheduleId!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  macroRouteId!: string;

  @ApiProperty({ type: String })
  macroRouteName!: string;

  @ApiProperty({ type: String })
  macroRouteCode!: string;

  @ApiMultiLineString()
  geometry!: unknown;

  @ApiProperty({ type: MicrorouteNeighborhoodResponseDto, isArray: true })
  neighborhoods!: MicrorouteNeighborhoodResponseDto[];
}

export class WorkOrderDTO {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: AssignmentStatus, enumName: 'AssignmentStatus' })
  assignmentStatus!: AssignmentStatus;

  @ApiProperty({ type: WorkOrderScheduleDTO })
  schedule!: WorkOrderScheduleDTO;

  @ApiProperty({ type: WorkOrderExecutionDTO })
  execution!: WorkOrderExecutionDTO;

  @ApiProperty({ type: WorkOrderDriverDTO })
  driver!: WorkOrderDriverDTO;

  @ApiProperty({ type: WorkOrderVehicleDTO })
  vehicle!: WorkOrderVehicleDTO;

  @ApiProperty({ type: WorkOrderCrewDTO, nullable: true })
  crew!: WorkOrderCrewDTO | null;

  @ApiProperty({ type: WorkOrderRouteDTO })
  route!: WorkOrderRouteDTO;
}
