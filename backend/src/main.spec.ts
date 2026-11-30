import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { bootstrap } from './main';

jest.mock('@nestjs/core', () => ({
  NestFactory: {
    create: jest.fn(),
  },
}));

describe('inicio de la aplicación', () => {
  const mockApp = {
    enableCors: jest.fn(),
    setGlobalPrefix: jest.fn(),
    listen: jest.fn().mockResolvedValue(undefined),
    useGlobalPipes: jest.fn(),
    useGlobalFilters: jest.fn(),
  };
  let swaggerSetup: jest.SpyInstance;
  let originalCorsOrigin: string | undefined;
  let originalPort: string | undefined;

  beforeEach(() => {
    originalCorsOrigin = process.env.CORS_ORIGIN;
    originalPort = process.env.PORT;
    jest.clearAllMocks();
    (NestFactory.create as jest.Mock).mockResolvedValue(mockApp);
    jest
      .spyOn(SwaggerModule, 'createDocument')
      .mockReturnValue({
        openapi: '3.0.0',
        info: { title: 'API VINTRA', version: '0.0.1' },
        paths: {},
      });
    swaggerSetup = jest
      .spyOn(SwaggerModule, 'setup')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }

    if (originalPort === undefined) {
      delete process.env.PORT;
    } else {
      process.env.PORT = originalPort;
    }
  });

  it('configura CORS y usa el puerto 3002 de forma predeterminada', async () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    delete process.env.PORT;

    await bootstrap();

    expect(NestFactory.create.mock.calls).toHaveLength(1);
    expect(mockApp.setGlobalPrefix).toHaveBeenCalledWith('api/v1', {
      exclude: [
        { path: 'health', method: expect.any(Number) },
        { path: 'health/db', method: expect.any(Number) },
        { path: '/', method: expect.any(Number) },
      ],
    });
    expect(mockApp.enableCors).toHaveBeenCalledWith({
      origin: 'http://localhost:5173',
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
    });
    expect(mockApp.useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(mockApp.useGlobalFilters).toHaveBeenCalledTimes(1);
    expect(swaggerSetup).toHaveBeenCalledWith(
      'api/docs',
      mockApp,
      expect.any(Object),
    );
    expect(mockApp.listen.mock.calls).toEqual([[3002]]);
  });

  it('usa la variable de entorno PORT cuando está definida', async () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.PORT = '4000';

    await bootstrap();

    expect(mockApp.listen.mock.calls).toEqual([[4000]]);
  });

  it('rechaza un puerto no válido antes de empezar a escuchar', async () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.PORT = 'not-a-port';

    await expect(bootstrap()).rejects.toThrow(
      'PORT debe ser un número entero entre 1 y 65535',
    );

    expect(mockApp.listen.mock.calls).toHaveLength(0);
  });
});
