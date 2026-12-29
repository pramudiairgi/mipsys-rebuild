import { IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class SaveQuoteDto {
  @ApiProperty({ example: 150000, description: 'Biaya jasa' })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  serviceFee!: number;
}
