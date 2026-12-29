import type { InventoryPart } from '../api/inventory-api';

export type SparePart = InventoryPart;

export interface PartFilterParams {
  search?: string;
  page?: number;
  limit?: number;
}

export interface SparePartListResponse {
  data: SparePart[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
