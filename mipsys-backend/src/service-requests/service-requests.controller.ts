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
import { CloseServiceRequestDto } from './dto/close-service-request.dto';
import { CurrentStaffId } from '../auth/current-staff-id.decorator';
import { Roles } from '../auth/roles.decorator';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { getBusinessDate } from '../common/utils/business-date';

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
    const date = getBusinessDate();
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
      staffId ?? null
    );
  }

  @Patch(':ticketNumber')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('ticketNumber') ticketNumber: string,
    @Body() updateDto: UpdateServiceRequestDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return await this.serviceRequestService.updateEntry(
      ticketNumber,
      updateDto,
      staffId
    );
  }

  @Post(':ticketNumber/diagnose')
  @Roles('TECHNICIAN')
  @HttpCode(HttpStatus.OK)
  async diagnose(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: DiagnoseSrDto,
    @CurrentStaffId() staffId: number | null
  ) {
    // Actor selalu dari JWT (server-authoritative).
    return this.serviceRequestService.diagnose(ticketNumber, dto, staffId);
  }

  @Post(':ticketNumber/save-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async saveQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() dto: SaveQuoteDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return this.serviceRequestService.saveQuote(ticketNumber, dto, staffId);
  }

  @Post(':ticketNumber/cancel-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async cancelQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() _dto: CancelQuoteDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return this.serviceRequestService.cancelQuote(ticketNumber, staffId);
  }

  @Post(':ticketNumber/retry-awaiting-parts')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async retryAwaitingParts(
    @Param('ticketNumber') ticketNumber: string,
    @Body() _dto: CancelQuoteDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return this.serviceRequestService.retryAwaitingParts(ticketNumber, staffId);
  }

  @Post(':ticketNumber/close')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async closeTicket(
    @Param('ticketNumber') ticketNumber: string,
    @Body() _dto: CloseServiceRequestDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return this.serviceRequestService.closeTicket(ticketNumber, staffId);
  }

  @Post(':ticketNumber/approve-quote')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async approveQuote(
    @Param('ticketNumber') ticketNumber: string,
    @Body() _dto: ApproveQuoteDto,
    @CurrentStaffId() staffId: number | null
  ) {
    return this.serviceRequestService.approveQuote(ticketNumber, staffId);
  }
}
