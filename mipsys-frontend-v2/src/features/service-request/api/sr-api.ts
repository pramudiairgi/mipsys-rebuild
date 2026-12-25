import { apiClient } from '@/src/lib/api-client';
import type {
  SrActivity,
  SrListParams,
  SrListResponse,
  SrStats,
} from '../types';

export type SrExportParams = Omit<SrListParams, 'page' | 'limit'>;

export const srApi = {
  getAll: (params: SrListParams = {}) =>
    apiClient
      .get<SrListResponse>('/service-request/dashboard', { params })
      .then((r) => r.data),

  getDetail: (ticketNumber: string) =>
    apiClient.get(`/service-request/${ticketNumber}`).then((r) => r.data),

  updateEntry: (ticketNumber: string, data: Record<string, unknown>) =>
    apiClient
      .patch(`/service-request/${ticketNumber}`, data)
      .then((r) => r.data),

  getDashboardStats: () =>
    apiClient
      .get<SrStats>('/service-request/stats')
      .then((r) => r.data),

  getTicketActivities: (ticketNumber: string, limit = 50) =>
    apiClient
      .get<SrActivity[]>(`/service-request/${ticketNumber}/activities`, {
        params: { limit },
      })
      .then((r) => r.data),

  getActivities: () =>
    apiClient.get('/service-request/activities').then((r) => r.data),

  create: (data: Record<string, unknown>) =>
    apiClient.post('/service-request/entry', data).then((r) => r.data),

  searchSpareParts: (query: string, srModel?: string) =>
    apiClient
      .get(`/inventory/parts/search`, { params: { q: query, srModel } })
      .then((r) => r.data),

  diagnose: (
    ticketNumber: string,
    data: {
      newStatus: string;
      problemDescription?: string;
      parts?: { sparePartId: number; quantity: number }[];
      performedBy?: number;
    },
  ) =>
    apiClient
      .post(`/service-request/${ticketNumber}/diagnose`, data)
      .then((r) => r.data),

  approveQuote: (
    ticketNumber: string,
    data: {
      performedBy?: number;
    },
  ) =>
    apiClient
      .post(`/service-request/${ticketNumber}/approve-quote`, data)
      .then((r) => r.data),

  saveQuote: (
    ticketNumber: string,
    data: {
      serviceFee: number;
      performedBy?: number;
    },
  ) =>
    apiClient
      .post(`/service-request/${ticketNumber}/save-quote`, data)
      .then((r) => r.data),

  closeTicket: (ticketNumber: string, data: { performedBy?: number }) =>
    apiClient
      .post(`/service-request/${ticketNumber}/close`, data)
      .then((r) => r.data),

  cancelQuote: (
    ticketNumber: string,
    data: {
      performedBy?: number;
    },
  ) =>
    apiClient
      .post(`/service-request/${ticketNumber}/cancel-quote`, data)
      .then((r) => r.data),

  retryAwaitingParts: (
    ticketNumber: string,
    data: {
      performedBy?: number;
    },
  ) =>
    apiClient
      .post(`/service-request/${ticketNumber}/retry-awaiting-parts`, data)
      .then((r) => r.data),

  exportXlsx: (params: SrExportParams = {}) =>
    apiClient
      .get('/service-request/export/xlsx', {
        params,
        responseType: 'blob',
      })
      .then((r) => r.data as Blob),

  createInvoice: async (ticketNumber: string) => {
    const invoice = await apiClient
      .post(`/finance/invoices/from-sr/${ticketNumber}`)
      .then((r) => r.data);
    return invoice;
  },
};
