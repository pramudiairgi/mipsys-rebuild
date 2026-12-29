import { BadRequestException } from '@nestjs/common';
import { SuppliersService } from '../src/suppliers/suppliers.service';

const activeSupplier = {
  id: 1,
  name: 'EPSON',
  phone: null,
  address: null,
  isActive: true,
  isDefault: true,
};
const secondSupplier = {
  id: 2,
  name: 'PT Lain',
  phone: null,
  address: null,
  isActive: true,
  isDefault: false,
};

function buildService() {
  const findFirst = jest.fn();
  const findMany = jest.fn();
  const txUpdate = jest.fn();
  const tx = {
    update: jest.fn((table: unknown) => ({
      set: jest.fn(() => ({
        where: jest.fn((cond: unknown) => {
          txUpdate(table, cond);
          if (cond && typeof (cond as any).then === 'function') {
            return cond;
          }
          return { returning: jest.fn().mockResolvedValue([secondSupplier]) };
        }),
      })),
    })),
    insert: jest.fn(() => ({
      values: jest.fn(() => ({
        returning: jest.fn().mockResolvedValue([activeSupplier]),
      })),
    })),
    select: jest.fn(),
    delete: jest.fn(),
  };
  const db = {
    query: { suppliers: { findFirst, findMany } },
    transaction: jest.fn(async (cb: (t: any) => Promise<unknown>) => cb(tx)),
  };
  return {
    service: new SuppliersService(db as any),
    findFirst,
    findMany,
    tx,
  };
}

describe('SuppliersService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('resolveForPo', () => {
    it('mengembalikan supplier aktif berdasarkan supplierId', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(secondSupplier);

      const result = await service.resolveForPo({ supplierId: 2 });

      expect(result).toEqual(secondSupplier);
      expect(findFirst).toHaveBeenCalledTimes(1);
    });

    it('menolak supplierId yang tidak ada di master', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(null);

      await expect(service.resolveForPo({ supplierId: 99 })).rejects.toThrow(
        BadRequestException
      );
    });

    it('menolak supplier tidak aktif', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce({ ...secondSupplier, isActive: false });

      await expect(service.resolveForPo({ supplierId: 2 })).rejects.toThrow(
        /tidak aktif/
      );
    });

    it('mencari berdasarkan supplierName dan menolak nama tak terdaftar', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(activeSupplier);
      await expect(
        service.resolveForPo({ supplierName: 'EPSON' })
      ).resolves.toEqual(activeSupplier);

      findFirst.mockResolvedValueOnce(null);
      await expect(
        service.resolveForPo({ supplierName: 'Tidak Ada' })
      ).rejects.toThrow(/tidak ditemukan/);
    });

    it('memakai supplier default jika tidak memilih supplier', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(activeSupplier);

      await expect(service.resolveForPo({})).resolves.toEqual(activeSupplier);
    });

    it('menolak jika belum ada supplier default', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(null);
      findFirst.mockResolvedValueOnce(null);

      await expect(service.resolveForPo({})).rejects.toThrow(
        /Supplier wajib dipilih/
      );
    });
  });

  describe('resolveForPart', () => {
    it('memakai preferred supplier jika aktif', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(secondSupplier);

      await expect(
        service.resolveForPart({ preferredSupplierId: 2 })
      ).resolves.toEqual(secondSupplier);
    });

    it('fallback ke default jika preferred supplier tidak aktif/tidak ada', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(null);
      findFirst.mockResolvedValueOnce(activeSupplier);

      await expect(
        service.resolveForPart({ preferredSupplierId: 2 })
      ).resolves.toEqual(activeSupplier);
    });

    it('melempar error jika tidak ada supplier aktif sama sekali', async () => {
      const { service, findFirst } = buildService();
      findFirst.mockResolvedValueOnce(null);
      findFirst.mockResolvedValueOnce(null);

      await expect(service.resolveForPart({})).rejects.toThrow(
        /Supplier default belum tersedia/
      );
    });
  });
});
