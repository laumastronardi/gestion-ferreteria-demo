import { describe, it, expect } from 'vitest';
import { mapPayment, describeUnmapped } from '../../../server/services/clover/mapping.js';

// Tenders reales del comercio, relevados con `npm run clover:discover`.
const TENDER = {
  debito:   { id: 'DEMOTENDER001', label: 'Tarjeta de débito',  labelKey: 'com.clover.tender.debit_card' },
  credito:  { id: 'DEMOTENDER002', label: 'Tarjeta de crédito', labelKey: 'com.clover.tender.credit_card' },
  qr:       { id: 'DEMOTENDER003', label: 'QR PosNet',          labelKey: 'ar.com.fiserv.fiservqr.prod' },
  prepaga:  { id: 'DEMOTENDER004', label: 'Prepaid Card',       labelKey: 'com.clover.tender.argentina.prepaid' },
  efectivo: { id: 'DEMOTENDER005', label: 'Efectivo',           labelKey: 'com.clover.tender.cash' },
};

const pay = (tender, cardType) => ({
  id: 'TEST',
  amount: 100000,
  result: 'SUCCESS',
  createdTime: Date.parse('2026-07-15T18:00:00Z'),
  tender,
  cardTransaction: cardType ? { cardType } : undefined,
});

describe('mapPayment', () => {
  it('clasifica débito por marca', () => {
    expect(mapPayment(pay(TENDER.debito, 'VISA'))).toMatchObject({ payment_method: 'debito', card_type: 'visa' });
    expect(mapPayment(pay(TENDER.debito, 'MC'))).toMatchObject({ payment_method: 'debito', card_type: 'mastercard' });
  });

  it('clasifica crédito, y deja card_type nulo cuando Clover no informa marca', () => {
    expect(mapPayment(pay(TENDER.credito, 'VISA'))).toMatchObject({ payment_method: 'credito', card_type: 'visa' });
    expect(mapPayment(pay(TENDER.credito, 'OTHER'))).toMatchObject({ payment_method: 'credito', card_type: null });
  });

  it('distingue el QR pagado con billetera del pagado con tarjeta', () => {
    // 'OTHER' en el QR significa billetera virtual: Clover no dice cuál
    expect(mapPayment(pay(TENDER.qr, 'OTHER'))).toMatchObject({ payment_method: 'qr_digital', card_type: 'billetera' });
    expect(mapPayment(pay(TENDER.qr, undefined))).toMatchObject({ payment_method: 'qr_digital', card_type: 'billetera' });
    // pero si el QR se pagó con tarjeta, Clover sí identifica la marca
    expect(mapPayment(pay(TENDER.qr, 'VISA'))).toMatchObject({ payment_method: 'qr_digital', card_type: 'visa' });
    expect(mapPayment(pay(TENDER.qr, 'MC'))).toMatchObject({ payment_method: 'qr_digital', card_type: 'mastercard' });
  });

  it('mapea la prepaga a su propio método', () => {
    expect(mapPayment(pay(TENDER.prepaga, 'OTHER'))).toMatchObject({ payment_method: 'prepaga', card_type: null });
  });

  it('ignora el efectivo, que se carga a mano', () => {
    // importarlo duplicaría lo que ya se carga por la UI
    expect(mapPayment(pay(TENDER.efectivo, undefined))).toBeNull();
  });

  it('manda los tenders desconocidos a `otros` y los marca para el aviso', () => {
    const nuevo = { id: 'XXXNUEVO12345', label: 'MODO', labelKey: 'ar.com.modo.qr' };
    const result = mapPayment(pay(nuevo, 'OTHER'));
    expect(result).toMatchObject({ payment_method: 'otros', card_type: null, known: false });
  });

  it('cae al labelKey cuando el id del tender no se conoce', () => {
    // pasa si se reemplaza la terminal: los ids cambian, los labelKey no
    const otroDebito = { id: 'IDDESCONOCIDO', label: 'Débito', labelKey: 'com.clover.tender.debit_card' };
    expect(mapPayment(pay(otroDebito, 'VISA'))).toMatchObject({
      payment_method: 'debito', card_type: 'visa', known: true,
    });
  });

  it('describe el tender no reconocido, y de qué posnet viene, para poder avisarlo en la UI', () => {
    const nuevo = { id: 'XXXNUEVO12345', label: 'MODO', labelKey: 'ar.com.modo.qr' };
    expect(describeUnmapped({ ...pay(nuevo, 'OTHER'), posnet: 2 })).toEqual({
      posnet: 2,
      tender_id: 'XXXNUEVO12345',
      tender_label: 'MODO',
      tender_label_key: 'ar.com.modo.qr',
      card_type: 'OTHER',
    });
  });
});
