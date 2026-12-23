import nodemailer from 'nodemailer';

/**
 * Envío de mails por SMTP (sirve Gmail con contraseña de aplicación, Amazon SES
 * por SMTP o cualquier otro proveedor). Configuración en variables de entorno:
 *
 *   SMTP_HOST, SMTP_PORT (587 por defecto; 465 usa TLS directo),
 *   SMTP_USER, SMTP_PASS,
 *   MAIL_FROM (opcional, por defecto SMTP_USER; ej. "Ferretería Demo <ventas@dominio.com>"),
 *   MAIL_REPLY_TO (opcional).
 */

export class MailConfigError extends Error {}

const REQUIRED = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];

export function isMailConfigured(env = process.env) {
  return REQUIRED.every((k) => String(env[k] ?? '').trim());
}

let cached = null;

function getTransport(env = process.env) {
  if (!isMailConfigured(env)) {
    const faltantes = REQUIRED.filter((k) => !String(env[k] ?? '').trim());
    throw new MailConfigError(`Falta configurar el envío de mails en el servidor: ${faltantes.join(', ')}`);
  }
  const port = parseInt(env.SMTP_PORT || '587', 10);
  const signature = `${env.SMTP_HOST}|${port}|${env.SMTP_USER}`;
  if (!cached || cached.signature !== signature) {
    cached = {
      signature,
      transport: nodemailer.createTransport({
        host: env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      }),
    };
  }
  return cached.transport;
}

/**
 * Manda un mail de texto con adjuntos (`[{ filename, content: Buffer, contentType }]`).
 * Devuelve el messageId del servidor SMTP.
 */
export async function sendMail({ to, subject, text, attachments = [] }, env = process.env) {
  const transport = getTransport(env);
  const info = await transport.sendMail({
    from: env.MAIL_FROM || env.SMTP_USER,
    replyTo: env.MAIL_REPLY_TO || undefined,
    to,
    subject,
    text,
    attachments,
  });
  return info.messageId;
}
