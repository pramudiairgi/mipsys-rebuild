import {
  formatSrTicketNumber,
  nextSrTicketNumber,
  SR_COUNTER_PAD_LENGTH,
} from '../src/service-requests/sr-number.util';
import {
  getBusinessDate,
  getBusinessDateStamp,
} from '../src/common/utils/business-date';

describe('sr-number.util dan tanggal bisnis Asia/Jakarta', () => {
  it('memakai tanggal Asia/Jakarta, bukan UTC, saat dini hari UTC', () => {
    const utcLateEvening = new Date('2026-01-15T18:30:00.000Z');
    expect(getBusinessDate(utcLateEvening, 'UTC')).toBe('2026-01-15');
    expect(getBusinessDate(utcLateEvening, 'Asia/Jakarta')).toBe('2026-01-16');
    expect(getBusinessDateStamp(utcLateEvening, 'UTC')).toBe('20260115');
    expect(getBusinessDateStamp(utcLateEvening, 'Asia/Jakarta')).toBe(
      '20260116'
    );
  });

  it('memformat nomor tiket SR-YYYYMMDD-XXXX dengan padding 4 digit', () => {
    expect(formatSrTicketNumber('20260116', 7)).toBe('SR-20260116-0007');
    expect(formatSrTicketNumber('20260116', 12345)).toBe(
      'SR-20260116-12345'
    );
    expect(SR_COUNTER_PAD_LENGTH).toBe(4);
  });

  it('menulis counter atomik dengan kunci tanggal lokal dan mengembalikan nomor', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-15T18:30:00.000Z'));
    try {
      const returning = jest
        .fn()
        .mockResolvedValue([{ value: '3' }]);
      const onConflictDoUpdate = jest.fn(() => ({ returning }));
      const values = jest.fn(() => ({ onConflictDoUpdate }));
      const tx = { insert: jest.fn(() => ({ values })) };

      const ticket = await nextSrTicketNumber(tx as any);

      expect(tx.insert).toHaveBeenCalledTimes(1);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'sr_counter_20260116',
          value: '1',
        })
      );
      expect(onConflictDoUpdate).toHaveBeenCalledTimes(1);
      expect(ticket).toBe('SR-20260116-0003');
    } finally {
      jest.useRealTimers();
    }
  });
});
