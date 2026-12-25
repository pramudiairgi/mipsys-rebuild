import {
  Controller,
  Post,
  Patch,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Get,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ServiceRequestService } from './service-requests.service';
import { CreateServiceRequestDto } from './dto/create-service-request.dto';
import { UpdateServiceRequestDto } from './dto/update-service-request.dto';
import { DiagnoseSrDto } from './dto/diagnose-sr.dto';
import { ApproveQuoteDto } from './dto/approve-quote.dto';
import { SaveQuoteDto } from './dto/save-quote.dto';
import { CancelQuoteDto } from './dto/cancel-quote.dto';
import { CurrentStaffId } from '../auth/current-staff-id.decorator';
import { Roles } from '../auth/roles.decorator';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';

@ApiTags('Service Requests')
@ApiBearerAuth('access-token')
@Controller('service-request')
export class ServiceRequestsController {
  constructor(private readonly serviceRequestService: ServiceRequestService) {}

  private parseNumber(value: string | undefined, fallback: number): number {
    if (value === undefined) return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
  }

  private parseBoolean(value: string | undefined): boolean | undefined {
    if (value === undefined) return undefined;
    return value === 'true' || value === '1';
  }

  @Get('dashboard')
  @Roles('ADMIN', 'TECHNICIAN')
  async findAll(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('serviceType') serviceType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('attention') attention?: string
  ) {
    return await this.serviceRequestService.findAll({
      search,
      page: this.parseNumber(page, 1),
      limit: this.parseNumber(limit, 10),
      status,
      serviceType,
      startDate,
      endDate,
      attention: this.parseBoolean(attention),
    });
  }

  @Get('export/xlsx')
  @Roles('ADMIN')
  async exportXlsx(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('serviceType') serviceType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('attention') attention?: string,
    @Res() res?: Response
  ) {
    const buffer = await this.serviceRequestService.exportXlsx({
      search,
      status,
      serviceType,
      startDate,
      endDate,
      attention: this.parseBoolean(attention),
    });
    const date = new Date().toISOString().slice(0, 10);
    res!.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="summary-report-${date}.xlsx"`,
    });
    res!.end(buffer);
  }

  @Get('activities')
  @Roles('ADMIN', 'TECHNICIAN')
  async getActivities() {
    return await this.serviceRequestService.getActivities();
  }

  @Get(':ticketNumber/activities')
  @Roles('ADMIN', 'TECHNICIAN')
  async getTicketActivities(
    @Param('ticketNumber') ticketNumber: string,
    @Query('limit') limit?: string
  ) {
    return await this.serviceRequestService.getTicketActivities(
      ticketNumber,
      limit !== undefined ? this.parseNumber(limit, 50) : undefined
    );
  }

  @Get('stats')
  @Roles('ADMIN', 'TECHNICIAN')
  async getStats() {
    return await this.serviceRequestService.getDashboardStats();
  }

  @Get(':id')
  @Roles('ADMIN', 'TECHNICIAN')
  async getDetail(@Param('id') id: string) {
    return await this.serviceRequestService.findOne(id);
  }

  @Post('entry')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createDto: CreateServiceRequestDto,
    @CurrentStaffId() staffId: number | null
  ) {
    // adminId selalu dari JWT (server-authoritative); superadmin tanpa
    // staff tercatat sebagai null (kolom admin_id nullable).
    return await this.serviceRequestService.createEntry(
      createDto,
      staffId ?? null,
    );
  }

  @Patch(':ticketNumber')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('ticketNumber') ticketNumber: string,
    @Body() updateDto: UpdateServiceRequestDto
  ) {
    return await this.serviceRequestService.updateEntry(
      ticketNumber,
      updateDto as any
    );
  }

  @Post(':ticketNumber/diagnose')
  @Roles('TECHNICIAN')
  @HttpCode(HttpStatus.OK)
  async diagnose(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: DiagnoseSrDto,
    @CurrentStaffId() staffId: number | null,
  ) {
    // Actor selalu dari JWT (server-authoritative). Nilai dari client
    // diabaikan agar tidak bisa spoofing / melanggar FK staff(id).
    dto.performedBy = staffId ?? undefined;
    return this.serviceRequestService.diagnose(ticketNumber, dto);
  }

  @Post(':ticketNumber/save-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async saveQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: SaveQuoteDto,
    @CurrentStaffId() staffId: number | null,
  ) {
    (dto as any).performedBy = staffId ?? undefined;
    return this.serviceRequestService.saveQuote(ticketNumber, dto);
  }

  @Post(':ticketNumber/cancel-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async cancelQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: CancelQuoteDto,
    @CurrentStaffId() staffId: number | null,
  ) {
    dto.performedBy = staffId ?? undefined;
    return this.serviceRequestService.cancelQuote(ticketNumber, dto);
  }

  @Post(':ticketNumber/retry-awaiting-parts')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async retryAwaitingParts(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: CancelQuoteDto,
    @CurrentStaffId() staffId: number | null,
  ) {
    dto.performedBy = staffId ?? undefined;
    return this.serviceRequestService.retryAwaitingParts(ticketNumber, dto);
  }

  @Post(':ticketNumber/close')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async closeTicket(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: { performedBy?: number },
    @CurrentStaffId() staffId: number | null,
  ) {
    dto.performedBy = staffId ?? undefined;
    return this.serviceRequestService.closeTicket(ticketNumber, dto);
  }

  @Post(':ticketNumber/approve-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async approveQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: ApproveQuoteDto,
    @CurrentStaffId() staffId: number | null,
  ) {
    (dto as any).performedBy = staffId ?? undefined;
    return this.serviceRequestService.approveQuote(ticketNumber, dto);
  }
}
