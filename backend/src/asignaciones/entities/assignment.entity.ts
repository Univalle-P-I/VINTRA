import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Driver } from '../../personal/entities/driver.entity';
import { MicrorouteSchedule } from '../../horarios/entities/microroute-schedule.entity';
import { Vehiculo } from '../../vehiculos/entidades/vehiculo.entity';

export enum AssignmentStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

@Entity({ name: 'assignment' })
@Unique('uq_assignment_schedule_start', [
  'microrouteSchedule',
  'scheduledStartAt',
])
@Check(
  'ck_assignment_scheduled_range',
  '"scheduled_end_at" >= "scheduled_start_at"',
)
@Check(
  'ck_assignment_actual_range',
  '"ended_at" IS NULL OR ("started_at" IS NOT NULL AND "ended_at" >= "started_at")',
)
export class Assignment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Driver, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'driver_id',
    foreignKeyConstraintName: 'fk_assignment_driver',
  })
  driver!: Relation<Driver>;

  @ManyToOne(() => MicrorouteSchedule, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'microroute_schedule_id',
    foreignKeyConstraintName: 'fk_assignment_microroute_schedule',
  })
  microrouteSchedule!: Relation<MicrorouteSchedule>;

  @ManyToOne(() => Vehiculo, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'vehicle_id',
    foreignKeyConstraintName: 'fk_assignment_vehicle',
  })
  vehicle!: Relation<Vehiculo>;

  @Column({
    name: 'assignment_status',
    type: 'enum',
    enum: AssignmentStatus,
    enumName: 'assignment_status',
  })
  assignmentStatus!: AssignmentStatus;

  @Column({ name: 'scheduled_start_at', type: 'timestamptz' })
  scheduledStartAt!: Date;

  @Column({ name: 'scheduled_end_at', type: 'timestamptz' })
  scheduledEndAt!: Date;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt!: Date | null;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt!: Date | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({
    name: 'updated_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  updatedAt!: Date;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  createdAt!: Date;
}
