import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { CrewMember } from './crew-member.entity';

/** Disponibilidad laboral individual de un integrante de cuadrilla. */
@Entity({ name: 'crew_member_availability' })
export class CrewMemberAvailability {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'crew_member_id', type: 'uuid' })
  crewMemberId!: string;

  @ManyToOne(() => CrewMember, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'crew_member_id' })
  crewMember?: Relation<CrewMember>;

  @Column({ name: 'start_at', type: 'timestamptz' })
  startAt!: Date;

  @Column({ name: 'end_at', type: 'timestamptz' })
  endAt!: Date;

  @Column({ name: 'is_available', type: 'boolean' })
  isAvailable!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
