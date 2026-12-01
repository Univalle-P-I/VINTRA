import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryDirectory = resolve(backendDirectory, '..');
const databaseName = process.env.POSTGRES_DB;

if (databaseName !== 'vintra_test') {
  throw new Error(
    'E2E database setup is restricted to POSTGRES_DB=vintra_test. Configure .env.e2e from e2e.env.example or set the E2E environment variables.',
  );
}

const client = new Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: databaseName,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});

async function executeSqlDirectory(directory) {
  const sqlDirectory = resolve(repositoryDirectory, 'database', directory);
  const files = (await readdir(sqlDirectory))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = await readFile(resolve(sqlDirectory, file), 'utf8');
    await client.query(sql);
  }
}

await client.connect();
try {
  await executeSqlDirectory('migrations');
  await executeSqlDirectory('seeders');
  await executeSqlDirectory('triggers');
} finally {
  await client.end();
}
