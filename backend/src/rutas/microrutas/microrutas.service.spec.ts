import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, QueryFailedError } from 'typeorm';
import { createApiValidationPipe } from '../../common/pipes/api-validation.pipe';
import { Barrio } from '../barrios/entities/barrios.entity';
import { Macroruta } from '../macrorutas/entities/macroruta.entity';
import { CreateMicrorouteDto } from './dto/create-microroute.dto';
import { ListMicroroutesQueryDto } from './dto/list-microroutes-query.dto';
import { ReplaceMicrorouteNeighborhoodsDto } from './dto/replace-microroute-neighborhoods.dto';
import { MicrorutaBarrio } from './entities/microruta-barrio.entity';
import { Microruta } from './entities/microruta.entity';
import { MicrorutasService } from './microrutas.service';

describe('MicrorutasService', () => {
  const repositorioMicrorutas = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    find: jest.fn(),
    findOne: jest.fn(),
  };
  const repositorioTransaccionalMicrorutaBarrios = {
    delete: jest.fn(),
    create: jest.fn(
      (datos: Partial<MicrorutaBarrio>) => datos as MicrorutaBarrio,
    ),
    save: jest.fn(),
  };
  const transactionManager = {
    getRepository: jest.fn(() => repositorioTransaccionalMicrorutaBarrios),
  };
  const repositorioMicrorutaBarrios = {
    find: jest.fn(),
    manager: {
      transaction: jest.fn(
        (callback: (manager: typeof transactionManager) => Promise<unknown>) =>
          callback(transactionManager),
      ),
    },
    create: jest.fn(
      (datos: Partial<MicrorutaBarrio>) => datos as MicrorutaBarrio,
    ),
    save: jest.fn(),
  };
  const queryBuilder = {
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    returning: jest.fn().mockReturnThis(),
    execute: jest.fn(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getRawAndEntities: jest.fn(),
  };
  const repositorioMacrorutas = {
    findOne: jest.fn(),
  };
  const repositorioBarrios = {
    createQueryBuilder: jest.fn(() => barrioQueryBuilder),
    find: jest.fn(),
  };
  const barrioQueryBuilder = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawAndEntities: jest.fn(),
  };

  let moduleRef: TestingModule;
  let servicio: MicrorutasService;
  const geom = {
    type: 'MultiLineString',
    coordinates: [
      [
        [-76.53, 3.43],
        [-76.52, 3.44],
      ],
    ],
  };
  const geomBarrio = {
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
  };

  function mockDetalle(microruta: Microruta): void {
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [microruta],
      raw: [{ geom_json: geom }],
    });
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      providers: [
        MicrorutasService,
        {
          provide: getRepositoryToken(Microruta),
          useValue: repositorioMicrorutas,
        },
        {
          provide: getRepositoryToken(MicrorutaBarrio),
          useValue: repositorioMicrorutaBarrios,
        },
        {
          provide: getRepositoryToken(Macroruta),
          useValue: repositorioMacrorutas,
        },
        {
          provide: getRepositoryToken(Barrio),
          useValue: repositorioBarrios,
        },
      ],
    }).compile();
    servicio = moduleRef.get(MicrorutasService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    repositorioMicrorutaBarrios.find.mockResolvedValue([]);
    repositorioTransaccionalMicrorutaBarrios.delete
      .mockReset()
      .mockResolvedValue({});
    repositorioTransaccionalMicrorutaBarrios.create.mockClear();
    repositorioTransaccionalMicrorutaBarrios.save
      .mockReset()
      .mockResolvedValue([]);
    repositorioMicrorutaBarrios.manager.transaction
      .mockReset()
      .mockImplementation(
        (callback: (manager: typeof transactionManager) => Promise<unknown>) =>
          callback(transactionManager),
      );
  });

  it('falla con 404 si la macroruta no existe y no guarda la microruta', async () => {
    repositorioMacrorutas.findOne.mockResolvedValue(null);

    await expect(
      servicio.crear({
        macrorouteId: 'macro-id',
        name: 'Ruta',
        code: 'm-001',
        geom,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(queryBuilder.execute).not.toHaveBeenCalled();
  });

  it('mapea campos y geometría al listar con orden estable', async () => {
    const macroruta = { id: 'macro-id' } as Macroruta;
    const microruta = {
      id: 'micro-id',
      macroruta,
      codigo: 'm-001',
      nombre: 'Ruta',
      activo: true,
      creadoEn: new Date('2026-01-01T00:00:00.000Z'),
    } as Microruta;
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [microruta],
      raw: [{ geom_json: geom }],
    });

    await expect(servicio.listar()).resolves.toEqual([
      {
        id: 'micro-id',
        macrorouteId: 'macro-id',
        code: 'm-001',
        name: 'Ruta',
        geom,
        isActive: true,
      },
    ]);
    expect(repositorioMicrorutas.createQueryBuilder).toHaveBeenCalledWith(
      'microruta',
    );
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
      'microruta.macroruta',
      'macroruta',
    );
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'ST_AsGeoJSON(microruta.geom)::json',
      'geom_json',
    );
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'microruta.creadoEn',
      'ASC',
    );
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
      'microruta.id',
      'ASC',
    );
  });

  it.each([true, false])(
    'filtra microrutas con isActive=%s',
    async (isActive) => {
      queryBuilder.getRawAndEntities.mockResolvedValue({
        entities: [],
        raw: [],
      });

      await servicio.listar({ isActive });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'microruta.activo = :isActive',
        { isActive },
      );
    },
  );

  it('filtra microrutas por macrorouteId', async () => {
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [],
      raw: [],
    });

    await servicio.listar({ macrorouteId: 'macro-id' });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'macroroute.id = :macrorouteId',
      { macrorouteId: 'macro-id' },
    );
  });

  it('crea una microruta con macroruta válida y asigna sus campos iniciales', async () => {
    const macroruta = { id: 'macro-id' } as Macroruta;
    repositorioMacrorutas.findOne.mockResolvedValue(macroruta);
    queryBuilder.execute.mockResolvedValue({ raw: [{ id: 'micro-id' }] });
    const entidad = {
      id: 'micro-id',
      nombre: 'Ruta',
      codigo: 'm-001',
      macroruta,
      activo: true,
    } as Microruta;
    mockDetalle(entidad);

    const creada = await servicio.crear({
      macrorouteId: macroruta.id,
      name: 'Ruta',
      code: 'm-001',
      geom,
    });

    expect(queryBuilder.values).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: 'Ruta',
        codigo: 'm-001',
        macroruta: { id: macroruta.id },
        activo: true,
        geom: expect.any(Function),
      }),
    );
    expect(queryBuilder.setParameter).toHaveBeenCalledWith(
      'geom',
      JSON.stringify(geom),
    );
    expect(creada).toEqual({
      id: 'micro-id',
      macrorouteId: macroruta.id,
      code: 'm-001',
      name: 'Ruta',
      geom,
      isActive: true,
    });
  });

  it('responde 409 cuando el código de microruta ya existe', async () => {
    const macroruta = { id: 'macro-id' } as Macroruta;
    repositorioMacrorutas.findOne.mockResolvedValue(macroruta);
    queryBuilder.execute.mockRejectedValue(
      new QueryFailedError('INSERT', [], { code: '23505' }),
    );

    await expect(
      servicio.crear({
        macrorouteId: macroruta.id,
        name: 'Ruta',
        code: 'm-001',
        geom,
      }),
    ).rejects.toMatchObject({
      response: {
        message: 'El código de la microruta ya existe.',
        details: [
          {
            field: 'code',
            reason: 'El código de la microruta ya existe.',
          },
        ],
      },
    });
  });

  it('responde 400 cuando PostGIS rechaza la geometría de microruta', async () => {
    const macroruta = { id: 'macro-id' } as Macroruta;
    repositorioMacrorutas.findOne.mockResolvedValue(macroruta);
    queryBuilder.execute.mockRejectedValue(
      new QueryFailedError('INSERT', [], { code: '22P02' }),
    );

    await expect(
      servicio.crear({
        macrorouteId: macroruta.id,
        name: 'Ruta',
        code: 'm-001',
        geom,
      }),
    ).rejects.toMatchObject({
      response: {
        message: 'geom no es un GeoJSON válido.',
        details: [
          { field: 'geom', reason: 'geom no es un GeoJSON válido.' },
        ],
      },
    });
  });

  it('devuelve asociaciones con los campos y geometrías del contrato', async () => {
    const microruta = {
      id: 'micro-id',
      macroruta: { id: 'macro-id' },
    } as Microruta;
    const barrio = {
      id: 'barrio-id',
      comuna: 'Comuna 1',
      nombre: 'Barrio Demo',
      isActive: true,
    } as Barrio;
    const asociacion = {
      id: 'asociacion-id',
      barrio,
      ordenVisita: 1,
    } as MicrorutaBarrio;
    mockDetalle(microruta);
    repositorioMicrorutaBarrios.find.mockResolvedValue([asociacion]);
    barrioQueryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [barrio],
      raw: [{ geom_json: geomBarrio }],
    });

    const detalle = await servicio.obtener(microruta.id);

    expect(detalle.barrios).toEqual([
      {
        id: 'asociacion-id',
        microrouteId: 'micro-id',
        neighborhoodId: 'barrio-id',
        orderVisit: 1,
        neighborhood: {
          id: 'barrio-id',
          commune: 'Comuna 1',
          name: 'Barrio Demo',
          geom: geomBarrio,
          isActive: true,
        },
      },
    ]);
    expect(repositorioMicrorutaBarrios.find).toHaveBeenCalledWith({
      where: { microruta: { id: 'micro-id' } },
      relations: { barrio: true },
      order: { ordenVisita: 'ASC' },
    });
    expect(barrioQueryBuilder.addSelect).toHaveBeenCalledWith(
      'ST_AsGeoJSON(barrio.geom)::json',
      'geom_json',
    );
  });

  it('falla con 404 al pedir el detalle de una microruta inexistente', async () => {
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [],
      raw: [],
    });

    await expect(servicio.obtener('desconocida')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repositorioMicrorutaBarrios.find).not.toHaveBeenCalled();
  });

  it('lista asociaciones y devuelve 404 si la microruta no existe', async () => {
    repositorioMicrorutas.findOne.mockResolvedValue(null);

    await expect(
      servicio.listarBarriosAsociados('desconocida'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorioMicrorutaBarrios.find).not.toHaveBeenCalled();
  });

  it('reemplaza las asociaciones y responde con el arreglo contractual', async () => {
    const microruta = { id: 'micro-id' } as Microruta;
    const barrio = {
      id: '09b2c3dc-0035-4e29-aa18-d9a4e803191d',
      comuna: 'Comuna 1',
      nombre: 'Barrio Demo',
      isActive: true,
    } as Barrio;
    const association = {
      id: 'asociacion-id',
      barrio,
      ordenVisita: 1,
    } as MicrorutaBarrio;
    repositorioMicrorutas.findOne.mockResolvedValue(microruta);
    repositorioBarrios.find.mockResolvedValue([barrio]);
    repositorioMicrorutaBarrios.find.mockResolvedValue([association]);
    barrioQueryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [barrio],
      raw: [{ geom_json: geomBarrio }],
    });

    const result = await servicio.reemplazarBarrios('micro-id', {
      items: [
        {
          neighborhoodId: barrio.id.toUpperCase(),
          orderVisit: 1,
        },
      ],
    });

    expect(repositorioBarrios.find).toHaveBeenCalledWith({
      where: { id: In([barrio.id]) },
    });
    expect(repositorioMicrorutaBarrios.manager.transaction).toHaveBeenCalled();
    expect(repositorioTransaccionalMicrorutaBarrios.delete).toHaveBeenCalledWith(
      { microruta: { id: 'micro-id' } },
    );
    expect(repositorioTransaccionalMicrorutaBarrios.create).toHaveBeenCalledWith(
      {
        microruta,
        barrio,
        ordenVisita: 1,
      },
    );
    expect(repositorioTransaccionalMicrorutaBarrios.save).toHaveBeenCalled();
    expect(result).toEqual([
      {
        id: 'asociacion-id',
        microrouteId: 'micro-id',
        neighborhoodId: barrio.id,
        orderVisit: 1,
        neighborhood: {
          id: barrio.id,
          commune: 'Comuna 1',
          name: 'Barrio Demo',
          geom: geomBarrio,
          isActive: true,
        },
      },
    ]);
  });

  it('permite reemplazar las asociaciones por una lista vacía', async () => {
    repositorioMicrorutas.findOne.mockResolvedValue({ id: 'micro-id' });
    repositorioMicrorutaBarrios.find.mockResolvedValue([]);

    await expect(
      servicio.reemplazarBarrios('micro-id', { items: [] }),
    ).resolves.toEqual([]);

    expect(repositorioBarrios.find).not.toHaveBeenCalled();
    expect(repositorioTransaccionalMicrorutaBarrios.delete).toHaveBeenCalledWith(
      { microruta: { id: 'micro-id' } },
    );
    expect(repositorioTransaccionalMicrorutaBarrios.save).toHaveBeenCalledWith(
      [],
    );
  });

  it('falla con 404 al reemplazar barrios de una microruta inexistente', async () => {
    repositorioMicrorutas.findOne.mockResolvedValue(null);

    await expect(
      servicio.reemplazarBarrios('desconocida', {
        items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorioBarrios.find).not.toHaveBeenCalled();
    expect(repositorioMicrorutaBarrios.manager.transaction).not.toHaveBeenCalled();
  });

  it('falla con 404 sin cambiar asociaciones si falta un barrio', async () => {
    repositorioMicrorutas.findOne.mockResolvedValue({ id: 'micro-id' });
    repositorioBarrios.find.mockResolvedValue([]);

    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorioMicrorutaBarrios.manager.transaction).not.toHaveBeenCalled();
  });

  it('rechaza IDs de barrio repetidos sin cambiar asociaciones', async () => {
    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [
          { neighborhoodId: 'barrio-id', orderVisit: 1 },
          { neighborhoodId: 'barrio-id', orderVisit: 2 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repositorioMicrorutas.findOne).not.toHaveBeenCalled();
    expect(repositorioBarrios.find).not.toHaveBeenCalled();
    expect(repositorioMicrorutaBarrios.manager.transaction).not.toHaveBeenCalled();
  });

  it('rechaza IDs repetidos aunque difieran en mayúsculas', async () => {
    const neighborhoodId = '09b2c3dc-0035-4e29-aa18-d9a4e803191d';

    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [
          { neighborhoodId, orderVisit: 1 },
          { neighborhoodId: neighborhoodId.toUpperCase(), orderVisit: 2 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositorioMicrorutaBarrios.manager.transaction).not.toHaveBeenCalled();
  });

  it('rechaza órdenes de visita repetidas sin cambiar asociaciones', async () => {
    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [
          { neighborhoodId: 'barrio-1', orderVisit: 1 },
          { neighborhoodId: 'barrio-2', orderVisit: 1 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repositorioMicrorutas.findOne).not.toHaveBeenCalled();
    expect(repositorioBarrios.find).not.toHaveBeenCalled();
    expect(repositorioMicrorutaBarrios.manager.transaction).not.toHaveBeenCalled();
  });

  it.each([
    [
      'uq_microroute_neighborhood',
      'Uno o más barrios ya están asociados a la microruta.',
    ],
    [
      'uq_microroute_neighborhood_order',
      'Uno o más órdenes de visita ya están en uso en la microruta.',
    ],
  ])('devuelve 409 para la restricción %s', async (constraint, message) => {
    repositorioMicrorutas.findOne.mockResolvedValue({ id: 'micro-id' });
    repositorioBarrios.find.mockResolvedValue([{ id: 'barrio-id' }]);
    repositorioTransaccionalMicrorutaBarrios.save.mockRejectedValue(
      new QueryFailedError('INSERT', [], {
        code: '23505',
        constraint,
      }),
    );

    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
      }),
    ).rejects.toMatchObject({
      response: {
        message,
        details: [{ field: 'items', reason: message }],
      },
    });
  });

  it('relanza errores únicos de restricciones ajenas a las asociaciones', async () => {
    const error = new QueryFailedError('INSERT', [], {
      code: '23505',
      constraint: 'some_other_constraint',
    });
    repositorioMicrorutas.findOne.mockResolvedValue({ id: 'micro-id' });
    repositorioBarrios.find.mockResolvedValue([{ id: 'barrio-id' }]);
    repositorioTransaccionalMicrorutaBarrios.save.mockRejectedValue(error);

    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
      }),
    ).rejects.toBe(error);
  });

  it('relanza errores no relacionados con restricciones únicas', async () => {
    const error = new Error('Error al guardar.');
    repositorioMicrorutas.findOne.mockResolvedValue({ id: 'micro-id' });
    repositorioBarrios.find.mockResolvedValue([{ id: 'barrio-id' }]);
    repositorioTransaccionalMicrorutaBarrios.save.mockRejectedValue(error);

    await expect(
      servicio.reemplazarBarrios('micro-id', {
        items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
      }),
    ).rejects.toBe(error);
  });

  it('rechaza entradas inválidas con el ValidationPipe global', async () => {
    const validationPipe = createApiValidationPipe();
    const opciones = {
      type: 'body' as const,
      metatype: CreateMicrorouteDto,
    };

    await expect(
      validationPipe.transform(
        {
          macrorouteId: 'no-es-uuid',
          code: 'm-001',
          name: 'Ruta',
          geom,
        },
        opciones,
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        message: 'La solicitud contiene campos no válidos.',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'macrorouteId' }),
        ]),
      },
    });
  });

  it.each([
    ['code', { code: 'x'.repeat(31), name: 'Ruta' }],
    ['name', { code: 'm-001', name: 'x'.repeat(121) }],
    ['code', { code: '', name: 'Ruta' }],
    ['name', { code: 'm-001', name: '' }],
  ])('rechaza %s vacío o fuera de su longitud máxima', async (field, values) => {
    const validationPipe = createApiValidationPipe();
    const validParentId = '09b2c3dc-0035-4e29-aa18-d9a4e803191d';

    await expect(
      validationPipe.transform(
        {
          macrorouteId: validParentId,
          ...values,
          geom,
        },
        { type: 'body', metatype: CreateMicrorouteDto },
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field }),
        ]),
      },
    });
  });

  it('rechaza codigo adicional y geometría inválida', async () => {
    const validationPipe = createApiValidationPipe();
    const validParentId = '09b2c3dc-0035-4e29-aa18-d9a4e803191d';

    await expect(
      validationPipe.transform(
        {
          macrorouteId: validParentId,
          code: 'm-001',
          name: 'Ruta',
          geom,
          codigo: 'legacy',
        },
        { type: 'body', metatype: CreateMicrorouteDto },
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'codigo' }),
        ]),
      },
    });

    await expect(
      validationPipe.transform(
        {
          macrorouteId: validParentId,
          code: 'm-001',
          name: 'Ruta',
          geom: { type: 'LineString', coordinates: [] },
        },
        { type: 'body', metatype: CreateMicrorouteDto },
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'geom' }),
        ]),
      },
    });
  });

  it('acepta el DTO contractual de microruta', async () => {
    const validationPipe = createApiValidationPipe();
    const payload = {
      macrorouteId: '09b2c3dc-0035-4e29-aa18-d9a4e803191d',
      code: 'm-001',
      name: 'Ruta',
      geom,
    };

    await expect(
      validationPipe.transform(payload, {
        type: 'body',
        metatype: CreateMicrorouteDto,
      }),
    ).resolves.toEqual(payload);
  });

  it('valida el cuerpo canónico de reemplazo de barrios', async () => {
    const validationPipe = createApiValidationPipe();
    const payload = {
      items: [
        {
          neighborhoodId: '09b2c3dc-0035-4e29-aa18-d9a4e803191d',
          orderVisit: 1,
        },
      ],
    };

    await expect(
      validationPipe.transform(payload, {
        type: 'body',
        metatype: ReplaceMicrorouteNeighborhoodsDto,
      }),
    ).resolves.toEqual(payload);
    await expect(
      validationPipe.transform(
        { barrios: [{ barrioId: 'old-field', ordenVisita: 1 }] },
        {
          type: 'body',
          metatype: ReplaceMicrorouteNeighborhoodsDto,
        },
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'barrios' }),
        ]),
      },
    });
  });

  it('valida macrorouteId e isActive en los filtros', async () => {
    const validationPipe = createApiValidationPipe();
    const metadata = {
      type: 'query' as const,
      metatype: ListMicroroutesQueryDto,
    };

    await expect(
      validationPipe.transform({ macrorouteId: 'not-a-uuid' }, metadata),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'macrorouteId' }),
        ]),
      },
    });
    await expect(
      validationPipe.transform({ isActive: 'true' }, metadata),
    ).resolves.toMatchObject({ isActive: true });
    await expect(
      validationPipe.transform({ isActive: 'false' }, metadata),
    ).resolves.toMatchObject({ isActive: false });
    await expect(
      validationPipe.transform({ isActive: 'no' }, metadata),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'isActive' }),
        ]),
      },
    });
  });
});
