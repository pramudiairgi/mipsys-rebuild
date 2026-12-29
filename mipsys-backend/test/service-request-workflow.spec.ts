import { BadRequestException } from '@nestjs/common';
import { ServiceRequestService } from '../src/service-requests/service-requests.service';
import { validateSrTransition } from '../src/service-requests/sr-state-machine.guard';
import { orderParts, serviceRequests } from '../src/database/schema';

interface PartRow {
  id: number;
  sparePartId: number;
  partName: string;
  quantity: number;
  priceAtAction: number;
  status: string;
}

function extractId(where: any): number | null {
  const chunks = where?.queryChunks;
  if (!Array.isArray(chunks)) return null;
  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object' && chunk.value !== undefined) {
      const value = Array.isArray(chunk.value)
        ? chunk.value[0]
        : chunk.value;
      if (typeof value === 'number') return value;
    }
  }
  return null;
}

function buildService(options: {
  status: string;
  parts: PartRow[];
  stock?: Record<number, number>;
}) {
  const parts = options.parts.map((p) => ({ ...p }));
  const stock = { ...(options.stock ?? {}) };
  const updates: { table: unknown; values: Record<string, unknown> }[] = [];
  const activities: {
    action: string;
    description: string;
    performedBy: number | null;
  }[] = [];
  const emitted: unknown[] = [];
  const order: string[] = [];
  const reserved: { sparePartId: number; quantity: number }[] = [];

  const sr: any = {
    id: 77,
    ticketNumber: 'SR-20260116-0001',
    statusService: options.status,
    modelName: 'Epson L3210',
    serviceFee: 100000,
    partFee: 750000,
    spDate: null,
  };

  const tx: any = {
    select: jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          for: jest.fn().mockResolvedValue([sr]),
        }),
      }),
    }),
    query: {
      orderParts: {
        findMany: jest.fn(async () =>
          parts.filter((p) => p.status !== 'CANCELLED')
        ),
      },
      serviceRequests: { findFirst: jest.fn().mockResolvedValue(sr) },
      invoices: { findFirst: jest.fn().mockResolvedValue(null) },
    },
    update: jest.fn((table: unknown) => ({
      set: jest.fn((values: Record<string, unknown>) => {
        updates.push({ table, values });
        return {
          where: jest.fn((where: any) => {
            if (table === orderParts && values.status) {
              const id = extractId(where);
              if (id !== null) {
                const row = parts.find((p) => p.id === id);
                if (row) row.status = values.status as string;
              } else {
                for (const p of parts) {
                  if (p.status !== 'CANCELLED') {
                    p.status = values.status as string;
                  }
                }
              }
            }
            return Promise.resolve(undefined);
          }),
        };
      }),
    })),
  };

  const db: any = {
    query: {
      invoices: { findFirst: jest.fn() },
    },
    transaction: jest.fn(async (cb: (t: any) => Promise<unknown>) => {
      order.push('tx-start');
      const result = await cb(tx);
      order.push('commit');
      return result;
    }),
  };

  const stockCommand: any = {
    reserveStock: jest.fn(
      async (sparePartId: number, quantity: number) => {
        if (
          stock[sparePartId] == null ||
          stock[sparePartId] < quantity ||
          stock[sparePartId] <= 0
        ) {
          throw new BadRequestException('Stok tidak mencukupi');
        }
        stock[sparePartId] -= quantity;
        reserved.push({ sparePartId, quantity });
        order.push(`reserve:${sparePartId}`);
        return {
          success: true,
          sparePartId,
          newStock: stock[sparePartId],
          needsAutoPo: stock[sparePartId] < 1,
        };
      }
    ),
    emitStockLevelChanged: jest.fn((event: unknown) => {
      emitted.push(event);
      order.push('emit');
    }),
  };

  const service = new (ServiceRequestService as any)(
    db,
    stockCommand,
    { addPart: jest.fn() },
    { generateFromServiceRequest: jest.fn() },
    { resolveCustomerId: jest.fn(), updateCustomer: jest.fn() },
    {
      addActivity: jest.fn(
        async (
          _tx: unknown,
          _id: number,
          action: string,
          description: string,
          performedBy: number | null
        ) => {
          activities.push({ action, description, performedBy });
        }
      ),
    },
    { getDashboardStats: jest.fn() },
    {
      validate: jest.fn((from: any, to: any) =>
        validateSrTransition(from, to)
      ),
    },
    {
      check: jest.fn().mockResolvedValue({
        ok: true,
        compatibleModels: [],
      }),
    }
  );

  return {
    service,
    sr,
    parts,
    updates,
    activities,
    emitted,
    order,
    reserved,
  };
}

describe('cancelQuote', () => {
  it('mengizinkan pembatalan dari WAITING_CHECK/CHECK sesuai state machine dan membatalkan semua part aktif', async () => {
    const harness = buildService({
      status: 'WAITING_CHECK',
      parts: [
        {
          id: 1,
          sparePartId: 5,
          partName: 'Part A',
          quantity: 1,
          priceAtAction: 1000,
          status: 'PROPOSED',
        },
        {
          id: 2,
          sparePartId: 6,
          partName: 'Part B',
          quantity: 2,
          priceAtAction: 2000,
          status: 'OUT_OF_STOCK',
        },
        {
          id: 3,
          sparePartId: 7,
          partName: 'Part C',
          quantity: 1,
          priceAtAction: 3000,
          status: 'CANCELLED',
        },
      ],
    });

    const result = await harness.service.cancelQuote(
      harness.sr.ticketNumber,
      1
    );

    expect(result).toMatchObject({
      success: true,
      newStatus: 'CANCEL',
      cancelledParts: 2,
    });
    expect(harness.parts.map((p) => p.status)).toEqual([
      'CANCELLED',
      'CANCELLED',
      'CANCELLED',
    ]);
    expect(
      harness.updates.some(
        (u) =>
          u.table === serviceRequests && u.values.statusService === 'CANCEL'
      )
    ).toBe(true);
    expect(harness.activities[0]).toMatchObject({
      action: 'QUOTE_REJECTED',
      performedBy: 1,
    });
  });

  it('menolak pembatalan dari status terminal sesuai state machine', async () => {
    const harness = buildService({
      status: 'CLOSED',
      parts: [
        {
          id: 1,
          sparePartId: 5,
          partName: 'Part A',
          quantity: 1,
          priceAtAction: 1000,
          status: 'PROPOSED',
        },
      ],
    });

    await expect(
      harness.service.cancelQuote(harness.sr.ticketNumber, 1)
    ).rejects.toThrow(BadRequestException);
    expect(harness.parts[0].status).toBe('PROPOSED');
    expect(harness.updates).toHaveLength(0);
  });
});

describe('retryAwaitingParts', () => {
  it('hanya memproses part belum IN_STOCK, transisi SERVICE, dan emit event setelah commit', async () => {
    const harness = buildService({
      status: 'AWAITING_PARTS',
      parts: [
        {
          id: 1,
          sparePartId: 5,
          partName: 'Part A',
          quantity: 1,
          priceAtAction: 750000,
          status: 'OUT_OF_STOCK',
        },
        {
          id: 2,
          sparePartId: 6,
          partName: 'Part B',
          quantity: 1,
          priceAtAction: 85000,
          status: 'IN_STOCK',
        },
      ],
      stock: { 5: 1, 6: 10 },
    });

    const result = await harness.service.retryAwaitingParts(
      harness.sr.ticketNumber,
      2
    );

    expect(result).toMatchObject({
      success: true,
      newStatus: 'SERVICE',
      available: true,
      partsProcessed: 1,
      reservedCount: 1,
    });
    expect(harness.reserved).toEqual([{ sparePartId: 5, quantity: 1 }]);
    expect(harness.parts[0].status).toBe('IN_STOCK');
    expect(harness.parts[1].status).toBe('IN_STOCK');
    expect(
      harness.updates.some(
        (u) =>
          u.table === serviceRequests && u.values.statusService === 'SERVICE'
      )
    ).toBe(true);
    expect(harness.activities[0]).toMatchObject({
      action: 'SR_STOCK_RETRY',
      performedBy: 2,
    });
    expect(harness.emitted).toHaveLength(1);
    expect(harness.order.indexOf('emit')).toBeGreaterThan(
      harness.order.indexOf('commit')
    );
  });

  it('stok masih kurang: part tersedia tetap direservasi dan status tetap AWAITING_PARTS', async () => {
    const harness = buildService({
      status: 'AWAITING_PARTS',
      parts: [
        {
          id: 1,
          sparePartId: 5,
          partName: 'Part A',
          quantity: 1,
          priceAtAction: 750000,
          status: 'OUT_OF_STOCK',
        },
        {
          id: 2,
          sparePartId: 7,
          partName: 'Part C',
          quantity: 1,
          priceAtAction: 85000,
          status: 'OUT_OF_STOCK',
        },
      ],
      stock: { 5: 1, 7: 0 },
    });

    const result = await harness.service.retryAwaitingParts(
      harness.sr.ticketNumber,
      2
    );

    expect(result).toMatchObject({
      success: true,
      newStatus: 'AWAITING_PARTS',
      available: false,
      reservedCount: 1,
      awaitingCount: 1,
    });
    expect(harness.parts.map((p) => p.status)).toEqual([
      'IN_STOCK',
      'OUT_OF_STOCK',
    ]);
    expect(
      harness.updates.some(
        (u) =>
          u.table === serviceRequests &&
          u.values.statusService === 'SERVICE'
      )
    ).toBe(false);
    expect(harness.emitted).toHaveLength(1);
  });
});
