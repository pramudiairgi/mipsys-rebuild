import {
  formatPoNumber,
  getPoDateStamp,
  nextPoNumber,
  PO_COUNTER_PAD_LENGTH,
} from '../src/purchase-orders/po-number.util';

describe('po-number.util', () => {
  it('memakai tanggal timezone Asia/Jakarta, bukan UTC', () => {
    const utcLateEvening = new Date('2026-01-15T18:30:00.000Z');
    expect(getPoDateStamp(utcLateEvening, 'UTC')).toBe('20260115');
    expect(getPoDateStamp(utcLateEvening, 'Asia/Jakarta')).toBe('20260116');
  });

  it('memformat nomor PO dengan prefix dan padding counter', () => {
    expect(formatPoNumber('PO', '20260115', 7)).toBe('PO-20260115-0007');
    expect(formatPoNumber('PO-AUTO', '20260115', 12345)).toBe(
      'PO-AUTO-20260115-12345'
    );
    expect(PO_COUNTER_PAD_LENGTH).toBe(4);
  });

  it('menulis kunci counter sesuai tanggal lokal dan mengembalikan nomor', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-15T18:30:00.000Z'));
    try {
      const values = jest.fn(() => ({
        onConflictDoUpdate: jest.fn(() => ({
          returning: jest.fn().mockResolvedValue([{ value: '3' }]),
        })),
      }));
      const tx = { insert: jest.fn(() => ({ values })) };

      const poNumber = await nextPoNumber(tx as any, 'PO-AUTO');

      expect(tx.insert).toHaveBeenCalled();
      expect(values).toHaveBeenCalledWith({
        key: 'po_counter_20260116',
        value: '1',
        description: 'PO counter for 20260116',
      });
      expect(poNumber).toBe('PO-AUTO-20260116-0003');
    } finally {
      jest.useRealTimers();
    }
  });
});
