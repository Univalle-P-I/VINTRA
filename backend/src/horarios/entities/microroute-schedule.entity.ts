import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Microruta } from '../../rutas/microrutas/entities/microruta.entity';
import { Schedule } from './schedule.entity';

@Entity({ name: 'microroute_schedule' })
@Unique('uq_microroute_schedule', ['microroute', 'schedule', 'dayOfWeek'])
export class MicrorouteSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Microruta, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'microroute_id',
    foreignKeyConstraintName: 'fk_microroute_schedule_microroute',
  })
  microroute!: Relation<Microruta>;

  @ManyToOne(() => Schedule, (schedule) => schedule.microrouteSchedules, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'schedule_id',
    foreignKeyConstraintName: 'fk_microroute_schedule_schedule',
  })
  schedule!: Relation<Schedule>;

  @Column({ name: 'day_of_week', type: 'smallint' })
  dayOfWeek!: number;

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
