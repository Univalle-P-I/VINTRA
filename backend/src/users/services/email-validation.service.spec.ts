import type { Repository } from 'typeorm';
import { TokenHasherService } from '../../common/security/token-hasher.service';
import { UserService } from '../users.service';
import { EmailValidationService } from './email-validation.service';
import type { EmailValidationToken } from '../entities/email-validation-token.entity';

describe('EmailValidationService', () => {
  let service: EmailValidationService;
  let tokenRepository: jest.Mocked<
    Pick<
      Repository<EmailValidationToken>,
      'update' | 'create' | 'save' | 'findOne'
    >
  >;
  let userService: jest.Mocked<
    Pick<UserService, 'findUserAccount' | 'markEmailVerified'>
  >;
  let tokenHasherService: TokenHasherService;

  beforeEach(() => {
    tokenRepository = {
      update: jest.fn().mockResolvedValue({ affected: 1, raw: [] }),
      create: jest.fn((value: any) => value) as any,
      save: jest.fn().mockImplementation(async (value) => value),
      findOne: jest.fn(),
    };
    userService = {
      findUserAccount: jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'user@example.com',
        emailVerifiedAt: null,
      }),
      markEmailVerified: jest.fn().mockResolvedValue(undefined),
    };
    tokenHasherService = new TokenHasherService();
    service = new EmailValidationService(
      tokenRepository as unknown as Repository<EmailValidationToken>,
      userService as unknown as UserService,
      tokenHasherService,
    );
  });

  it('genera un token de 32 bytes codificado en hexadecimal', async () => {
    const token = await service.generateEmailToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it('almacena el hash del token asociado a la cuenta encontrada por correo', async () => {
    const token = await service.saveHashEmailToken('user@example.com');

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(userService.findUserAccount).toHaveBeenCalledWith(
      'user@example.com',
      { includeInactive: true },
    );
    expect(tokenRepository.update).toHaveBeenCalledWith(
      { userAccountId: 'user-1', isActive: true },
      { isActive: false },
    );
    expect(tokenRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userAccountId: 'user-1',
        tokenHash: tokenHasherService.hashToken(token!),
        isActive: true,
        expiresAt: expect.any(Date),
      }),
    );
    expect(tokenRepository.save).toHaveBeenCalledTimes(1);
  });

  it('consume el token vigente y verifica el correo de la cuenta', async () => {
    const rawToken = 'token-de-prueba';
    const tokenRecord = {
      userAccountId: 'user-1',
      tokenHash: tokenHasherService.hashToken(rawToken),
      isActive: true,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    } as EmailValidationToken;
    tokenRepository.findOne.mockResolvedValue(tokenRecord);

    await expect(
      service.validateEmailToken('user@example.com', rawToken),
    ).resolves.toBe(true);

    expect(tokenRepository.findOne).toHaveBeenCalledWith({
      where: {
        userAccountId: 'user-1',
        tokenHash: tokenHasherService.hashToken(rawToken),
        isActive: true,
      },
    });
    expect(tokenRecord.isActive).toBe(false);
    expect(tokenRecord.usedAt).toBeInstanceOf(Date);
    expect(userService.markEmailVerified).toHaveBeenCalledWith(
      'user@example.com',
      tokenRecord.usedAt,
    );
  });

  it('rechaza un token inexistente y devuelve su hash SHA-256', async () => {
    tokenRepository.findOne.mockResolvedValue(null);

    await expect(
      service.validateEmailToken('user@example.com', 'invalid-token'),
    ).resolves.toBe(false);
    await expect(service.hashEmailToken('token')).resolves.toMatch(
      /^[a-f0-9]{64}$/,
    );
  });
});
