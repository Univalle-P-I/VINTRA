import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { PasswordResetMailerService } from './password-reset-mailer.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('PasswordResetMailerService', () => {
  const configValues: Record<string, string> = {
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '587',
    SMTP_USER: 'systemsvintra@gmail.com',
    SMTP_APP_PASSWORD: 'test-app-password',
    SMTP_FROM: 'VINTRA <systemsvintra@gmail.com>',
    FRONTEND_PUBLIC_URL: 'https://vintra.test/app/',
    AUTH_PASSWORD_RESET_TOKEN_TTL_MINUTES: '30',
  };
  const sendMail = jest.fn();
  const close = jest.fn();
  const service = new PasswordResetMailerService({
    get: jest.fn((key: string, fallback?: string) => configValues[key] ?? fallback),
  } as unknown as ConfigService);

  beforeEach(() => {
    jest.clearAllMocks();
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail, close });
    sendMail.mockResolvedValue(undefined);
  });

  it('sends the single-use link with TLS and escaped HTML', async () => {
    await service.sendResetLink({ email: 'ana@example.test', firstName: '<Ana & Luis>', token: 'a+b/c' });

    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.gmail.com', port: 587, secure: false, requireTLS: true,
      tls: { minVersion: 'TLSv1.2' },
    }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'ana@example.test',
      text: expect.stringContaining('https://vintra.test/app/#resetToken=a%2Bb%2Fc'),
      html: expect.stringContaining('&lt;Ana &amp; Luis&gt;'),
    }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('rejects missing SMTP configuration', async () => {
    configValues.SMTP_APP_PASSWORD = '';
    await expect(service.sendResetLink({ email: 'a@b.test', firstName: 'Ana', token: 'token' }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
    configValues.SMTP_APP_PASSWORD = 'test-app-password';
  });

  it.each(['ftp://vintra.test', 'https://user:pass@vintra.test', 'https://vintra.test/?q=1', 'https://vintra.test/#x', 'not a url'])(
    'rejects an invalid frontend URL: %s', async (url) => {
      configValues.FRONTEND_PUBLIC_URL = url;
      await expect(service.sendResetLink({ email: 'a@b.test', firstName: 'Ana', token: 'token' }))
        .rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(nodemailer.createTransport).not.toHaveBeenCalled();
      configValues.FRONTEND_PUBLIC_URL = 'https://vintra.test/app/';
    },
  );

  it('closes the SMTP transport when sending fails', async () => {
    sendMail.mockRejectedValueOnce(new Error('SMTP unavailable'));
    await expect(service.sendResetLink({ email: 'a@b.test', firstName: 'Ana', token: 'token' }))
      .rejects.toThrow('SMTP unavailable');
    expect(close).toHaveBeenCalledTimes(1);
  });
});
