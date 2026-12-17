import { Badge } from '@/src/components/ui/badge';
import {
  PO_STATUS_LABEL,
  type PoStatus,
} from '@/src/features/part-order/types';

const VARIANT: Record<
  PoStatus,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  DRAFT: 'secondary',
  REQUESTED: 'outline',
  APPROVED: 'outline',
  ORDERED: 'outline',
  SHIPPED: 'outline',
  PARTIALLY_RECEIVED: 'outline',
  RECEIVED: 'default',
  CANCELLED: 'destructive',
};

export function POStatusBadge({ status }: { status: PoStatus }) {
  return <Badge variant={VARIANT[status]}>{PO_STATUS_LABEL[status]}</Badge>;
}
