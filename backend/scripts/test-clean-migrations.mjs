import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryDirectory = resolve(backendDirectory, '..');

if (process.env.POSTGRES_DB !== 'vintra_test') {
  throw new Error(
    'Clean migration tests are restricted to POSTGRES_DB=vintra_test. Configure .env.e2e from e2e.env.example.',
  );
}

const client = new Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.POSTGRES_DB,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});
const schema = `vintra_migration_test_${randomUUID().replaceAll('-', '')}`;
let schemaCreated = false;
let connected = false;

try {
  await client.connect();
  connected = true;
  await client.query('SET search_path TO public');
  await client.query('CREATE EXTENSION IF NOT EXISTS postgis');
  await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await client.query(`CREATE SCHEMA "${schema}"`);
  schemaCreated = true;
  await client.query(`SET search_path TO "${schema}", public`);

  const migrationDirectory = resolve(
    repositoryDirectory,
    'database',
    'migrations',
  );
  const migrations = (await readdir(migrationDirectory))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const migration of migrations) {
    const sql = await readFile(resolve(migrationDirectory, migration), 'utf8');
    await client.query(sql);
  }

  const { rows: vehicleColumns } = await client.query(
    `SELECT column_name, is_nullable
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = 'vehicle'`,
    [schema],
  );
  const columns = new Map(
    vehicleColumns.map(({ column_name, is_nullable }) => [
      column_name,
      is_nullable,
    ]),
  );
  for (const [column, nullable] of [
    ['id', 'NO'],
    ['vehicle_type_id', 'NO'],
    ['vehicle_status', 'NO'],
    ['out_of_service_reason', 'YES'],
    ['plate', 'NO'],
    ['capacity_kg', 'NO'],
    ['capacity_yd3', 'NO'],
    ['is_active', 'NO'],
    ['created_at', 'NO'],
    ['updated_at', 'NO'],
  ]) {
    assert.equal(
      columns.get(column),
      nullable,
      `vehicle column ${column} nullability`,
    );
  }

  const { rows: vehicleConstraints } = await client.query(
    `SELECT constraint_row.conname, constraint_row.contype
     FROM pg_constraint AS constraint_row
     JOIN pg_class AS relation ON relation.oid = constraint_row.conrelid
     JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
     WHERE namespace.nspname = $1
       AND relation.relname IN ('vehicle', 'vehicle_type')`,
    [schema],
  );
  const constraints = new Map(
    vehicleConstraints.map(({ conname, contype }) => [conname, contype]),
  );
  for (const [name, type] of [
    ['vehicle_pkey', 'p'],
    ['fk_vehicle_vehicle_type', 'f'],
    ['uq_vehicle_plate', 'u'],
    ['ck_vehicle_capacity_kg', 'c'],
    ['ck_vehicle_capacity_yd3', 'c'],
    ['vehicle_type_pkey', 'p'],
    ['uq_vehicle_type_code', 'u'],
  ]) {
    assert.equal(constraints.get(name), type, `vehicle constraint ${name}`);
  }

  const { rows: vehicleStatuses } = await client.query(
    `SELECT enum.enumlabel
     FROM pg_type AS type
     JOIN pg_namespace AS namespace ON namespace.oid = type.typnamespace
     JOIN pg_enum AS enum ON enum.enumtypid = type.oid
     WHERE namespace.nspname = $1 AND type.typname = 'vehicle_status'
     ORDER BY enum.enumsortorder`,
    [schema],
  );
  assert.deepEqual(
    vehicleStatuses.map(({ enumlabel }) => enumlabel),
    ['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'OUT_OF_SERVICE'],
  );

  console.log(
    `PASS: applied ${migrations.length} migrations to an empty schema and verified vehicle columns and constraints.`,
  );
} finally {
  if (connected && schemaCreated) {
    await client.query('SET search_path TO public');
    await client.query(`DROP SCHEMA "${schema}" CASCADE`);
  }
  if (connected) {
    await client.end();
  }
}
