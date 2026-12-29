import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsNumber,
  IsBoolean,
  IsArray,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSparePartDto {
  @ApiProperty({ example: 'SP-HD-001', description: 'Kode part' })
  @IsString()
  @IsNotEmpty({ message: 'Part Code wajib diisi' })
  partCode!: string;

  @ApiProperty({
    example: 'Head Printer Epson L3210',
    description: 'Nama sparepart',
  })
  @IsString()
  @IsNotEmpty({ message: 'Nama sparepart wajib diisi' })
  partName!: string;

  @ApiProperty({ example: 'Epson L3210', description: 'Model mesin' })
  @IsString()
  @IsNotEmpty({ message: 'Model mesin wajib diisi' })
  modelName!: string;

  @ApiPropertyOptional({ example: 'B2', description: 'Blok lokasi' })
  @IsString()
  @IsOptional()
  block?: string;

  @ApiPropertyOptional({ example: 12, description: 'Stok' })
  @IsInt({ message: 'Stok harus berupa angka bulat' })
  @Min(0)
  @IsOptional()
  stock: number = 0;

  @ApiPropertyOptional({
    example: 5,
    description: 'Ambang stok menipis. Kosongkan untuk memakai default global.',
  })
  @IsInt({ message: 'Min stok harus berupa angka bulat' })
  @Min(0)
  @IsOptional()
  minStock?: number;

  @ApiPropertyOptional({
    example: 5,
    description: 'Qty reorder saat auto-PO. Null untuk memakai default global.',
  })
  @IsInt({ message: 'Qty reorder harus berupa angka bulat' })
  @Min(1)
  @IsOptional()
  reorderQty?: number | null;

  @ApiPropertyOptional({
    example: 1,
    description: 'ID supplier utama untuk part ini',
  })
  @IsInt({ message: 'Supplier ID harus berupa angka bulat' })
  @Min(1)
  @IsOptional()
  preferredSupplierId?: number | null;

  @ApiProperty({ example: 150000, description: 'Harga satuan IDR' })
  @IsNumber({}, { message: 'Harga harus berupa angka' })
  @Min(0)
  @Type(() => Number)
  price!: number;

  @ApiPropertyOptional({
    example: [1],
    description: 'ID model yang kompatibel (wajib jika tidak universal)',
  })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @IsOptional()
  compatibleModelIds?: number[];

  @ApiPropertyOptional({
    example: false,
    description: 'True jika part universal lintas model',
  })
  @IsBoolean()
  @IsOptional()
  isUniversal?: boolean;
}
