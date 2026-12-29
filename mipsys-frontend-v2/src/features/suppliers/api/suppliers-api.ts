import { apiClient } from '@/src/lib/api-client';

export interface Supplier {
  id: number;
  name: string;
  phone?: string | null;
  address?: string | null;
  isActive: boolean;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateSupplierDto {
  name: string;
  phone?: string;
  address?: string;
  isActive?: boolean;
  isDefault?: boolean;
}

export type UpdateSupplierDto = Partial<CreateSupplierDto>;

export const suppliersApi = {
  getAll: () =>
    apiClient.get('/suppliers').then((r) => r.data as Supplier[]),
  create: (data: CreateSupplierDto) =>
    apiClient.post('/suppliers', data).then((r) => r.data as Supplier),
  update: (id: number, data: UpdateSupplierDto) =>
    apiClient.patch(`/suppliers/${id}`, data).then((r) => r.data as Supplier),
  delete: (id: number) =>
    apiClient.delete(`/suppliers/${id}`).then((r) => r.data),
};
