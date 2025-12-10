import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { RawEvent } from './entities/raw-event.entity';
import { OutageEvent } from './entities/outage-event.entity';
import { LessThanOrEqual, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';

@Injectable()
export class OutageScheduler {
  private readonly logger = new Logger(OutageScheduler.name);
  private readonly anHour = 60 * 60 * 1000;
  private readonly outageThreshold = 60 * 60; // 60 minutes in seconds

  constructor(
    @InjectRepository(RawEvent)
    private readonly rawEventRepository: Repository<RawEvent>,
    @InjectRepository(OutageEvent)
    private readonly outageEventRepository: Repository<OutageEvent>,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron() {
    this.logger.debug('Running outage aggregation job');

    // 1. Fetch raw events from the last 24 hours.
    // This window can be adjusted based on expected event arrival delay.
    const twentyFourHoursAgo = new Date(Date.now() - 24 * this.anHour);
    const rawEvents = await this.rawEventRepository.find({
      where: { createdAt: MoreThan(twentyFourHoursAgo) },
      order: { timestamp: 'ASC' },
    });

    if (rawEvents.length === 0) {
      this.logger.debug('No new raw events to process.');
      return;
    }

    // 2. Group them by controller_id and event_type.
    const groupedEvents = rawEvents.reduce((acc, event) => {
      const key = `${event.controllerId}-${event.eventType}`;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(event);
      return acc;
    }, {} as Record<string, RawEvent[]>);

    // 3. Iterate through each group and aggregate.
    for (const key in groupedEvents) {
      const events = groupedEvents[key];
      // Timestamps are already sorted from the initial query.

      let currentOutage: OutageEvent | null = null;

      for (const event of events) {
        if (!currentOutage) {
          // Start of a new potential outage event
          currentOutage = new OutageEvent();
          currentOutage.controllerId = event.controllerId;
          currentOutage.eventType = event.eventType;
          currentOutage.startTime = event.timestamp;
          currentOutage.endTime = event.timestamp;
        } else {
          // 4. If the gap is <= 60 minutes, merge them.
          if (event.timestamp - currentOutage.endTime <= this.outageThreshold) {
            currentOutage.endTime = event.timestamp;
          } else {
            // Gap is > 60 minutes, so the previous outage is complete.
            await this.upsertOutageEvent(currentOutage);

            // Start a new outage event.
            currentOutage = new OutageEvent();
            currentOutage.controllerId = event.controllerId;
            currentOutage.eventType = event.eventType;
            currentOutage.startTime = event.timestamp;
            currentOutage.endTime = event.timestamp;
          }
        }
      }

      // Don't forget to save the last outage event in the loop.
      if (currentOutage) {
        await this.upsertOutageEvent(currentOutage);
      }
    }
  }

  /**
   * Upserts an outage event using a robust merging strategy within a transaction.
   * It finds all existing events that overlap or are adjacent to the new event,
   * merges them into a single event, deletes the old ones, and inserts the new one.
   * This correctly handles all out-of-order and late-arriving event scenarios.
   * @param outage The newly calculated outage event to upsert.
   */
  private async upsertOutageEvent(outage: OutageEvent) {
    const queryRunner =
      this.outageEventRepository.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Find all existing events for this controller/type that overlap
      // or are adjacent (within the 60-minute threshold) to the new outage event.
      const eventsToMerge = await queryRunner.manager.find(OutageEvent, {
        where: {
          controllerId: outage.controllerId,
          eventType: outage.eventType,
          // Existing event starts before or within 60 mins of our new event's end
          startTime: LessThanOrEqual(outage.endTime + this.outageThreshold),
          // Existing event ends after or within 60 mins of our new event's start
          endTime: MoreThanOrEqual(outage.startTime - this.outageThreshold),
        },
      });

      let mergedStartTime = outage.startTime;
      let mergedEndTime = outage.endTime;

      // If we found events to merge with, combine their time ranges.
      if (eventsToMerge.length > 0) {
        for (const event of eventsToMerge) {
          mergedStartTime = Math.min(mergedStartTime, event.startTime);
          mergedEndTime = Math.max(mergedEndTime, event.endTime);
        }

        // Remove the old events that have now been merged.
        const idsToDelete = eventsToMerge.map((e) => e.id);
        await queryRunner.manager.delete(OutageEvent, idsToDelete);
      }

      // Create and save the new, fully merged outage event.
      const newMergedEvent = this.outageEventRepository.create({
        controllerId: outage.controllerId,
        eventType: outage.eventType,
        startTime: mergedStartTime,
        endTime: mergedEndTime,
      });

      await queryRunner.manager.save(newMergedEvent);

      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Failed to upsert outage event', err.stack);
      throw err; // Re-throw the error to be handled by NestJS
    } finally {
      await queryRunner.release();
    }
  }
}