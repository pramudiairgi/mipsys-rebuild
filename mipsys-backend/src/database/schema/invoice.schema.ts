import {
  pgTable,
  varchar,
  numeric,
  integer,
  timestamp,
  date,
  text,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { serviceRequests, staff } from './service-request.schema';
import { invoiceStatusEnum, paymentMethodEnum } from './enums';

export const invoices = pgTable(
  'invoices',
  {
    id: integer('id').generatedAlwaysAsIdentity().primaryKey(),
    invoiceNumber: varchar('invoice_number', { length: 100 })
      .unique()
      .notNull(),
    ticketNumber: varchar('ticket_number', { length: 100 }).notNull(),
    serviceRequestId: integer('service_request_id').references(
      () => serviceRequests.id
    ),
    clientName: varchar('client_name', { length: 255 }).notNull(),
    serviceFee: numeric('service_fee', {
      precision: 12,
      scale: 2,
      mode: 'number',
    }).default(0),
    partFee: numeric('part_fee', {
      precision: 12,
      scale: 2,
      mode: 'number',
    }).default(0),
    ppn: numeric('ppn', { precision: 12, scale: 2, mode: 'number' }).default(0),
    total: numeric('total', {
      precision: 12,
      scale: 2,
      mode: 'number',
    }).notNull(),
    status: invoiceStatusEnum('status').default('UNPAID'),
    paymentMethod: paymentMethodEnum('payment_method'),
    invoiceDate: date('invoice_date').notNull(),
    paidDate: date('paid_date'),
    notes: text('notes'),
    ppnRate: numeric('ppn_rate', {
      precision: 5,
      scale: 2,
      mode: 'number',
    }).default(11),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .$onUpdate(() => sql`now()`),
    createdBy: integer('created_by').references(() => staff.id),
    updatedBy: integer('updated_by').references(() => staff.id),
    deletedAt: timestamp('deleted_at', { mode: 'date' }),
    deletedBy: integer('deleted_by').references(() => staff.id),
  },
  (table) => ({
    ticketIdx: index('inv_ticket_idx').on(table.ticketNumber),
    statusIdx: index('inv_status_idx').on(table.status),
    paidDateIdx: index('inv_paid_date_idx').on(table.paidDate),
    statusPaidIdx: index('inv_status_paid_idx').on(
      table.status,
      table.paidDate
    ),
    ticketUnique: uniqueIndex('inv_ticket_unique').on(table.ticketNumber),
    activeSrUnique: uniqueIndex('inv_sr_unique').on(table.serviceRequestId),
    amountsNonNeg: check(
      'chk_inv_amounts_nonneg',
      sql`${table.serviceFee} >= 0 AND ${table.partFee} >= 0 AND ${table.ppn} >= 0 AND ${table.total} >= 0`
    ),
  })
);
