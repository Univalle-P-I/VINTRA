import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, FindOperator, Repository } from 'typeorm';
import { Crew } from '../cuadrillas/entities/crew.entity';
import { roles } from '../common/enums/roles.enum';
import { Driver } from '../personal/entities/driver.entity';
import { DriverAvailability } from '../personal/entities/driver-availability.entity';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { EstadoVehiculo } from '../vehiculos/entidades/vehiculo.entity';
import { EstadoAsignacion } from './asignaciones.constants';
import { AsignacionesService } from './asignaciones.service';
import { CrearAsignacionDto } from './dto/crear-asignacion.dto';
import { Asignacion } from './entities/asignacion.entity';
import { Horario } from './entities/horario.entity';
import { ProgramacionMicroruta } from './entities/programacion-microruta.entity';
import { Vehiculo } from '../vehiculos/entidades/vehiculo.entity';

// 2026-12-15 es martes (día ISO 2). La franja es 06:00-10:00 en Buenaventura.
const dto = {
  driverId: 'drv-1',
  microrouteScheduleId: 'prog-1',
  vehicleId: 'veh-1',
  scheduledStartAt: '2026-12-15T06:00:00-05:00',
  scheduledEndAt: '2026-12-15T10:00:00-05:00',
} satisfies CrearAsignacionDto;

type Fila = Record<string, unknown>;

interface Datos {
  programacion: Fila | null;
  microruta: Fila | null;
  horario: Fila | null;
  conductor: Fila | null;
  disponibilidad: Fila | null;
  cuadrilla: Fila | null;
  integrantes: Fila[];
  ventanasIntegrantesDisponibles: Fila[];
  vehiculo: Fila | null;
  guardadas: Fila[];
}

function datosValidos(): Datos {
  return {
    programacion: {
      id: 'prog-1',
      microrutaId: 'micro-1',
      horarioId: 'hor-1',
      diaSemana: 2,
      activo: true,
    },
    microruta: { id: 'micro-1', nombre: 'Micro 1', activo: true },
    horario: {
      id: 'hor-1',
      horaInicio: '06:00:00',
      horaFin: '10:00:00',
      activo: true,
    },
    conductor: {
      id: 'drv-1',
      userAccountId: 'user-1',
      crewId: 'crew-1',
      isActive: true,
      endedAt: null,
    },
    disponibilidad: {
      id: 'availability-1',
      driverId: 'drv-1',
      startAt: new Date('2026-12-15T11:00:00.000Z'),
      endAt: new Date('2026-12-15T15:00:00.000Z'),
      isAvailable: true,
    },
    cuadrilla: { id: 'crew-1', name: 'Crew 1', isActive: true },
    integrantes: [],
    ventanasIntegrantesDisponibles: [],
    vehiculo: {
      id: 'veh-1',
      placa: 'ABC123',
      activo: true,
      estado: EstadoVehiculo.DISPONIBLE,
    },
    guardadas: [],
  };
}

/** Manager en memoria: registra el orden de bloqueos y simula las consultas. */
function crearManager(datos: Datos) {
  const bloqueos: string[] = [];
  const manager = {
    query: jest.fn((sql: string) => {
      if (sql.includes('FROM crew_member cm')) {
        return Promise.resolve(datos.integrantes);
      }
      if (sql.includes('FROM crew_member_availability')) {
        return Promise.resolve(datos.ventanasIntegrantesDisponibles);
      }
      return Promise.resolve([]);
    }),
    findOne: jest.fn(
      (
        entidad: unknown,
        opciones: { lock?: { mode: string }; where?: Fila },
      ) => {
        if (opciones.lock) {
          bloqueos.push(
            `${(entidad as { name: string }).name}:${opciones.lock.mode}`,
          );
        }
        const mapa = new Map<unknown, unknown>([
          [ProgramacionMicroruta, datos.programacion],
          [Microruta, datos.microruta],
          [Horario, datos.horario],
          [Driver, datos.conductor],
          [DriverAvailability, datos.disponibilidad],
          [Crew, datos.cuadrilla],
          [Vehiculo, datos.vehiculo],
        ]);
        const fila = mapa.get(entidad) ?? null;
        if (entidad === DriverAvailability && fila) {
          const ventana = fila as Fila;
          const where = opciones.where ?? {};
          const inicioSolicitado = (where.startAt as FindOperator<Date>)
            .value as Date;
          const finSolicitado = (where.endAt as FindOperator<Date>)
            .value as Date;
          return Promise.resolve(
            ventana.isAvailable === true &&
              (ventana.startAt as Date) <= inicioSolicitado &&
              (ventana.endAt as Date) >= finSolicitado
              ? ventana
              : null,
          );
        }
        return Promise.resolve(fila);
      },
    ),
    // Devuelve las asignaciones que se solapan con la ventana pedida.
    find: jest.fn((_entidad: unknown, opciones: { where: Fila[] }) => {
      const primera = opciones.where[0];
      const finNuevo = (primera.inicioProgramado as FindOperator<Date>).value;
      const inicioNuevo = (primera.finProgramado as FindOperator<Date>).value;
      return Promise.resolve(
        datos.guardadas.filter(
          (g) =>
            (g.inicioProgramado as Date) < finNuevo &&
            (g.finProgramado as Date) > inicioNuevo,
        ),
      );
    }),
    create: jest.fn((_entidad: unknown, valores: Fila) => ({ ...valores })),
    save: jest.fn((entidad: Fila) => {
      const guardada = {
        id: `asig-${datos.guardadas.length + 1}`,
        ...entidad,
        programacion: { microrutaId: 'micro-1' },
        conductor: { crewId: 'crew-1' },
      };
      datos.      guardadas.push(guardada);
      return Promise.resolve(guardada);
    }),
  };
  return { manager, bloqueos };
}

function crearServicio(datos: Datos, serializar = false) {
  const { manager, bloqueos } = crearManager(datos);
  let cola: Promise<unknown> = Promise.resolve();
  const dataSource = {
    // Con `serializar` imita FOR UPDATE: una transacción espera a la otra.
    transaction: jest.fn((callback: (m: EntityManager) => Promise<unknown>) => {
      const ejecutar = () => callback(manager as unknown as EntityManager);
      if (!serializar) {
        return ejecutar();
      }
      const turno = cola.then(ejecutar, ejecutar);
      cola = turno.catch(() => undefined);
      return turno;
    }),
    query: jest.fn().mockResolvedValue([]),
  };
  const repositorio = { find: jest.fn(), findOne: jest.fn() };
  const servicio = new AsignacionesService(
    dataSource as unknown as DataSource,
    repositorio as unknown as Repository<Asignacion>,
  );
  return { servicio, manager, bloqueos, repositorio, dataSource };
}

async function detalles(promesa: Promise<unknown>) {
  const error = (await promesa.catch((e: unknown) => e)) as ConflictException;
  return {
    error,
    details: (error.getResponse() as { details: Fila[] }).details,
  };
}

describe('AsignacionesService.crear', () => {
  it('persiste una asignación válida y bloquea los recursos en orden fijo', async () => {
    const datos = datosValidos();
    const { servicio, bloqueos, manager } = crearServicio(datos);

    const resultado = await servicio.crear(dto);

    expect(resultado).toMatchObject({
      driverId: 'drv-1',
      microrouteScheduleId: 'prog-1',
      vehicleId: 'veh-1',
      assignmentStatus: EstadoAsignacion.SCHEDULED,
      isActive: true,
      crew: { id: 'crew-1', name: 'Crew 1' },
      microroute: { id: 'micro-1', name: 'Micro 1' },
      vehicle: { id: 'veh-1', plate: 'ABC123' },
      conflicts: [],
    });
    expect(resultado.scheduledStartAt).toBe(
      '2026-12-15T11:00:00.000Z',
    );
    expect(resultado.scheduledEndAt).toBe(
      '2026-12-15T15:00:00.000Z',
    );
    expect(datos.guardadas).toHaveLength(1);
    expect(bloqueos).toEqual([
      'ProgramacionMicroruta:pessimistic_write',
      'Microruta:pessimistic_write',
      'Horario:pessimistic_write',
      'Driver:pessimistic_write',
      'DriverAvailability:pessimistic_write',
      'Crew:pessimistic_write',
      'Vehiculo:pessimistic_write',
    ]);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('exige disponibilidad completa de cada integrante activo de la cuadrilla', async () => {
    const datos = datosValidos();
    datos.integrantes = [
      { id: 'member-1', full_name: 'Ana Pérez' },
      { id: 'member-2', full_name: 'Luis Díaz' },
    ];
    datos.ventanasIntegrantesDisponibles = [{ crew_member_id: 'member-1' }];
    const { servicio, manager } = crearServicio(datos);

    const { error, details } = await detalles(servicio.crear(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect(details).toContainEqual({
      field: 'crewMemberAvailability',
      reason:
        'El integrante Luis Díaz (member-2) debe tener una ventana disponible que cubra toda la asignación.',
    });
    expect(datos.guardadas).toHaveLength(0);
    expect(manager.query).toHaveBeenCalledTimes(2);
  });

  it('permite asignar cuando todos los integrantes activos cubren el intervalo', async () => {
    const datos = datosValidos();
    datos.integrantes = [
      { id: 'member-1', full_name: 'Ana Pérez' },
      { id: 'member-2', full_name: 'Luis Díaz' },
    ];
    datos.ventanasIntegrantesDisponibles = [
      { crew_member_id: 'member-1' },
      { crew_member_id: 'member-2' },
    ];
    const { servicio } = crearServicio(datos);

    await expect(servicio.crear(dto)).resolves.toMatchObject({
      assignmentStatus: EstadoAsignacion.SCHEDULED,
      driverId: 'drv-1',
    });
    expect(datos.guardadas).toHaveLength(1);
  });

  it.each([
    ['programacion', 'Programación de microruta no encontrada.'],
    ['conductor', 'Conductor no encontrado.'],
    ['vehiculo', 'Vehículo no encontrado.'],
  ] as const)('responde 404 si no existe %s', async (campo, mensaje) => {
    const datos = datosValidos();
    datos[campo] = null;
    const { servicio } = crearServicio(datos);

    await expect(servicio.crear(dto)).rejects.toThrow(
      new NotFoundException(mensaje),
    );
    expect(datos.guardadas).toHaveLength(0);
  });

  it('responde 400 si el horario no cae en el día de la programación', async () => {
    const datos = datosValidos();
    const { servicio } = crearServicio(datos);

    await expect(
      servicio.crear({
        ...dto,
        scheduledStartAt: '2026-12-16T06:00:00-05:00',
        scheduledEndAt: '2026-12-16T10:00:00-05:00',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(datos.guardadas).toHaveLength(0);
  });

  it('rechaza una ventana fuera de la franja seleccionada', async () => {
    const datos = datosValidos();
    const { servicio } = crearServicio(datos);

    await expect(
      servicio.crear({
        ...dto,
        scheduledStartAt: '2026-12-15T05:30:00-05:00',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(datos.guardadas).toHaveLength(0);
  });

  it('rechaza una ventana sin duración', async () => {
    const datos = datosValidos();
    const { servicio } = crearServicio(datos);

    await expect(
      servicio.crear({
        ...dto,
        scheduledEndAt: dto.scheduledStartAt,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un vehículo inhabilitado explicando el motivo', async () => {
    const datos = datosValidos();
    datos.vehiculo = Object.assign({}, datos.vehiculo, { activo: false });
    const { servicio } = crearServicio(datos);

    const { error, details } = await detalles(servicio.crear(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect(details).toEqual([
      {
        field: 'vehicleId',
        reason: 'El vehículo debe estar activo y disponible.',
      },
    ]);
    expect(datos.guardadas).toHaveLength(0);
  });

  it.each([
    ['sin ventana', null],
    [
      'ventana marcada como no disponible',
      {
        id: 'availability-1',
        driverId: 'drv-1',
        startAt: new Date('2026-12-15T11:00:00.000Z'),
        endAt: new Date('2026-12-15T15:00:00.000Z'),
        isAvailable: false,
      },
    ],
    [
      'cobertura parcial',
      {
        id: 'availability-1',
        driverId: 'drv-1',
        startAt: new Date('2026-12-15T11:01:00.000Z'),
        endAt: new Date('2026-12-15T15:00:00.000Z'),
        isAvailable: true,
      },
    ],
  ])('rechaza al conductor con disponibilidad %s', async (_caso, ventana) => {
    const datos = datosValidos();
    datos.disponibilidad = ventana;
    const { servicio } = crearServicio(datos);

    const { error, details } = await detalles(servicio.crear(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect(details).toContainEqual({
      field: 'driverId',
      reason:
        'El conductor debe tener una ventana disponible que cubra toda la asignación.',
    });
    expect(datos.guardadas).toHaveLength(0);
  });

  it.each([
    EstadoVehiculo.MANTENIMIENTO,
    EstadoVehiculo.FUERA_DE_SERVICIO,
    EstadoVehiculo.EN_SERVICIO,
  ])('rechaza un vehículo en estado %s', async (estado) => {
    const datos = datosValidos();
    datos.vehiculo = Object.assign({}, datos.vehiculo, { estado });
    const { servicio } = crearServicio(datos);

    const { details } = await detalles(servicio.crear(dto));

    expect(details[0]).toMatchObject({ field: 'vehicleId' });
    expect(datos.guardadas).toHaveLength(0);
  });

  it('rechaza conductor inhabilitado o desvinculado y cuadrilla inactiva', async () => {
    const datos = datosValidos();
    datos.conductor = Object.assign({}, datos.conductor, { isActive: false });
    datos.cuadrilla = { id: 'crew-1', isActive: false };
    const { servicio } = crearServicio(datos);

    const { details } = await detalles(servicio.crear(dto));

    expect(details).toEqual([
      expect.objectContaining({ field: 'driverId' }),
      expect.objectContaining({ field: 'driverId' }),
    ]);
  });

  it('rechaza microruta, programación u horario inactivos', async () => {
    const datos = datosValidos();
    datos.microruta = { id: 'micro-1', activo: false };
    datos.programacion = { ...datos.programacion!, activo: false };
    datos.horario = { ...datos.horario!, activo: false };
    const { servicio } = crearServicio(datos);

    const { details } = await detalles(servicio.crear(dto));

    expect(details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'microrouteScheduleId',
          reason: 'La programación o su horario están inactivos.',
        }),
        expect.objectContaining({
          field: 'microrouteScheduleId',
          reason: 'La microruta está inactiva.',
        }),
      ]),
    );
    expect(datos.guardadas).toHaveLength(0);
  });

  it('rechaza un conductor sin cuadrilla', async () => {
    const datos = datosValidos();
    datos.conductor = { ...datos.conductor, crewId: null };
    datos.cuadrilla = null;
    const { servicio } = crearServicio(datos);

    const { details } = await detalles(servicio.crear(dto));

    expect(details).toContainEqual(
      expect.objectContaining({ field: 'driverId' }),
    );
  });

  it('rechaza recursos ya ocupados en un horario que se cruza', async () => {
    const datos = datosValidos();
    datos.guardadas.push({
      id: 'previa',
      conductorId: 'drv-1',
      vehiculoId: 'veh-1',
      programacionId: 'otra',
      programacion: { microrutaId: 'otra-micro' },
      conductor: { crewId: 'otra-crew' },
      inicioProgramado: new Date('2026-12-15T14:00:00.000Z'), // cruza 14:00-16:00
      finProgramado: new Date('2026-12-15T16:00:00.000Z'),
    });
    const { servicio } = crearServicio(datos);

    const { error, details } = await detalles(servicio.crear(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect(
      details.map((d) => String(d.field)).sort((a, b) => a.localeCompare(b)),
    ).toEqual(['driverId', 'vehicleId']);
    expect(datos.guardadas).toHaveLength(1);
  });

  it('detecta conflicto de microruta y de cuadrilla', async () => {
    const datos = datosValidos();
    datos.guardadas.push({
      id: 'previa',
      conductorId: 'otro-drv',
      vehiculoId: 'otro-veh',
      programacion: { microrutaId: 'micro-1' },
      conductor: { crewId: 'crew-1' },
      inicioProgramado: new Date('2026-12-15T11:00:00.000Z'),
      finProgramado: new Date('2026-12-15T15:00:00.000Z'),
    });
    const { servicio } = crearServicio(datos);

    const { details } = await detalles(servicio.crear(dto));

    expect(details.map((d) => d.reason)).toEqual([
      'La microruta ya está asignada en ese horario.',
      'La cuadrilla del conductor ya está ocupada en ese horario.',
    ]);
  });

  it('permite el mismo vehículo cuando el horario no se cruza (queda adyacente)', async () => {
    const datos = datosValidos();
    datos.guardadas.push({
      id: 'previa',
      conductorId: 'drv-1',
      vehiculoId: 'veh-1',
      programacion: { microrutaId: 'micro-1' },
      conductor: { crewId: 'crew-1' },
      inicioProgramado: new Date('2026-12-15T15:00:00.000Z'), // empieza cuando termina la nueva
      finProgramado: new Date('2026-12-15T19:00:00.000Z'),
    });
    const { servicio } = crearServicio(datos);

    await expect(servicio.crear(dto)).resolves.toBeDefined();
    expect(datos.guardadas).toHaveLength(2);
  });

  it('dos solicitudes simultáneas no crean doble asignación', async () => {
    const datos = datosValidos();
    const { servicio } = crearServicio(datos, true);

    const resultados = await Promise.allSettled([
      servicio.crear(dto),
      servicio.crear(dto),
    ]);

    const rechazadas = resultados.filter((r) => r.status === 'rejected');
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(rechazadas).toHaveLength(1);
    expect((rechazadas[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    expect(datos.guardadas).toHaveLength(1);
  });

  it('traduce una violación única de PostgreSQL (23505) a 409', async () => {
    const datos = datosValidos();
    const { servicio, manager } = crearServicio(datos);
    manager.save.mockRejectedValueOnce({ driverError: { code: '23505' } });

    await expect(servicio.crear(dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('propaga errores inesperados sin convertirlos', async () => {
    const datos = datosValidos();
    const { servicio, manager } = crearServicio(datos);
    manager.save.mockRejectedValueOnce(new Error('caída de BD'));

    await expect(servicio.crear(dto)).rejects.toThrow('caída de BD');
  });
});

describe('AsignacionesService consultas', () => {
  it('lista asignaciones', async () => {
    const { servicio, repositorio } = crearServicio(datosValidos());
    repositorio.find.mockResolvedValue([]);

    await expect(servicio.listar({})).resolves.toEqual([]);
  });

  it('obtiene el detalle autorizado y responde 404 si no existe', async () => {
    const { servicio, repositorio } = crearServicio(datosValidos());
    const asignacion = {
      id: 'x',
      conductorId: 'drv-1',
      programacionId: 'prog-1',
      vehiculoId: 'veh-1',
      estado: EstadoAsignacion.SCHEDULED,
      inicioProgramado: new Date('2026-12-15T11:00:00.000Z'),
      finProgramado: new Date('2026-12-15T15:00:00.000Z'),
      inicioReal: null,
      finReal: null,
      activo: true,
      conductor: {
        userAccountId: 'user-1',
        crew: { id: 'crew-1', name: 'Crew 1' },
      },
      programacion: {
        microruta: { id: 'micro-1', nombre: 'Micro 1' },
      },
      vehiculo: { id: 'veh-1', placa: 'ABC123' },
    } as Asignacion;
    repositorio.findOne.mockResolvedValueOnce(asignacion);
    repositorio.findOne.mockResolvedValueOnce(null);

    await expect(
      servicio.obtener('x', { id: 'admin', roles: [roles.ADMIN] }),
    ).resolves.toMatchObject({ id: 'x', driverId: 'drv-1' });
    await expect(
      servicio.obtener('y', { id: 'admin', roles: [roles.ADMIN] }),
    ).rejects.toThrow(new NotFoundException('Asignación no encontrada.'));
  });

  it('oculta a DRIVER una asignación de otro usuario', async () => {
    const { servicio, repositorio } = crearServicio(datosValidos());
    repositorio.findOne.mockResolvedValueOnce({
      id: 'x',
      conductorId: 'drv-1',
      programacionId: 'prog-1',
      vehiculoId: 'veh-1',
      estado: EstadoAsignacion.SCHEDULED,
      inicioProgramado: new Date('2026-12-15T11:00:00.000Z'),
      finProgramado: new Date('2026-12-15T15:00:00.000Z'),
      inicioReal: null,
      finReal: null,
      activo: true,
      conductor: { userAccountId: 'other-user' },
    } as Asignacion);

    await expect(
      servicio.obtener('x', { id: 'user-1', roles: [roles.DRIVER] }),
    ).rejects.toThrow(new NotFoundException('Asignación no encontrada.'));
  });

  it('incluye los conflictos de vehículo y cuadrilla en la proyección', async () => {
    const { servicio, repositorio, dataSource } = crearServicio(datosValidos());
    repositorio.findOne.mockResolvedValueOnce({
      id: 'x',
      conductorId: 'drv-1',
      programacionId: 'prog-1',
      vehiculoId: 'veh-1',
      estado: EstadoAsignacion.SCHEDULED,
      inicioProgramado: new Date('2026-12-15T11:00:00.000Z'),
      finProgramado: new Date('2026-12-15T15:00:00.000Z'),
      inicioReal: null,
      finReal: null,
      activo: true,
    } as Asignacion);
    dataSource.query.mockResolvedValueOnce([
      { id: 'x', crew_overlap: true, vehicle_overlap: true },
    ]);

    await expect(
      servicio.obtener('x', { id: 'admin', roles: [roles.ADMIN] }),
    ).resolves.toMatchObject({
      conflicts: ['CREW_OVERLAP', 'VEHICLE_OVERLAP'],
    });
  });
});
