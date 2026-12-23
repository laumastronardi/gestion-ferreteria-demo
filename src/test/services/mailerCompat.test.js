// @vitest-environment node
/**
 * Humo de nodemailer con el mismo uso que server/services/mail/mailer.js
 * (from, replyTo, to múltiple, subject, text y un PDF adjunto), usando un
 * transporte que arma el mail sin mandarlo. Protege las actualizaciones de
 * versión mayor.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { isMailConfigured, sendMail, MailConfigError } from '../../../server/services/mail/mailer.js';

const nodemailer = createRequire(new URL('../../../server/index.js', import.meta.url))('nodemailer');

describe('nodemailer', () => {
  it('arma un mail con PDF adjunto como lo usa la app', async () => {
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    const info = await transport.sendMail({
      from: 'Ferretería <ventas@example.com>',
      replyTo: 'respuestas@example.com',
      to: 'a@example.com, b@example.com',
      subject: 'Presupuesto Nº 00000773 - Ferretería',
      text: 'Hola, te enviamos el presupuesto.',
      attachments: [{ filename: 'Presupuesto 00000773.pdf', content: Buffer.from('%PDF-1.4 prueba'), contentType: 'application/pdf' }],
    });

    const raw = info.message.toString();
    expect(info.envelope.to).toEqual(['a@example.com', 'b@example.com']);
    expect(raw).toContain('Reply-To: respuestas@example.com');
    expect(raw).toContain('Content-Type: application/pdf');
    expect(raw).toContain('Presupuesto 00000773.pdf');
  });
});

describe('mailer de la app', () => {
  it('sin SMTP configurado no está disponible y sendMail falla con MailConfigError', async () => {
    const env = { SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '' };
    expect(isMailConfigured(env)).toBe(false);
    await expect(sendMail({ to: 'a@example.com', subject: 's', text: 't' }, env)).rejects.toBeInstanceOf(MailConfigError);
  });
});
