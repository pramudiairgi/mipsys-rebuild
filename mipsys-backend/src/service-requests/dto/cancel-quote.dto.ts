import { Allow } from 'class-validator';

export class CancelQuoteDto {
  @Allow()
  confirm?: boolean;
}
