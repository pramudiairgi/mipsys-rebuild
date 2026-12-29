import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, ilike, ne } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { suppliers } from '../database/schema';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

export interface PoSupplierInput {
  supplierId?: number;
  supplierName?: string;
}

@Injectable()
export class SuppliersService {
  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>
  ) {}

  async findAll() {
    return this.db.query.suppliers.findMany({
      orderBy: [desc(suppliers.isDefault), asc(suppliers.name)],
    });
  }

  async findOne(id: number) {
    const supplier = await this.db.query.suppliers.findFirst({
      where: eq(suppliers.id, id),
    });
    if (!supplier) {
      throw new NotFoundException(`Supplier ID ${id} tidak ditemukan.`);
    }
    return supplier;
  }

  async create(dto: CreateSupplierDto) {
    const name = dto.name.trim();
    if (dto.isActive === false && dto.isDefault === true) {
      throw new BadRequestException(
        'Supplier tidak aktif tidak dapat dijadikan supplier default.'
      );
    }

    const existing = await this.db.query.suppliers.findFirst({
      where: ilike(suppliers.name, name),
    });
    if (existing) {
      throw new BadRequestException(
        `Supplier '${existing.name}' sudah ada dan tidak dapat diduplikasi.`
      );
    }

    const totalSuppliers = await this.db.query.suppliers.findMany({
      columns: { id: true },
    });
    const shouldBeDefault =
      dto.isDefault === true ||
      (totalSuppliers.length === 0 && dto.isActive !== false);

    const created = await this.db.transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx
          .update(suppliers)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(suppliers.isDefault, true));
      }
      const [row] = await tx
        .insert(suppliers)
        .values({
          name,
          phone: dto.phone?.trim() || null,
          address: dto.address?.trim() || null,
          isActive: dto.isActive ?? true,
          isDefault: shouldBeDefault,
        })
        .returning();
      return row;
    });

    return created;
  }

  async update(id: number, dto: UpdateSupplierDto) {
    const current = await this.findOne(id);
    const name = dto.name?.trim();
    const nextIsActive = dto.isActive ?? current.isActive;

    if (nextIsActive === false && dto.isDefault === true) {
      throw new BadRequestException(
        'Supplier tidak aktif tidak dapat dijadikan supplier default.'
      );
    }

    if (name) {
      const duplicate = await this.db.query.suppliers.findFirst({
        where: and(ilike(suppliers.name, name), ne(suppliers.id, id)),
      });
      if (duplicate) {
        throw new BadRequestException(
          `Supplier '${duplicate.name}' sudah ada dan tidak dapat diduplikasi.`
        );
      }
    }

    const shouldRevokeDefault =
      current.isDefault && (dto.isDefault === false || dto.isActive === false);

    const updated = await this.db.transaction(async (tx) => {
      if (dto.isDefault === true) {
        await tx
          .update(suppliers)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(ne(suppliers.id, id));
      }
      const [row] = await tx
        .update(suppliers)
        .set({
          ...(name !== undefined ? { name } : {}),
          ...(dto.phone !== undefined
            ? { phone: dto.phone?.trim() || null }
            : {}),
          ...(dto.address !== undefined
            ? { address: dto.address?.trim() || null }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
          ...(shouldRevokeDefault ? { isDefault: false } : {}),
          updatedAt: new Date(),
        })
        .where(eq(suppliers.id, id))
        .returning();

      if (shouldRevokeDefault) {
        const [fallback] = await tx
          .select({ id: suppliers.id })
          .from(suppliers)
          .where(and(eq(suppliers.isActive, true), ne(suppliers.id, id)))
          .orderBy(asc(suppliers.name))
          .limit(1);
        if (fallback) {
          await tx
            .update(suppliers)
            .set({ isDefault: true, updatedAt: new Date() })
            .where(eq(suppliers.id, fallback.id));
        }
      }

      return row;
    });

    return updated ?? current;
  }

  async remove(id: number) {
    const current = await this.findOne(id);
    await this.db.transaction(async (tx) => {
      await tx.delete(suppliers).where(eq(suppliers.id, id));
      if (current.isDefault) {
        const [fallback] = await tx
          .select({ id: suppliers.id })
          .from(suppliers)
          .where(eq(suppliers.isActive, true))
          .orderBy(asc(suppliers.name))
          .limit(1);
        if (fallback) {
          await tx
            .update(suppliers)
            .set({ isDefault: true, updatedAt: new Date() })
            .where(eq(suppliers.id, fallback.id));
        }
      }
    });
    return { success: true, id };
  }

  async findDefault() {
    const defaultSupplier = await this.db.query.suppliers.findFirst({
      where: and(eq(suppliers.isDefault, true), eq(suppliers.isActive, true)),
    });
    if (defaultSupplier) return defaultSupplier;

    const fallback = await this.db.query.suppliers.findFirst({
      where: eq(suppliers.isActive, true),
      orderBy: [asc(suppliers.name)],
    });
    return fallback ?? null;
  }

  async resolveForPart(part: { preferredSupplierId?: number | null }) {
    if (part.preferredSupplierId) {
      const preferred = await this.db.query.suppliers.findFirst({
        where: and(
          eq(suppliers.id, part.preferredSupplierId),
          eq(suppliers.isActive, true)
        ),
      });
      if (preferred) return preferred;
    }

    const fallback = await this.findDefault();
    if (!fallback) {
      throw new BadRequestException(
        'Supplier default belum tersedia. Tambahkan supplier di Master Data terlebih dahulu.'
      );
    }
    return fallback;
  }

  async resolveForPo(dto: PoSupplierInput) {
    let supplier: typeof suppliers.$inferSelect | undefined;

    if (dto.supplierId !== undefined && dto.supplierId !== null) {
      supplier = await this.db.query.suppliers.findFirst({
        where: eq(suppliers.id, dto.supplierId),
      });
      if (!supplier) {
        throw new BadRequestException(
          `Supplier ID ${dto.supplierId} tidak ditemukan di master supplier.`
        );
      }
    } else if (dto.supplierName?.trim()) {
      supplier = await this.db.query.suppliers.findFirst({
        where: ilike(suppliers.name, dto.supplierName.trim()),
      });
      if (!supplier) {
        throw new BadRequestException(
          `Supplier '${dto.supplierName.trim()}' tidak ditemukan di master supplier.`
        );
      }
    } else {
      supplier = (await this.findDefault()) ?? undefined;
      if (!supplier) {
        throw new BadRequestException(
          'Supplier wajib dipilih atau atur supplier default di Master Data.'
        );
      }
    }

    if (!supplier.isActive) {
      throw new BadRequestException(
        `Supplier '${supplier.name}' tidak aktif. Pilih supplier aktif lain.`
      );
    }
    return supplier;
  }
}
