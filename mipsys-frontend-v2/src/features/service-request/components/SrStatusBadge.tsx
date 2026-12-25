'use client';

import { Badge } from '@/src/components/ui/badge';
import { cn } from '@/src/lib/utils';
import {
  getSrStatusBadgeClass,
  getSrStatusLabel,
} from '../utils/sr-status';

interface SrStatusBadgeProps {
  status: string;
  className?: string;
}

export function SrStatusBadge({ status, className }: SrStatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-black uppercase tracking-wide',
        getSrStatusBadgeClass(status),
        className,
      )}
    >
      {getSrStatusLabel(status)}
    </Badge>
  );
}
