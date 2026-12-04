import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum AssignmentLogAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  SOFT_DELETE = 'SOFT_DELETE',
  RESTORE = 'RESTORE',
}

@Entity({ name: 'assignment_log' })
export class AssignmentLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entityId!: string | null;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;

  @Column({
    type: 'enum',
    enum: AssignmentLogAction,
    enumName: 'audit_action',
  })
  action!: AssignmentLogAction;

  @Column({ type: 'jsonb', nullable: true })
  old!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  new!: Record<string, unknown> | null;

  @Column({ name: 'request_ip', type: 'inet', nullable: true })
  requestIp!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    insert: false,
    update: false,
  })
  createdAt!: Date;
}
