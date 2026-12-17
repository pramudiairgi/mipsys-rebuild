import { apiClient } from '@/src/lib/api-client';
import type {
  PurchaseOrder,
  CreatePurchaseOrderDto,
  PoStatus,
  ReceivePoItem,
} from '../types';

export const poApi = {
  getAll: async (): Promise<PurchaseOrder[]> => {
    const response = await apiClient.get('/purchase-orders');
    return response.data;
  },

  getById: async (id: number): Promise<PurchaseOrder> => {
    const response = await apiClient.get(`/purchase-orders/${id}`);
    return response.data;
  },

  create: async (data: CreatePurchaseOrderDto) => {
    const response = await apiClient.post('/purchase-orders', data);
    return response.data;
  },

  update: async (id: number, data: CreatePurchaseOrderDto) => {
    const response = await apiClient.patch(`/purchase-orders/${id}`, data);
    return response.data;
  },

  updateStatus: async (id: number, status: PoStatus, performedBy?: number) => {
    const response = await apiClient.patch(`/purchase-orders/${id}/status`, {
      status,
      performedBy,
    });
    return response.data;
  },

  receivePO: async (
    id: number,
    items: ReceivePoItem[],
    performedBy?: number,
  ) => {
    const response = await apiClient.patch(`/purchase-orders/${id}/receive`, {
      items,
      performedBy,
    });
    return response.data;
  },
};
