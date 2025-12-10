import { IsEnum, IsOptional, IsString, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { EventType } from '../entities/raw-event.entity';

export class QueryOutageDto {
  @IsOptional()
  @IsString()
  controller_id?: string;

  @IsOptional()
  @IsEnum(EventType)
  event_type?: EventType;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  start_time?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  end_time?: number;
}
