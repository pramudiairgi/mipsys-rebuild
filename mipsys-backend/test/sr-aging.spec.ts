import {
  SR_SLA_CRITICAL_DAYS,
  SR_SLA_WARN_DAYS,
  computeSrAging,
  resolveStatusStartDate,
} from '../src/service-requests/sr-aging';
import { ServiceRequestStatsService } from '../src/service-requests/services/stats.service';

const NOW = new Date('2026-03-10T10:00:00.000Z');

function isoDaysAgo(days: number, today = new Date()): string {
  const date = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

describe('SR aging & SLA', () => {
  it('menghitung umur tiket sejak incomingDate', () => {
    const aging = computeSrAging(
      { statusService: 'WAITING_CHECK', incomingDate: '2026-03-01' },
      NOW
    );

    expect(aging.ageDays).toBe(9);
    expect(aging.statusAgeDays).toBe(9);
    expect(aging.slaLevel).toBe('critical');
  });

  it('memetakan tanggal mulai status berjalan sesuai status', () => {
    // CHECK memakai checkDate, fallback incomingDate
    expect(
      resolveStatusStartDate({
        statusService: 'CHECK',
        incomingDate: '2026-03-01',
        checkDate: '2026-03-05',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-05');
    expect(
      resolveStatusStartDate({
        statusService: 'CHECK',
        incomingDate: '2026-03-01',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-01');

    // WAITING_APPROVE memakai spDate, fallback checkDate
    expect(
      resolveStatusStartDate({
        statusService: 'WAITING_APPROVE',
        incomingDate: '2026-03-01',
        checkDate: '2026-03-02',
        spDate: '2026-03-04',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-04');

    // AWAITING_PARTS / SERVICE memakai approveDate, fallback berantai
    expect(
      resolveStatusStartDate({
        statusService: 'AWAITING_PARTS',
        incomingDate: '2026-03-01',
        checkDate: '2026-03-02',
        spDate: '2026-03-04',
        approveDate: '2026-03-06',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-06');
    expect(
      resolveStatusStartDate({
        statusService: 'SERVICE',
        incomingDate: '2026-03-01',
        spDate: '2026-03-04',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-04');

    // DONE memakai readyDate, fallback updatedAt
    expect(
      resolveStatusStartDate({
        statusService: 'DONE',
        incomingDate: '2026-03-01',
        readyDate: '2026-03-08',
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-08');
    expect(
      resolveStatusStartDate({
        statusService: 'DONE',
        incomingDate: '2026-03-01',
        updatedAt: new Date('2026-03-09T12:00:00.000Z'),
      })?.toISOString().slice(0, 10)
    ).toBe('2026-03-09');
  });

  it('menentukan warning > 3 hari dan kritis > 7 hari', () => {
    expect(SR_SLA_WARN_DAYS).toBe(3);
    expect(SR_SLA_CRITICAL_DAYS).toBe(7);

    const at = (days: number) =>
      computeSrAging(
        {
          statusService: 'CHECK',
          incomingDate: '2026-03-01',
          checkDate: isoDaysAgo(days, NOW),
        },
        NOW
      ).slaLevel;

    expect(at(3)).toBeNull();
    expect(at(4)).toBe('warning');
    expect(at(7)).toBe('warning');
    expect(at(8)).toBe('critical');
  });

  it('tidak menghitung SLA untuk status terminal CANCEL/CLOSED', () => {
    for (const statusService of ['CANCEL', 'CLOSED']) {
      const aging = computeSrAging(
        {
          statusService,
          incomingDate: '2026-03-01',
          closeDate: '2026-03-05',
        },
        NOW
      );
      expect(aging.ageDays).toBe(9);
      expect(aging.statusAgeDays).toBeNull();
      expect(aging.slaLevel).toBeNull();
    }
  });

  it('mengembalikan null bila tanggal tidak tersedia/valid', () => {
    expect(computeSrAging({ statusService: 'WAITING_CHECK' }, NOW)).toEqual({
      ageDays: null,
      statusAgeDays: null,
      slaLevel: null,
    });
    expect(
      computeSrAging(
        { statusService: 'CHECK', incomingDate: 'bukan-tanggal' },
        NOW
      ).ageDays
    ).toBeNull();
  });
});

function chainFor(result: unknown) {
  const self: any = {};
  for (const method of [
    'from',
    'where',
    'groupBy',
    'orderBy',
    'limit',
    'offset',
    'leftJoin',
  ]) {
    self[method] = jest.fn(() => self);
  }
  self.then = (resolve: any, reject: any) =>
    Promise.resolve(result).then(resolve, reject);
  return self;
}

function makeDb(results: unknown[]) {
  let call = 0;
  return {
    select: jest.fn(() =>
      chainFor(results[Math.min(call++, results.length - 1)])
    ),
  } as any;
}

describe('ServiceRequestStatsService', () => {
  it('menghitung bucket status secara akurat termasuk CHECK dan SLA', async () => {
    const statusRows = [
      { statusService: 'WAITING_CHECK', count: 1 },
      { statusService: 'CHECK', count: 2 },
      { statusService: 'WAITING_APPROVE', count: 1 },
      { statusService: 'AWAITING_PARTS', count: 1 },
      { statusService: 'SERVICE', count: 2 },
      { statusService: 'DONE', count: 1 },
      { statusService: 'CANCEL', count: 1 },
      { statusService: 'CLOSED', count: 1 },
    ];
    const activeRows = [
      {
        statusService: 'CHECK',
        incomingDate: isoDaysAgo(10),
        checkDate: isoDaysAgo(4),
      },
      {
        statusService: 'SERVICE',
        incomingDate: isoDaysAgo(12),
        spDate: isoDaysAgo(10),
        approveDate: isoDaysAgo(8),
      },
      {
        statusService: 'WAITING_CHECK',
        incomingDate: isoDaysAgo(1),
      },
    ];
    const service = new ServiceRequestStatsService(
      makeDb([statusRows, activeRows])
    );

    const stats = await service.getDashboardStats();

    expect(stats.total).toBe(10);
    expect(stats.pending).toBe(4);
    expect(stats.inService).toBe(2);
    expect(stats.awaitingParts).toBe(1);
    expect(stats.ready).toBe(1);
    expect(stats.closed).toBe(1);
    expect(stats.cancelled).toBe(1);
    expect(stats.byStatus.CHECK).toBe(2);
    expect(stats.attention).toBe(2);
    expect(stats.critical).toBe(1);
    expect(stats.sla).toEqual({
      warnDays: SR_SLA_WARN_DAYS,
      criticalDays: SR_SLA_CRITICAL_DAYS,
    });
  });

  it('mengembalikan stats nol saat query gagal', async () => {
    const db = {
      select: jest.fn(() => {
        throw new Error('db down');
      }),
    } as any;
    const service = new ServiceRequestStatsService(db);

    const stats = await service.getDashboardStats();

    expect(stats.total).toBe(0);
    expect(stats.byStatus.WAITING_CHECK).toBe(0);
    expect(stats.attention).toBe(0);
  });
});
