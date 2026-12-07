import { ServiceUnavailableException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class PasswordResetMailerService {
  constructor(private readonly config: ConfigService) {}

  async sendResetLink(input: {
    email: string;
    firstName: string;
    token: string;
    purpose: 'invitation' | 'recovery';
  }): Promise<void> {
    const host = this.config.get<string>('SMTP_HOST', 'smtp.gmail.com');
    const port = Number(this.config.get<string>('SMTP_PORT', '587'));
    const user = this.config.get<string>('SMTP_USER');
    const password = this.config.get<string>('SMTP_APP_PASSWORD');
    const from = this.config.get<string>('SMTP_FROM') ?? user;
    const frontendUrl = this.config.get<string>('FRONTEND_PUBLIC_URL');
    const tokenTtlMinutes = Number(
      this.config.get<string>('AUTH_PASSWORD_RESET_TOKEN_TTL_MINUTES', '30'),
    );

    if (
      !host ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      !user ||
      !password ||
      !from ||
      !frontendUrl ||
      !Number.isSafeInteger(tokenTtlMinutes) ||
      tokenTtlMinutes <= 0
    ) {
      throw new ServiceUnavailableException(
        'El envío de enlaces de restablecimiento no está configurado.',
      );
    }

    let frontendOrigin: URL;
    try {
      frontendOrigin = new URL(frontendUrl);
    } catch {
      throw new ServiceUnavailableException(
        'La URL pública del frontend no está configurada correctamente.',
      );
    }
    if (
      !['http:', 'https:'].includes(frontendOrigin.protocol) ||
      frontendOrigin.username ||
      frontendOrigin.password ||
      frontendOrigin.search ||
      frontendOrigin.hash
    ) {
      throw new ServiceUnavailableException(
        'La URL pública del frontend no está configurada correctamente.',
      );
    }

    let publicFrontendUrl = frontendOrigin.toString();
    while (publicFrontendUrl.endsWith('/')) {
      publicFrontendUrl = publicFrontendUrl.slice(0, -1);
    }
    const resetUrl = `${publicFrontendUrl}/#resetToken=${encodeURIComponent(input.token)}`;
    const safeName = this.escapeHtml(input.firstName);
    const safeUrl = this.escapeHtml(resetUrl);
    const isInvitation = input.purpose === 'invitation';
    const subject = isInvitation
      ? 'Configura tu acceso a VINTRA'
      : 'Restablece tu contraseña de VINTRA';
    const instruction = isInvitation
      ? 'La administración de VINTRA creó tu cuenta. Usa este enlace para definir tu contraseña inicial:'
      : 'Recibimos una solicitud para restablecer la contraseña de tu cuenta VINTRA. Usa este enlace para crear una nueva contraseña:';
    const linkLabel = isInvitation
      ? 'Definir contraseña'
      : 'Restablecer contraseña';
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass: password },
      tls: { minVersion: 'TLSv1.2' },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    try {
      await transporter.sendMail({
        from,
        to: input.email,
        subject,
        text: [
          `Hola ${input.firstName},`,
          '',
          instruction,
          resetUrl,
          '',
          `El enlace vence en ${tokenTtlMinutes} minutos y solo se puede usar una vez.`,
          'Si no esperabas este correo, puedes ignorarlo.',
        ].join('\n'),
        html: `<!doctype html><html lang="es"><body><p>Hola ${safeName},</p><p>${instruction}</p><p><a href="${safeUrl}">${linkLabel}</a></p><p>El enlace vence en ${tokenTtlMinutes} minutos y solo se puede usar una vez.</p><p>Si no esperabas este correo, puedes ignorarlo.</p></body></html>`,
      });
    } finally {
      transporter.close();
    }
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const escaped: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };
      return escaped[character];
    });
  }
}
