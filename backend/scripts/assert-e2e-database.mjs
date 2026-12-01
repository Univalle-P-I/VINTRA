if (process.env.POSTGRES_DB !== 'vintra_test') {
  throw new Error(
    'E2E tests require POSTGRES_DB=vintra_test. Configure .env.e2e from e2e.env.example or set the E2E environment variables.',
  );
}
