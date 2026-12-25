'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { srApi } from '../api/sr-api';
import type { SrActivity } from '../types';
import { extractApiError } from '@/src/lib/api-error';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Separator } from '@/src/components/ui/separator';
import { Skeleton } from '@/src/components/ui/skeleton';
import { formatSrDateTime } from '../utils/sr-status';

const ACTION_LABEL: Record<string, string> = {
  TICKET_CREATED: 'Tiket dibuat',
  TICKET_UPDATED: 'Tiket diperbarui',
  DIAGNOSIS_UPDATED: 'Diagnosa diperbarui',
  QUOTE_SAVED: 'Penawaran disimpan',
  QUOTE_REJECTED: 'Penawaran ditolak',
  QUOTE_APPROVED: 'Penawaran disetujui',
  SR_STOCK_RETRY: 'Cek ulang stok',
  SR_CLOSE: 'Tiket ditutup',
};

function getActionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/_/g, ' ');
}

interface SrActivityLogProps {
  ticketNumber: string;
  refreshKey?: number;
}

export function SrActivityLog({
  ticketNumber,
  refreshKey = 0,
}: SrActivityLogProps) {
  const [activities, setActivities] = useState<SrActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchActivities = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const result = await srApi.getTicketActivities(ticketNumber);
      setActivities(Array.isArray(result) ? result : []);
    } catch (error) {
      setErrorMsg(extractApiError(error, 'Gagal memuat riwayat aktivitas'));
      setActivities([]);
    } finally {
      setIsLoading(false);
    }
  }, [ticketNumber]);

  useEffect(() => {
    void refreshKey;
    const timer = setTimeout(() => {
      void fetchActivities();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchActivities, refreshKey]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em]">
          <Activity size={14} aria-hidden="true" /> Riwayat Aktivitas
        </CardTitle>
        <CardDescription>Audit trail perubahan tiket ini</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="space-y-2 py-4 text-center">
            <p className="text-xs text-[var(--destructive)]">{errorMsg}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchActivities()}
              className="gap-2"
            >
              <RefreshCw size={12} aria-hidden="true" /> Coba Lagi
            </Button>
          </div>
        ) : activities.length === 0 ? (
          <p className="py-2 text-xs italic text-[var(--muted-foreground)]">
            Belum ada aktivitas tercatat untuk tiket ini.
          </p>
        ) : (
          <div className="max-h-[420px] overflow-y-auto pr-1">
            {activities.map((activity, idx) => (
              <div key={activity.id}>
                {idx > 0 && <Separator className="my-3" />}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-bold text-[var(--foreground)]">
                      {getActionLabel(activity.action)}
                    </p>
                    <span className="whitespace-nowrap font-mono text-[9px] text-[var(--muted-foreground)]">
                      {formatSrDateTime(activity.createdAt)}
                    </span>
                  </div>
                  {activity.description && (
                    <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                      {activity.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[9px] font-bold">
                      {activity.staffName ?? 'Sistem'}
                    </Badge>
                    {activity.staffRole && (
                      <Badge
                        variant="secondary"
                        className="text-[9px] font-bold uppercase"
                      >
                        {activity.staffRole}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
