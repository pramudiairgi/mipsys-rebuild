import { Allow } from 'class-validator';

export class ApproveQuoteDto {
  @Allow()
  confirm?: boolean;
}
