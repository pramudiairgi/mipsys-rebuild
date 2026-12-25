import { Injectable, Inject, Logger } from '@nestjs/common';
import { inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../database/schema';
import { serviceRequests } from '../../database/schema';
import {
  SR_ACTIVE_STATUSES,
  SR_ALL_STATUSES,
  SR_SLA_CRITICAL_DAYS,
  SR_SLA_WARN_DAYS,
  computeSrAging,
  type SrStatus,
} from '../sr-aging';

export interface SrDashboardStats {
  total: number;
  pending: number;
  inService: number;
  awaitingParts: number;
  ready: number;
  closed: number;
  cancelled: number;
  attention: number;
  critical: number;
  byStatus: Record<SrStatus, number>;
  sla: { warnDays: number; criticalDays: number };
}

function emptyByStatus(): Record<SrStatus, number> {
  return Object.fromEntries(SR_ALL_STATUSES.map((status) => [status, 0])) as Record<
    SrStatus,
    number
  >;
}

@Injectable()
export class ServiceRequestStatsService {
  private readonly logger = new Logger(ServiceRequestStatsService.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>
  ) {}

  async getDashboardStats(): Promise<SrDashboardStats> {
    try {
      const rows = await this.db
        .select({
          statusService: serviceRequests.statusService,
          count: sql<number>`count(*)::int`,
        })
        .from(serviceRequests)
        .groupBy(serviceRequests.statusService);

      const byStatus = emptyByStatus();
      let total = 0;
      for (const row of rows) {
        const count = Number(row.count) || 0;
        total += count;
        const status = row.statusService ?? 'WAITING_CHECK';
        if (status in byStatus) byStatus[status as SrStatus] += count;
      }

      const activeRows = await this.db
        .select({
          statusService: serviceRequests.statusService,
          incomingDate: serviceRequests.incomingDate,
          checkDate: serviceRequests.checkDate,
          spDate: serviceRequests.spDate,
          approveDate: serviceRequests.approveDate,
          readyDate: serviceRequests.readyDate,
          closeDate: serviceRequests.closeDate,
          updatedAt: serviceRequests.updatedAt,
        })
        .from(serviceRequests)
        .where(inArray(serviceRequests.statusService, [...SR_ACTIVE_STATUSES]));

      let attention = 0;
      let critical = 0;
      const now = new Date();
      for (const row of activeRows) {
        const { slaLevel } = computeSrAging(row, now);
        if (slaLevel === 'warning') {
          attention += 1;
        } else if (slaLevel === 'critical') {
          attention += 1;
          critical += 1;
        }
      }

      return {
        total,
        pending:
          byStatus.WAITING_CHECK + byStatus.CHECK + byStatus.WAITING_APPROVE,
        inService: byStatus.SERVICE,
        awaitingParts: byStatus.AWAITING_PARTS,
        ready: byStatus.DONE,
        closed: byStatus.CLOSED,
        cancelled: byStatus.CANCEL,
        attention,
        critical,
        byStatus,
        sla: { warnDays: SR_SLA_WARN_DAYS, criticalDays: SR_SLA_CRITICAL_DAYS },
      };
    } catch (error) {
      this.logger.error('[GET_STATS_ERROR]', error);
      return {
        total: 0,
        pending: 0,
        inService: 0,
        awaitingParts: 0,
        ready: 0,
        closed: 0,
        cancelled: 0,
        attention: 0,
        critical: 0,
        byStatus: emptyByStatus(),
        sla: { warnDays: SR_SLA_WARN_DAYS, criticalDays: SR_SLA_CRITICAL_DAYS },
      };
    }
  }
}
