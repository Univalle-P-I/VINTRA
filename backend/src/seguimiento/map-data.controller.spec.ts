import { MapDataController } from './map-data.controller';

it('passes validated map filters to the service', async () => {
  const query = { limit: 25, assignmentId: 'a1' } as any;
  const service = { getMapData: jest.fn() };
  await new MapDataController(service as any).getMapData(query);
  expect(service.getMapData).toHaveBeenCalledWith(query);
});
