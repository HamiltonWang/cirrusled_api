import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, MoreThanOrEqual, Repository, FindOptionsWhere, Raw } from 'typeorm';
import { RawEvent } from './entities/raw-event.entity';
import { OutageEvent } from './entities/outage-event.entity';
import { CreateRawEventDto } from './dto/create-raw-event.dto';
import { QueryOutageDto } from './dto/query-outage.dto';

@Injectable()
export class OutageService {
  constructor(
    @InjectRepository(RawEvent)
    private readonly rawEventRepository: Repository<RawEvent>,
    @InjectRepository(OutageEvent)
    private readonly outageEventRepository: Repository<OutageEvent>,
  ) {}

  async createRawEvent(createRawEventDto: CreateRawEventDto): Promise<RawEvent> {
    const rawEvent = this.rawEventRepository.create({
      controllerId: createRawEventDto.controller_id,
      eventType: createRawEventDto.event_type,
      timestamp: createRawEventDto.timestamp,
    });
    return this.rawEventRepository.save(rawEvent);
  }

  async findOutages(query: QueryOutageDto): Promise<OutageEvent[]> {
    const where: FindOptionsWhere<OutageEvent> = {};

    if (query.controller_id) {
      where.controllerId = query.controller_id;
    }

    if (query.event_type) {
      where.eventType = query.event_type;
    }
    
    // Time Range Logic: Use SQL overlap logic (Start <= QueryEnd AND End >= QueryStart)
    if (query.start_time && query.end_time) {
        where.startTime = LessThanOrEqual(query.end_time);
        where.endTime = MoreThanOrEqual(query.start_time);
    } else if (query.start_time) {
        where.endTime = MoreThanOrEqual(query.start_time);
    } else if (query.end_time) {
        where.startTime = LessThanOrEqual(query.end_time);
    }

    return this.outageEventRepository.find({ where });
  }
}
