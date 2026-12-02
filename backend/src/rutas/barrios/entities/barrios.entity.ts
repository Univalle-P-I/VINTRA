import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'btura_neighborhood' })
export class Barrio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'commune', type: 'varchar', length: 80, nullable: true })
  comuna: string | null;

  @Column({ name: 'name', type: 'varchar', length: 120 })
  nombre: string;

  @Column({
    name: 'geom',
    type: 'geometry',
    spatialFeatureType: 'MultiPolygon',
    srid: 4326,
    select: false,
  })
  geom?: unknown;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;

  @Column({ name: 'created_at', type: 'timestamptz' })
  creadoEn: Date;
}
