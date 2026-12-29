import { BadRequestException } from '@nestjs/common';
import { ServiceRequestListener } from '../src/service-requests/listeners/service-request.listener';
import {
  orderParts,
  serviceLogs,
  serviceRequests,
} from '../src/database/schema';

interface PartRow {
  id: number;
  serviceRequestId: number;
  sparePartId: number;
  quantity: number;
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

function buildListener(options: {
  parts: PartRow[];
  stock: Record<number, number>;
  autoPoFor?: number[];
}) {
  const parts = options.parts.map((p) => ({ ...p }));
  const stock = { ...options.stock };
  const order: string[] = [];
  const updates: { table: unknown; values: Record<string, unknown> }[] = [];
  const logs: Record<string, unknown>[] = [];
  const reservedCalls: {
    sparePartId: number;
    quantity: number;
    ticket: string;
    performedBy: number | null;
    tx: unknown;
  }[] = [];
  const emitted: unknown[] = [];

  const sr = {
    id: 10,
    ticketNumber: 'SR-20260116-0001',
    statusService: 'AWAITING_PARTS',
    spDate: null as string | null,
  };

  const whereChain = (result: unknown) => ({
    for: jest.fn().mockResolvedValue(result),
  });

  const tx: any = {
    select: jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue(whereChain([sr])),
      }),
    }),
    query: {
      orderParts: {
        findMany: jest.fn(async () => parts),
      },
    },
    update: jest.fn((table: unknown) => ({
      set: jest.fn((values: Record<string, unknown>) => {
        updates.push({ table, values });
        if (table === orderParts) {
          const valuesAny = values as { status?: string };
          // Status part diperbarui lewat where per baris; cukup catat.
          if (valuesAny.status) {
            order.push(`update-part:${valuesAny.status}`);
          }
        }
        return { where: jest.fn().mockResolvedValue(undefined) };
      }),
    })),
    insert: jest.fn((table: unknown) => ({
      values: jest.fn(async (values: Record<string, unknown>) => {
        if (table === serviceLogs) logs.push(values);
        return undefined;
      }),
    })),
  };

  const db: any = {
    query: {
      serviceRequests: {
        findMany: jest.fn(async () => [
          { id: sr.id, ticketNumber: sr.ticketNumber },
        ]),
      },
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
      async (
        sparePartId: number,
        quantity: number,
        ticket: string,
        performedBy: number | null,
        txArg: unknown
      ) => {
        reservedCalls.push({
          sparePartId,
          quantity,
          ticket,
          performedBy,
          tx: txArg,
        });
        if (
          stock[sparePartId] == null ||
          stock[sparePartId] < quantity ||
          stock[sparePartId] <= 0
        ) {
          throw new BadRequestException('Stok tidak mencukupi');
        }
        stock[sparePartId] -= quantity;
        order.push(`reserve:${sparePartId}`);
        return {
          success: true,
          sparePartId,
          newStock: stock[sparePartId],
          needsAutoPo:
            options.autoPoFor?.includes(sparePartId) ??
            stock[sparePartId] < 1,
        };
      }
    ),
    emitStockLevelChanged: jest.fn((event: unknown) => {
      emitted.push(event);
      order.push('emit');
    }),
  };

  const listener = new ServiceRequestListener(db, stockCommand);
  return {
    listener,
    parts,
    order,
    updates,
    logs,
    reservedCalls,
    emitted,
    tx,
    db,
  };
}

describe('ServiceRequestListener (purchase-order.received)', () => {
  it('mereservasi part OUT_OF_STOCK lewat StockCommandService, transisi SERVICE, log, dan emit setelah commit', async () => {
    const harness = buildListener({
      parts: [
        {
          id: 1,
          serviceRequestId: 10,
          sparePartId: 5,
          quantity: 2,
          status: 'OUT_OF_STOCK',
        },
        {
          id: 2,
          serviceRequestId: 10,
          sparePartId: 6,
          quantity: 1,
          status: 'IN_STOCK',
        },
      ],
      stock: { 5: 10, 6: 10 },
      autoPoFor: [5],
    });

    await harness.listener.handlePoReceived({
      receivedSparePartIds: [5],
      performedBy: 3,
    });

    // Part IN_STOCK tidak diproses/dipotong ulang.
    expect(harness.reservedCalls).toHaveLength(1);
    expect(harness.reservedCalls[0]).toMatchObject({
      sparePartId: 5,
      quantity: 2,
      ticket: 'SR-20260116-0001',
      performedBy: 3,
      tx: harness.tx,
    });

    const srUpdate = harness.updates.find(
      (u) => u.table === serviceRequests && u.values.statusService === 'SERVICE'
    );
    expect(srUpdate).toBeDefined();

    expect(harness.logs).toHaveLength(1);
    expect(harness.logs[0]).toMatchObject({
      serviceRequestId: 10,
      action: 'SR_AUTO_TRANSITION',
      performedBy: 3,
    });

    expect(harness.emitted).toEqual([
      {
        sparePartId: 5,
        newStock: 10 - 2,
        performedBy: 3,
        srTicketNumber: 'SR-20260116-0001',
      },
    ]);
    // Event dipancarkan setelah commit transaksi.
    expect(harness.order.indexOf('emit')).toBeGreaterThan(
      harness.order.indexOf('commit')
    );
  });

  it('pemenuhan parsial: part tersedia tetap direservasi, event tetap dipancarkan, SR belum transisi', async () => {
    const harness = buildListener({
      parts: [
        {
          id: 1,
          serviceRequestId: 10,
          sparePartId: 5,
          quantity: 1,
          status: 'OUT_OF_STOCK',
        },
        {
          id: 2,
          serviceRequestId: 10,
          sparePartId: 7,
          quantity: 1,
          status: 'OUT_OF_STOCK',
        },
      ],
      stock: { 5: 1, 7: 0 },
      autoPoFor: [5],
    });

    await harness.listener.handlePoReceived({
      receivedSparePartIds: [5, 7],
      performedBy: 2,
    });

    expect(harness.reservedCalls.map((c) => c.sparePartId)).toEqual([5, 7]);
    const statusUpdates = harness.updates
      .filter((u) => u.table === orderParts)
      .map((u) => u.values.status);
    expect(statusUpdates).toEqual(
      expect.arrayContaining(['IN_STOCK', 'OUT_OF_STOCK'])
    );

    // Belum semua part tersedia: SR tidak boleh berubah menjadi SERVICE.
    expect(
      harness.updates.some(
        (u) =>
          u.table === serviceRequests && u.values.statusService === 'SERVICE'
      )
    ).toBe(false);
    expect(harness.logs).toHaveLength(0);
    expect(harness.emitted).toHaveLength(1);
    expect(harness.order.indexOf('emit')).toBeGreaterThan(
      harness.order.indexOf('commit')
    );
  });

  it('mengabaikan SR bila part yang diterima bukan part yang ditunggu', async () => {
    const harness = buildListener({
      parts: [
        {
          id: 1,
          serviceRequestId: 10,
          sparePartId: 5,
          quantity: 1,
          status: 'OUT_OF_STOCK',
        },
      ],
      stock: { 5: 5, 9: 5 },
    });

    await harness.listener.handlePoReceived({
      receivedSparePartIds: [9],
      performedBy: 1,
    });

    expect(harness.reservedCalls).toHaveLength(0);
    expect(harness.updates).toHaveLength(0);
    expect(harness.db.transaction).toHaveBeenCalled();
  });

  it('mengunci baris service_requests dengan FOR UPDATE sebelum memproses part', async () => {
    const harness = buildListener({
      parts: [
        {
          id: 1,
          serviceRequestId: 10,
          sparePartId: 5,
          quantity: 1,
          status: 'OUT_OF_STOCK',
        },
      ],
      stock: { 5: 5 },
    });

    await harness.listener.handlePoReceived({
      receivedSparePartIds: [5],
      performedBy: 1,
    });

    const selectChain = harness.tx.select.mock.results[0].value;
    const fromChain = selectChain.from.mock.results[0].value;
    const whereChain = fromChain.where.mock.results[0].value;
    expect(harness.tx.select).toHaveBeenCalledWith();
    expect(whereChain.for).toHaveBeenCalledWith('update');
  });
});
