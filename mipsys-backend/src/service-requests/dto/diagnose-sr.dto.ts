import {
  IsString,
  IsInt,
  IsArray,
  ValidateNested,
  IsOptional,
  Min,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';

export const SR_DIAGNOSABLE_STATUSES = [
  'CHECK',
  'WAITING_APPROVE',
  'SERVICE',
  'DONE',
] as const;
export type SrDiagnosableStatus = (typeof SR_DIAGNOSABLE_STATUSES)[number];

export class DiagnosePartDto {
  @IsInt()
  sparePartId!: number;

  @IsInt()
  @Min(1)
  quantity!: number;
}

export class DiagnoseSrDto {
  @IsIn(SR_DIAGNOSABLE_STATUSES, {
    message: `Status tujuan harus salah satu dari: ${SR_DIAGNOSABLE_STATUSES.join(', ')}`,
  })
  newStatus!: SrDiagnosableStatus;

  @IsString()
  @IsOptional()
  problemDescription?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosePartDto)
  @IsOptional()
  parts?: DiagnosePartDto[];
}
