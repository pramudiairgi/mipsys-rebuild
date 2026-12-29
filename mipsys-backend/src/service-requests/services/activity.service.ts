import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../database/schema';
import { serviceLogs, serviceRequests, staff } from '../../database/schema';
import { DrizzleTx } from '../../database/types';

@Injectable()
export class ServiceRequestActivityService {
  private readonly logger = new Logger(ServiceRequestActivityService.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>
  ) {}

  async getActivities() {
    try {
      const logs = await this.db
        .select({
          id: serviceLogs.id,
          action: serviceLogs.action,
          description: serviceLogs.description,
          createdAt: serviceLogs.createdAt,
          performedBy: serviceLogs.performedBy,
          staffName: staff.name,
          staffRole: staff.role,
        })
        .from(serviceLogs)
        .leftJoin(staff, eq(serviceLogs.performedBy, staff.id))
        .limit(10)
        .orderBy(desc(serviceLogs.createdAt));

      return logs.map((log) => ({
        time: log.createdAt
          ? new Date(log.createdAt).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '',
        user:
          log.staffName ??
          (log.performedBy ? `Staff #${log.performedBy}` : 'Sistem'),
        staffName: log.staffName,
        staffRole: log.staffRole,
        performedBy: log.performedBy,
        task: log.description || log.action,
        status:
          log.action?.includes('DONE') || log.action?.includes('COMPLETED')
            ? 'DONE'
            : log.action?.includes('SERVICE')
              ? 'SERVICE'
              : 'PENDING',
      }));
    } catch (error) {
      this.logger.error('[GET_ACTIVITIES_ERROR]', error);
      return [];
    }
  }

  async getActivitiesByTicket(ticketNumber: string, limit = 50) {
    const sr = await this.db.query.serviceRequests.findFirst({
      where: eq(serviceRequests.ticketNumber, ticketNumber),
      columns: { id: true },
    });
    if (!sr) {
      throw new NotFoundException(`Tiket ${ticketNumber} tidak ditemukan.`);
    }

    const safeLimit = Math.min(Math.max(Math.floor(limit) || 50, 1), 200);
    const logs = await this.db
      .select({
        id: serviceLogs.id,
        action: serviceLogs.action,
        description: serviceLogs.description,
        createdAt: serviceLogs.createdAt,
        performedBy: serviceLogs.performedBy,
        staffName: staff.name,
        staffRole: staff.role,
      })
      .from(serviceLogs)
      .leftJoin(staff, eq(serviceLogs.performedBy, staff.id))
      .where(eq(serviceLogs.serviceRequestId, sr.id))
      .orderBy(desc(serviceLogs.createdAt), desc(serviceLogs.id))
      .limit(safeLimit);

    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      description: log.description,
      createdAt: log.createdAt ? new Date(log.createdAt).toISOString() : null,
      performedBy: log.performedBy,
      staffName: log.staffName,
      staffRole: log.staffRole,
    }));
  }

  async addActivity(
    tx: DrizzleTx,
    serviceRequestId: number,
    action: string,
    description: string,
    performedBy: number | null
  ) {
    await tx.insert(serviceLogs).values({
      serviceRequestId,
      action,
      description,
      performedBy: performedBy ?? null,
    });
  }
}
