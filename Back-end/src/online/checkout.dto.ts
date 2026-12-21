import {
  IsUUID,
  IsString,
  IsObject,
  Matches,
  MaxLength,
  MinLength,
  IsOptional,
  IsEmail,
  IsInt,
  Min,
} from 'class-validator';
import { QuoteCommandeDto } from '../commande/dto/quote-commande.dto';
import type { Destination } from './moto';
export class DeliveryQuoteDto extends QuoteCommandeDto {
  @IsObject() destination: Destination;
}
export class AccessDto {
  @IsUUID('4') requestId: string;
  @IsOptional() @Matches(/^[a-zA-Z0-9_-]{43}$/) actionKey?: string;
}
export class PayDto extends AccessDto {
  @Matches(/^6\d{8}$/) payer: string;
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @Matches(/^6\d{8}$/) phone: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @Matches(/^[a-zA-Z0-9_-]{43}$/) guestAccessKey?: string;
  @IsString() @MaxLength(95000) quoteToken: string;
  @IsInt() @Min(1) totalXaf: number;
}
export class RetryDto extends AccessDto {
  @IsUUID('4') attemptId: string;
  @Matches(/^6\d{8}$/) payer: string;
}
