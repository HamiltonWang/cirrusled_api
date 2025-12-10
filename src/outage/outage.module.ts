import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutageController } from './outage.controller';
import { OutageService } from './outage.service';
import { OutageScheduler } from './outage.scheduler';
import { RawEvent } from './entities/raw-event.entity';
import { OutageEvent } from './entities/outage-event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([RawEvent, OutageEvent])],
  controllers: [OutageController],
  providers: [OutageService, OutageScheduler],
})
export class OutageModule {}
