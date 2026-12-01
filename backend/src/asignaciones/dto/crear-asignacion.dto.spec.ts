import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearAsignacionDto } from './crear-asignacion.dto';

const valido = {
  driverId: '22222222-2222-4222-8222-222222222222',
  microrouteScheduleId: '11111111-1111-4111-8111-111111111111',
  vehicleId: '33333333-3333-4333-8333-333333333333',
  scheduledStartAt: '2026-12-15T06:00:00-05:00',
  scheduledEndAt: '2026-12-15T10:00:00-05:00',
};

async function errores(cuerpo: object) {
  return validate(plainToInstance(CrearAsignacionDto, cuerpo));
}

describe('CrearAsignacionDto', () => {
  it('acepta una solicitud válida', async () => {
    expect(await errores(valido)).toHaveLength(0);
  });

  it.each([
    ['scheduledStartAt', '2026-12-15T06:00:00'],
    ['scheduledEndAt', '2026-02-30T10:00:00-05:00'],
  ])('rechaza %s sin fecha-hora ISO válida con zona', async (campo, valor) => {
    const resultado = await errores({ ...valido, [campo]: valor });
    expect(resultado.map((e) => e.property)).toContain(campo);
  });

  it.each(['driverId', 'microrouteScheduleId', 'vehicleId'])(
    'rechaza %s que no es UUID',
    async (campo) => {
      const resultado = await errores({ ...valido, [campo]: 'abc' });
      expect(resultado.map((e) => e.property)).toContain(campo);
    },
  );

  it('rechaza un estado de asignación fuera del enum', async () => {
    const resultado = await errores({ ...valido, assignmentStatus: 'UNKNOWN' });
    expect(resultado.map((e) => e.property)).toContain('assignmentStatus');
  });
});
