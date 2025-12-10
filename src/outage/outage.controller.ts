import { Controller, Post, Body, Get, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { OutageService } from './outage.service';
import { CreateRawEventDto } from './dto/create-raw-event.dto';
import { QueryOutageDto } from './dto/query-outage.dto';

@Controller('outages')
export class OutageController {
  constructor(private readonly outageService: OutageService) {}

  /**
   * Ingests a raw outage event.
   * @param createRawEventDto The raw event data.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createRawEventDto: CreateRawEventDto) {
    return this.outageService.createRawEvent(createRawEventDto);
  }

  /**
   * Queries for aggregated outage events.
   * @param query The query parameters.
   */
  @Get()
  findAll(@Query() query: QueryOutageDto) {
    return this.outageService.findOutages(query);
  }
}
