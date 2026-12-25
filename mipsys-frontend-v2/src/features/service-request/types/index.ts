export type ServiceStatus =
  | 'WAITING_CHECK'
  | 'CHECK'
  | 'WAITING_APPROVE'
  | 'AWAITING_PARTS'
  | 'SERVICE'
  | 'DONE'
  | 'CANCEL'
  | 'CLOSED';

export type ServiceType = 'WARRANTY' | 'NON_WARRANTY';
export type CustomerType = 'PERSONAL' | 'CORPORATE' | 'CONTRACT';
export type SrSlaLevel = 'warning' | 'critical' | null;

export interface ServiceRequest {
  id: string;
  ticketNumber: string;
  customerName: string;
  phone: string;
  address: string;
  customerPhone?: string;
  customerAddress?: string;
  modelName: string;
  serialNumber: string;
  problemDescription: string;
  serviceType: ServiceType;
  customerType: CustomerType;
  statusService: ServiceStatus;
  statusSystem?: string;
  incomingDate?: string;
  serviceFee?: string;
  partFee?: string;
  remarksHistory?: string;
  parts?: Array<{ partName: string; quantity: number; unitPrice: string }>;
  createdAt: string;
  updatedAt: string;
}

// Untuk keperluan update (Partial agar tidak wajib semua field)
export type UpdateSRPayload = Partial<
  Omit<ServiceRequest, 'id' | 'ticketNumber' | 'createdAt'>
>;

export interface SrListItem {
  id: number;
  ticketNumber: string;
  statusService: ServiceStatus;
  statusSystem?: string | null;
  incomingDate: string;
  customerName: string | null;
  customerPhone?: string | null;
  modelName: string | null;
  serialNumber: string | null;
  serviceType: ServiceType;
  ageDays: number | null;
  statusAgeDays: number | null;
  slaLevel: SrSlaLevel;
}

export interface SrListResponse {
  data: SrListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface SrStats {
  total: number;
  pending: number;
  inService: number;
  awaitingParts: number;
  ready: number;
  closed: number;
  cancelled: number;
  attention: number;
  critical: number;
  byStatus: Record<ServiceStatus, number>;
  sla: { warnDays: number; criticalDays: number };
}

export interface SrActivity {
  id: number;
  action: string;
  description: string | null;
  createdAt: string | null;
  performedBy?: number | null;
  staffName: string | null;
  staffRole: string | null;
}

export interface SrListParams {
  search?: string;
  page?: number;
  limit?: number;
  status?: string;
  serviceType?: string;
  startDate?: string;
  endDate?: string;
  attention?: boolean;
}
