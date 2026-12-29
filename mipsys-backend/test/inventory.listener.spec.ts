import { InventoryListener } from '../src/inventory/listeners/inventory.listener';
import { InventoryPolicyService } from '../src/inventory/inventory-policy.service';
import {
  financeSettings,
  poItems,
  purchaseOrders,
  spareParts,
} from '../src/database/schema';

describe('InventoryListener', () => {
  let listener: InventoryListener;
  let db: any;
  let policy: InventoryPolicyService;
  let suppliersMock: { resolveForPart: jest.Mock };
  let findFirst: jest.Mock;
  let financeValues: jest.Mock;
  let financeOnConflict: jest.Mock;
  let financeReturning: jest.Mock;
  let transaction: jest.Mock;
  let txInsert: jest.Mock;
  let txSelect: jest.Mock;
  let lockFor: jest.Mock;
  let lockWhere: jest.Mock;
  let selectLimit: jest.Mock;
  let selectWhere: jest.Mock;
  let poValues: jest.Mock;
  let poReturning: jest.Mock;
  let itemValues: jest.Mock;
  let activePoRows: { id: number }[];
  let lockedPartRow: any;
  let loggerError: jest.Mock;

  const basePart = {
    id: 7,
    partName: 'Toner',
    modelName: 'L3210',
    minStock: 5,
    reorderQty: 4,
    preferredSupplierId: 12,
    price: 20000,
    stock: 0,
  };

  const mockPart = (part: any) => {
    findFirst.mockResolvedValue(part);
    lockedPartRow = part;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-15T12:00:00.000Z'));

    findFirst = jest.fn();
    activePoRows = [];
    lockedPartRow = null;

    financeReturning = jest.fn().mockResolvedValue([{ value: '1' }]);
    financeOnConflict = jest.fn(() => ({ returning: financeReturning }));
    financeValues = jest.fn(() => ({
      onConflictDoUpdate: financeOnConflict,
    }));

    poReturning = jest.fn().mockResolvedValue([{ id: 77 }]);
    poValues = jest.fn(() => ({ returning: poReturning }));
    itemValues = jest.fn().mockResolvedValue(undefined);

    lockFor = jest.fn(async () => (lockedPartRow ? [lockedPartRow] : []));
    lockWhere = jest.fn(() => ({ for: lockFor }));
    const lockFrom = jest.fn(() => ({ where: lockWhere }));

    selectLimit = jest.fn(async () => activePoRows);
    selectWhere = jest.fn(() => ({ limit: selectLimit }));
    const selectInnerJoin = jest.fn(() => ({ where: selectWhere }));
    const selectFrom = jest.fn(() => ({ innerJoin: selectInnerJoin }));

    txSelect = jest
      .fn()
      .mockImplementationOnce(() => ({ from: lockFrom }))
      .mockImplementation(() => ({ from: selectFrom }));

    txInsert = jest.fn((table: unknown) => {
      if (table === financeSettings) return { values: financeValues };
      if (table === purchaseOrders) return { values: poValues };
      if (table === poItems) return { values: itemValues };
      throw new Error('Unexpected table in transaction');
    });

    transaction = jest.fn(async (callback: (tx: any) => Promise<void>) =>
      callback({ insert: txInsert, select: txSelect })
    );

    db = {
      query: {
        spareParts: {
          findFirst,
        },
      },
      transaction,
    };

    policy = new InventoryPolicyService();
    suppliersMock = {
      resolveForPart: jest
        .fn()
        .mockResolvedValue({ id: 12, name: 'PT Supplier Utama' }),
    };

    listener = new InventoryListener(db, policy, suppliersMock as any);
    loggerError = jest.fn();
    (listener as any).logger = { error: loggerError };
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('tidak membuat PO jika spare part tidak ditemukan', async () => {
    findFirst.mockResolvedValue(null);

    await listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 });

    expect(transaction).not.toHaveBeenCalled();
    expect(txInsert).not.toHaveBeenCalled();
  });

  it('tidak membuat PO jika stok aktual masih 1 atau lebih', async () => {
    mockPart({ ...basePart, stock: 1 });

    await listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 });

    expect(transaction).not.toHaveBeenCalled();
    expect(txInsert).not.toHaveBeenCalled();
  });

  it('tidak membuat PO jika stok terkunci sudah terisi ulang', async () => {
    mockPart(basePart);
    lockedPartRow = { ...basePart, stock: 2 };

    await listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 });

    expect(lockFor).toHaveBeenCalledWith('update');
    expect(selectLimit).not.toHaveBeenCalled();
    expect(financeValues).not.toHaveBeenCalled();
    expect(poValues).not.toHaveBeenCalled();
  });

  it('membuat PO DRAFT memakai reorderQty, harga master, dan supplier part', async () => {
    mockPart(basePart);

    await listener.handleStockLevelChanged({
      sparePartId: 7,
      newStock: 0,
      performedBy: 3,
      srTicketNumber: 'SR-20260115-0001',
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(txSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: spareParts.id,
        stock: spareParts.stock,
      })
    );
    expect(suppliersMock.resolveForPart).toHaveBeenCalledWith(basePart);
    expect(txInsert).toHaveBeenCalledWith(financeSettings);
    expect(financeValues).toHaveBeenCalledWith({
      key: 'po_counter_20260115',
      value: '1',
      description: 'PO counter for 20260115',
    });
    expect(financeOnConflict).toHaveBeenCalledWith({
      target: financeSettings.key,
      set: {
        value: expect.anything(),
      },
    });
    expect(txInsert).toHaveBeenCalledWith(purchaseOrders);
    expect(poValues).toHaveBeenCalledWith({
      poNumber: 'PO-AUTO-20260115-0001',
      supplierName: 'PT Supplier Utama',
      status: 'DRAFT',
      requestedBy: 3,
      notes:
        'Auto-PO: Toner (L3210) stok habis (0 <= 0). Dipicu dari SR-20260115-0001. Oleh staff #3.',
      totalAmount: 80000,
    });
    expect(poReturning).toHaveBeenCalledWith({ id: purchaseOrders.id });
    expect(txInsert).toHaveBeenCalledWith(poItems);
    expect(itemValues).toHaveBeenCalledWith({
      purchaseOrderId: 77,
      sparePartId: 7,
      partName: 'Toner',
      modelName: 'L3210',
      quantity: 4,
      unitPrice: 20000,
      receivedQty: 0,
      subtotal: 80000,
    });
  });

  it('memakai qty fallback 1 dan menandai harga master kosong', async () => {
    mockPart({
      ...basePart,
      id: 8,
      partName: 'Drum',
      modelName: null,
      reorderQty: null,
      preferredSupplierId: null,
      price: 0,
    });

    await listener.handleStockLevelChanged({ sparePartId: 8, newStock: 0 });

    expect(poValues).toHaveBeenCalledWith({
      poNumber: 'PO-AUTO-20260115-0001',
      supplierName: 'PT Supplier Utama',
      status: 'DRAFT',
      requestedBy: null,
      notes: 'Auto-PO: Drum stok habis (0 <= 0). Harga master belum diisi.',
      totalAmount: 0,
    });
    expect(itemValues).toHaveBeenCalledWith({
      purchaseOrderId: 77,
      sparePartId: 8,
      partName: 'Drum',
      modelName: null,
      quantity: 1,
      unitPrice: 0,
      receivedQty: 0,
      subtotal: 0,
    });
  });

  it('tidak membuat PO baru jika sudah ada PO aktif untuk part yang sama', async () => {
    activePoRows = [{ id: 99 }];
    mockPart(basePart);

    await listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 });

    expect(txSelect).toHaveBeenCalled();
    expect(selectLimit).toHaveBeenCalledWith(1);
    expect(financeValues).not.toHaveBeenCalled();
    expect(poValues).not.toHaveBeenCalled();
    expect(itemValues).not.toHaveBeenCalled();
  });

  it('memakai counter PO dari finance_settings', async () => {
    mockPart({ ...basePart, price: 10000 });
    financeReturning.mockResolvedValueOnce([{ value: '42' }]);

    await listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 });

    expect(poValues).toHaveBeenCalledWith(
      expect.objectContaining({
        poNumber: 'PO-AUTO-20260115-0042',
      })
    );
  });

  it('menangani kegagalan transaksi tanpa melempar error', async () => {
    mockPart({ ...basePart, price: 10000 });
    transaction.mockRejectedValueOnce(new Error('database down'));

    await expect(
      listener.handleStockLevelChanged({ sparePartId: 7, newStock: 0 })
    ).resolves.toBeUndefined();

    expect(loggerError).toHaveBeenCalledWith(
      '[AUTO_PO] Gagal membuat PO otomatis untuk part #7:',
      expect.any(Error)
    );
  });
});
