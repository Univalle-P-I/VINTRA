import { IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { ArgumentMetadata } from '@nestjs/common';
import { createApiValidationPipe } from './api-validation.pipe';

class OwnerDto {
  @IsString()
  name!: string;
}

class CreateVehicleDto {
  @IsString()
  plate!: string;

  @ValidateNested()
  @Type(() => OwnerDto)
  owner!: OwnerDto;
}

const metadata: ArgumentMetadata = {
  type: 'body',
  metatype: CreateVehicleDto,
  data: undefined,
};

describe('createApiValidationPipe', () => {
  it('transforms valid payloads into DTO instances', async () => {
    const pipe = createApiValidationPipe();

    const result = await pipe.transform(
      { plate: 'ABC123', owner: { name: 'Ana' } },
      metadata,
    );

    expect(result).toBeInstanceOf(CreateVehicleDto);
    expect(result.owner).toBeInstanceOf(OwnerDto);
  });

  it('rejects unknown fields and returns the common validation envelope', async () => {
    const pipe = createApiValidationPipe();

    await expect(
      pipe.transform(
        { plate: 'ABC123', owner: { name: 'Ana' }, isAdmin: true },
        metadata,
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        message: 'La solicitud contiene campos no válidos.',
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'isAdmin' }),
        ]),
      },
    });
  });

  it('reports nested fields without exposing validator internals', async () => {
    const pipe = createApiValidationPipe();

    await expect(
      pipe.transform({ plate: 123, owner: { name: 42 } }, metadata),
    ).rejects.toMatchObject({
      response: {
        details: expect.arrayContaining([
          {
            field: 'plate',
            reason: 'El valor no cumple las reglas de validación.',
          },
          {
            field: 'owner.name',
            reason: 'El valor no cumple las reglas de validación.',
          },
        ]),
      },
    });
  });
});
