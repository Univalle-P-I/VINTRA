import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'staff_availability' })
export class StaffAvailability {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId!: string | null;

  @Column({ name: 'crew_member_id', type: 'uuid', nullable: true })
  crewMemberId!: string | null;

  @Column({ name: 'start_at', type: 'timestamptz' })
  startAt!: Date;

  @Column({ name: 'end_at', type: 'timestamptz' })
  endAt!: Date;

  @Column({ name: 'is_available', type: 'boolean' })
  isAvailable!: boolean;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  createdAt!: Date;

  @Column({
    name: 'updated_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  updatedAt!: Date;
}
