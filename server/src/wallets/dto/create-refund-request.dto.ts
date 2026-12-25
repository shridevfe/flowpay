import { IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateRefundRequestDto {
  @IsString()
  transferReferenceId: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  @MaxLength(80)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customReason?: string;
}
