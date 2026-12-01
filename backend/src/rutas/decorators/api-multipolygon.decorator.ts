import { ApiProperty } from '@nestjs/swagger';

export function ApiMultiPolygon(): PropertyDecorator {
  return ApiProperty({
    description: 'GeoJSON MultiPolygon en SRID 4326.',
    example: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-76.53, 3.43],
            [-76.52, 3.43],
            [-76.52, 3.44],
            [-76.53, 3.44],
            [-76.53, 3.43],
          ],
        ],
      ],
    },
  });
}
