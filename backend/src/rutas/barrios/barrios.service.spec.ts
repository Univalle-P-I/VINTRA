import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createApiValidationPipe } from '../../common/pipes/api-validation.pipe';
import { ListNeighborhoodsQueryDto } from './dto/list-neighborhoods-query.dto';
import { toNeighborhoodResponse } from './dto/neighborhood-response.mapper';
import { Barrio } from './entities/barrios.entity';
import { BarriosService } from './barrios.service';

describe('BarriosService', () => {
  const queryBuilder = {
    addSelect: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawAndEntities: jest.fn(),
  };
  const repositorio = {
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  let moduleRef: TestingModule;
  let servicio: BarriosService;
  const geom = {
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

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      providers: [
        BarriosService,
        { provide: getRepositoryToken(Barrio), useValue: repositorio },
      ],
    }).compile();
    servicio = moduleRef.get(BarriosService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lista barrios con geometría, estado y nombres del contrato', async () => {
    const barrio = {
      id: 'barrio-id',
      comuna: null,
      nombre: 'Barrio Demo',
      isActive: true,
    } as Barrio;
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [barrio],
      raw: [{ geom_json: geom }],
    });

    await expect(servicio.listar()).resolves.toEqual([
      {
        id: 'barrio-id',
        commune: null,
        name: 'Barrio Demo',
        geom,
        isActive: true,
      },
    ]);
    expect(repositorio.createQueryBuilder).toHaveBeenCalledWith('barrio');
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'ST_AsGeoJSON(barrio.geom)::json',
      'geom_json',
    );
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('barrio.nombre', 'ASC');
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('barrio.id', 'ASC');
  });

  it.each([true, false])('filtra barrios con isActive=%s', async (isActive) => {
    queryBuilder.getRawAndEntities.mockResolvedValue({
      entities: [],
      raw: [],
    });

    await servicio.listar({ isActive });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'barrio.isActive = :isActive',
      { isActive },
    );
  });

  it('transforma solo true y false como booleanos en el filtro', async () => {
    const pipe = createApiValidationPipe();
    const metadata = {
      type: 'query' as const,
      metatype: ListNeighborhoodsQueryDto,
    };

    await expect(
      pipe.transform({ isActive: 'true' }, metadata),
    ).resolves.toEqual({ isActive: true });
    await expect(
      pipe.transform({ isActive: 'false' }, metadata),
    ).resolves.toEqual({ isActive: false });
    await expect(
      pipe.transform({ isActive: 'perhaps' }, metadata),
    ).rejects.toMatchObject({
      response: {
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'isActive' }),
        ]),
      },
    });
  });

  it('mapea la geometría de la entidad cuando no se pasa una selección raw', () => {
    const barrio = {
      id: 'barrio-id',
      comuna: 'Comuna 1',
      nombre: 'Barrio Demo',
      geom,
      isActive: true,
    } as Barrio;

    expect(toNeighborhoodResponse(barrio)).toEqual({
      id: 'barrio-id',
      commune: 'Comuna 1',
      name: 'Barrio Demo',
      geom,
      isActive: true,
    });
  });

  it('obtiene por id y devuelve 404 cuando no existe', async () => {
    const barrio = {
      id: 'barrio-id',
      comuna: 'Comuna 1',
      nombre: 'Barrio Demo',
      isActive: false,
    } as Barrio;
    queryBuilder.getRawAndEntities
      .mockResolvedValueOnce({
        entities: [barrio],
        raw: [{ geom_json: geom }],
      })
      .mockResolvedValueOnce({ entities: [], raw: [] });

    await expect(servicio.obtener('barrio-id')).resolves.toEqual({
      id: 'barrio-id',
      commune: 'Comuna 1',
      name: 'Barrio Demo',
      geom,
      isActive: false,
    });
    expect(queryBuilder.where).toHaveBeenNthCalledWith(
      1,
      'barrio.id = :id',
      { id: 'barrio-id' },
    );

    await expect(servicio.obtener('desconocido')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(queryBuilder.where).toHaveBeenLastCalledWith(
      'barrio.id = :id',
      { id: 'desconocido' },
    );
  });
});
