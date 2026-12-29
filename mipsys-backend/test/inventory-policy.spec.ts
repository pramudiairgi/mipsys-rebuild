import {
  computeStockStatus,
  InventoryPolicyService,
  withStockStatus,
} from '../src/inventory/inventory-policy.service';

describe('InventoryPolicy (stock status)', () => {
  it('menganggap stok 0 sebagai empty meskipun minStock 0', () => {
    expect(computeStockStatus({ stock: 0, minStock: 0 })).toBe('empty');
    expect(computeStockStatus({ stock: 0, minStock: 5 })).toBe('empty');
  });

  it('menganggap stok di bawah minStock sebagai low', () => {
    expect(computeStockStatus({ stock: 4, minStock: 5 })).toBe('low');
  });

  it('menganggap stok sama dengan minStock sebagai ok', () => {
    expect(computeStockStatus({ stock: 5, minStock: 5 })).toBe('ok');
    expect(computeStockStatus({ stock: 10, minStock: 5 })).toBe('ok');
  });

  it('menambahkan stockStatus tanpa mengubah field part', () => {
    expect(
      withStockStatus({ id: 1, partName: 'Toner', stock: 2, minStock: 5 })
    ).toEqual({
      id: 1,
      partName: 'Toner',
      stock: 2,
      minStock: 5,
      stockStatus: 'low',
    });
  });
});

describe('InventoryPolicyService', () => {
  const policy = new InventoryPolicyService();

  it('hanya memicu auto-PO saat stok habis (0)', () => {
    expect(policy.shouldTriggerAutoPo(0)).toBe(true);
    expect(policy.shouldTriggerAutoPo(1)).toBe(false);
    expect(policy.shouldTriggerAutoPo(5)).toBe(false);
  });

  it('memakai reorderQty part atau fallback default global minimal 1', () => {
    expect(policy.resolveReorderQty({ reorderQty: 6 })).toBe(6);
    expect(policy.resolveReorderQty({ reorderQty: null })).toBe(1);
    expect(policy.resolveReorderQty({})).toBe(1);
    expect(policy.resolveReorderQty({ reorderQty: 0 })).toBe(1);
    expect(policy.resolveReorderQty({ reorderQty: -3 })).toBe(1);
    expect(policy.resolveReorderQty({ reorderQty: Number.NaN })).toBe(1);
  });

  it('mengonversi harga master dengan aman', () => {
    expect(policy.resolveUnitPrice({ price: '25000' })).toBe(25000);
    expect(policy.resolveUnitPrice({ price: 0 })).toBe(0);
    expect(policy.resolveUnitPrice({ price: null })).toBe(0);
    expect(policy.resolveUnitPrice({ price: -100 })).toBe(0);
    expect(policy.resolveUnitPrice({ price: 'abc' })).toBe(0);
  });

  it('mengenali status PO aktif', () => {
    expect(policy.isActivePoStatus('DRAFT')).toBe(true);
    expect(policy.isActivePoStatus('REQUESTED')).toBe(true);
    expect(policy.isActivePoStatus('RECEIVED')).toBe(false);
    expect(policy.isActivePoStatus('CANCELLED')).toBe(false);
  });
});
