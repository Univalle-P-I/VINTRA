import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { createApiValidationPipe } from '../../common/pipes/api-validation.pipe';
import { CreateMacrorouteDto } from './dto/create-macroroute.dto';
import { UpdateMacrorouteGeometryDto } from './dto/update-macroroute-geometry.dto';
import { ListMacroroutesQueryDto } from './dto/list-macroroutes-query.dto';
import { Macroruta } from './entities/macroruta.entity';
import { MacrorutasService } from './macrorutas.service';

describe('MacrorutasService', () => {
  const queryBuilder = {
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    returning: jest.fn().mockReturnThis(),
    execute: jest.fn(),
    set: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getRawAndEntities: jest.fn(),
  };
  const repositorio = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    find: jest.fn(),
  };
  let moduleRef: TestingModule;
  let servicio: MacrorutasService;

  const dto: CreateMacrorouteDto = {
    name: 'Centro',
    code: 'M-001',
    geom: {
      type: 'MultiLineString',
      coordinates: [
        [
          [-76.53, 3.43],
          [-76.52, 3.44],
        ],
      ],
    },
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      providers: [
        MacrorutasService,
        { provide: getRepositoryToken(Macroruta), useValue: repositorio },
      ],
    }).compile();
    servicio = moduleRef.get(MacrorutasService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('inserta code y geom y devuelve la macroruta creada', async () => {
    const geom = dto.geom;
    const macroruta = {
      id: 'macro-id',
      nombre: dto.name,
      codigo: dto.code,
      activo: true,
    } as Macroruta;
    queryBuilder.execute.mockResolvedValue({ raw: [{ id: 'macro-id' }] });
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [macroruta],
      raw: [{ geom_json: geom }],
    });

    await expect(servicio.crear(dto)).resolves.toEqual({
      id: 'macro-id',
      code: dto.code,
      name: dto.name,
      geom,
      isActive: true,
    });

    expect(queryBuilder.values).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: dto.name,
        codigo: dto.code,
        activo: true,
        geom: expect.any(Function),
      }),
    );
    expect(queryBuilder.setParameter).toHaveBeenCalledWith(
      'geom',
      JSON.stringify(dto.geom),
    );
    expect(queryBuilder.returning).toHaveBeenCalledWith('id');
    expect(macroruta.geom).toBe(geom);
  });

  it('actualiza solo la geometría y devuelve la macroruta con sus atributos', async () => {
    const geom = {
      type: 'MultiLineString',
      coordinates: [[[-76.54, 3.42], [-76.51, 3.45]]],
    };
    const macroruta = {
      id: 'macro-id',
      nombre: 'Centro',
      codigo: 'M-001',
      activo: true,
    } as Macroruta;
    queryBuilder.execute.mockResolvedValue({ affected: 1 });
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [macroruta],
      raw: [{ geom_json: geom }],
    });

    await expect(
      servicio.actualizarGeometria('macro-id', { geom } as UpdateMacrorouteGeometryDto),
    ).resolves.toEqual({
      id: 'macro-id',
      code: 'M-001',
      name: 'Centro',
      geom,
      isActive: true,
    });

    expect(queryBuilder.update).toHaveBeenCalledWith(Macroruta);
    expect(queryBuilder.set).toHaveBeenCalledWith({
      geom: expect.any(Function),
    });
    expect(queryBuilder.where).toHaveBeenCalledWith('id = :id', {
      id: 'macro-id',
    });
    expect(queryBuilder.setParameter).toHaveBeenCalledWith(
      'geom',
      JSON.stringify(geom),
    );
  });

  it('responde 404 al actualizar una macroruta inexistente', async () => {
    queryBuilder.execute.mockResolvedValue({ affected: 0 });

    await expect(
      servicio.actualizarGeometria('missing-id', {
        geom: dto.geom,
      } as UpdateMacrorouteGeometryDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('responde 409 cuando el código ya existe', async () => {
    queryBuilder.execute.mockRejectedValue(
      new QueryFailedError('INSERT', [], { code: '23505' }),
    );

    await expect(servicio.crear(dto)).rejects.toMatchObject({
      response: {
        message: 'El código de la macroruta ya existe.',
        details: [
          {
            field: 'code',
            reason: 'El código de la macroruta ya existe.',
          },
        ],
      },
    });
  });

  it('responde 400 cuando PostGIS rechaza la geometría', async () => {
    queryBuilder.execute.mockRejectedValue(
      new QueryFailedError('INSERT', [], { code: 'XX000' }),
    );

    await expect(servicio.crear(dto)).rejects.toMatchObject({
      response: {
        message: 'geom no es un GeoJSON válido.',
        details: [
          { field: 'geom', reason: 'geom no es un GeoJSON válido.' },
        ],
      },
    });
  });

  it('relanza errores que no son de PostgreSQL', async () => {
    const error = new Error('Error al crear la macroruta.');
    queryBuilder.execute.mockRejectedValue(error);

    await expect(servicio.crear(dto)).rejects.toBe(error);
  });

  it('mapea campos y geometría al listar con orden estable', async () => {
    const geom = { type: 'MultiLineString', coordinates: [] };
    const macroruta = {
      id: 'macro-id',
      codigo: 'M-001',
      nombre: 'Centro',
      activo: true,
      creadoEn: new Date('2026-01-01T00:00:00.000Z'),
    } as Macroruta;
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [macroruta],
      raw: [{ geom_json: geom }],
    });

    await expect(servicio.listar()).resolves.toEqual([
      {
        id: 'macro-id',
        code: 'M-001',
        name: 'Centro',
        geom,
        isActive: true,
      },
    ]);
    expect(repositorio.createQueryBuilder).toHaveBeenCalledWith('macroruta');
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'ST_AsGeoJSON(macroruta.geom)::json',
      'geom_json',
    );
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'macroruta.creadoEn',
      'ASC',
    );
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
      'macroruta.id',
      'ASC',
    );
  });

  it.each([true, false])('filtra macrorutas con isActive=%s', async (isActive) => {
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [],
      raw: [],
    });

    await servicio.listar({ isActive });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'macroruta.activo = :isActive',
      { isActive },
    );
  });

  it.each([
    ['code', { code: 'x'.repeat(31), name: 'Centro', geom: dto.geom }],
    ['name', { code: 'M-001', name: 'x'.repeat(121), geom: dto.geom }],
    ['code', { code: '', name: 'Centro', geom: dto.geom }],
    ['name', { code: 'M-001', name: '', geom: dto.geom }],
  ])('rechaza %s vacío o fuera de su longitud máxima', async (field, payload) => {
    const pipe = createApiValidationPipe();

    await expect(
      pipe.transform(payload, {
        type: 'body',
        metatype: CreateMacrorouteDto,
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field }),
        ]),
      },
    });
  });

  it('rechaza campos antiguos y geometría inválida en el DTO de creación', async () => {
    const pipe = createApiValidationPipe();
    const metadata = { type: 'body' as const, metatype: CreateMacrorouteDto };

    await expect(
      pipe.transform(
        { code: 'M-001', name: 'Centro', geom: dto.geom, codigo: 'legacy' },
        metadata,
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
      pipe.transform(
        {
          code: 'M-001',
          name: 'Centro',
          geom: { type: 'LineString', coordinates: [] },
        },
        metadata,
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

  it('transforma isActive solo para las cadenas true y false', async () => {
    const pipe = createApiValidationPipe();
    const metadata = {
      type: 'query' as const,
      metatype: ListMacroroutesQueryDto,
    };

    await expect(
      pipe.transform({ isActive: 'true' }, metadata),
    ).resolves.toMatchObject({ isActive: true });
    await expect(
      pipe.transform({ isActive: 'false' }, metadata),
    ).resolves.toMatchObject({ isActive: false });
    await expect(
      pipe.transform({ isActive: 'invalid' }, metadata),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'isActive' }),
        ]),
      },
    });
  });

  it('obtiene por id y falla con 404 cuando no existe', async () => {
    const macroruta = { id: 'macro-id' } as Macroruta;
    queryBuilder.getRawAndEntities
      .mockResolvedValueOnce({
        entities: [macroruta],
        raw: [{ geom_json: { type: 'MultiLineString' } }],
      })
      .mockResolvedValueOnce({ entities: [], raw: [] });

    await expect(servicio.obtener('macro-id')).resolves.toBe(macroruta);
    expect(queryBuilder.where).toHaveBeenNthCalledWith(
      1,
      'macroruta.id = :id',
      { id: 'macro-id' },
    );
    await expect(servicio.obtener('desconocida')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
