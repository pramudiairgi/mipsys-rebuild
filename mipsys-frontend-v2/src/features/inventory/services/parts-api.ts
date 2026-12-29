import { apiClient } from '@/src/lib/api-client';
import { PartFilterParams, SparePartListResponse } from '../types';

export const partsApi = {
  getAllParts: async (
    params: PartFilterParams,
  ): Promise<SparePartListResponse> => {
    const response = await apiClient.get('/spare-parts', { params });
    return response.data as SparePartListResponse;
  },

  addStock: async (id: number, quantity: number) => {
    const response = await apiClient.patch(`/spare-parts/${id}/add-stock`, {
      quantity,
    });
    return response.data;
  },

  reduceStock: async (id: number, quantity: number) => {
    const response = await apiClient.patch(`/spare-parts/${id}/reduce-stock`, {
      quantity,
    });
    return response.data;
  },
};
