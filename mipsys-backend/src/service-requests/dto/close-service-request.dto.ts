import { Allow } from 'class-validator';

export class CloseServiceRequestDto {
  @Allow()
  confirm?: boolean;
}
