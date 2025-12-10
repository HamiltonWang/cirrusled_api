import { IsEnum, IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { EventType } from '../entities/raw-event.entity';

export class CreateRawEventDto {
  @IsString()
  @IsNotEmpty()
  controller_id: string;

  @IsEnum(EventType)
  @IsNotEmpty()
  event_type: EventType;

  @IsNumber()
  @IsNotEmpty()
  timestamp: number;
}
