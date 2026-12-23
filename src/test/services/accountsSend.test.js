import { describe, it, expect } from 'vitest';
import { whatsappNumber, documentMessage, documentFileName } from '../../components/accounts/sendDocument';
import { validateSendMail } from '../../../server/services/accounts/validate.js';
import { isMailConfigured } from '../../../server/services/mail/mailer.js';

describe('whatsappNumber', () => {
  it('celulares argentinos en los formatos de siempre', () => {
    expect(whatsappNumber('221 15 456-1234')).toBe('5492214561234');
    expect(whatsappNumber('0221 15 4561234')).toBe('5492214561234');
    expect(whatsappNumber('(011) 15-1234-5678')).toBe('5491112345678');
    expect(whatsappNumber('2214561234')).toBe('5492214561234');
    expect(whatsappNumber('+54 9 221 456-1234')).toBe('5492214561234');
    expect(whatsappNumber('54 221 4561234')).toBe('5492214561234');
    expect(whatsappNumber('2244 15 451234')).toBe('5492244451234');
  });
  it('vacío o sin forma de celular → null', () => {
    expect(whatsappNumber('')).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
    expect(whatsappNumber('4561234')).toBeNull();
    expect(whatsappNumber('sin teléfono')).toBeNull();
  });
});

describe('mensaje y nombre del adjunto', () => {
  it('arma el mensaje con número y total', () => {
    const m = documentMessage({ document: 'factura', number: '0001-00001266', amount: 28660, customerName: 'CLIENTE DEMO' });
    expect(m).toMatch(/^Hola CLIENTE DEMO, te enviamos la factura Nº 0001-00001266 por \$\s?28\.660,00\. Va adjunto en PDF\./);
    expect(documentMessage({ document: 'presupuesto', customerName: 'X' })).toMatch(/^Hola X, te enviamos el presupuesto\. /);
  });
  it('nombre de archivo sin caracteres raros', () => {
    expect(documentFileName({ document: 'presupuesto', number: '00000773' })).toBe('Presupuesto 00000773.pdf');
    expect(documentFileName({ document: 'factura', number: 'A/12:3' })).toBe('Factura A_12_3.pdf');
    expect(documentFileName({ document: 'factura' })).toBe('Factura.pdf');
  });
});

describe('validateSendMail', () => {
  it('acepta un documento con mail válido (o varios)', () => {
    const { errors, value } = validateSendMail({ document: 'factura', id: '4', to: 'a@b.com; c@d.com.ar', message: ' hola ' });
    expect(errors).toEqual({});
    expect(value).toEqual({ document: 'factura', id: 4, to: ['a@b.com', 'c@d.com.ar'], message: 'hola' });
  });
  it('rechaza documento, id o mail inválidos', () => {
    const { errors } = validateSendMail({ document: 'remito', id: 'x', to: 'no-es-mail' });
    expect(errors.document).toBeTruthy();
    expect(errors.id).toBeTruthy();
    expect(errors.to).toBe('Hay un mail que no es válido');
    expect(validateSendMail({ document: 'presupuesto', id: 1, to: '' }).errors.to).toBe('Ingresá el mail del cliente');
  });
});

describe('isMailConfigured', () => {
  it('necesita host, usuario y contraseña SMTP', () => {
    expect(isMailConfigured({})).toBe(false);
    expect(isMailConfigured({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'x@gmail.com' })).toBe(false);
    expect(isMailConfigured({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'x@gmail.com', SMTP_PASS: 'abcd' })).toBe(true);
  });
});
