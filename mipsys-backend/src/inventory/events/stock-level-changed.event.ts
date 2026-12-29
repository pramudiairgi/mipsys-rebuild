export interface StockLevelChangedEvent {
  sparePartId: number;
  newStock: number;
  performedBy?: number | null;
  srTicketNumber?: string;
}
