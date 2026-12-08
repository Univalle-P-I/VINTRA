import { DashboardController } from './dashboard.controller';

it('passes the dashboard query to the service', async () => {
  const query = { date: '2026-12-06' } as any;
  const service = { getSummary: jest.fn() };
  await new DashboardController(service as any).getSummary(query);
  expect(service.getSummary).toHaveBeenCalledWith(query);
});
