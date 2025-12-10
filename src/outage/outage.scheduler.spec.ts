import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OutageScheduler } from './outage.scheduler';
import { RawEvent, EventType } from './entities/raw-event.entity';
import { OutageEvent } from './entities/outage-event.entity';
import { Repository } from 'typeorm';

// Mock TypeORM repository
type MockRepository<T = any> = Partial<Record<keyof Repository<T>, jest.Mock>>;
const createMockRepository = <T = any>(): MockRepository<T> => ({
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((entity) => entity), // Return the entity passed to it
  delete: jest.fn(),
  manager: {
    connection: {
      createQueryRunner: jest.fn().mockReturnValue({
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        manager: {
          find: jest.fn(),
          save: jest.fn(),
          delete: jest.fn(),
          create: jest.fn((entity) => entity),
        },
      }),
    },
  } as any,
});

describe('OutageScheduler', () => {
  let scheduler: OutageScheduler;
  let rawEventRepository: MockRepository<RawEvent>;
  let outageEventRepository: MockRepository<OutageEvent>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutageScheduler,
        {
          provide: getRepositoryToken(RawEvent),
          useValue: createMockRepository(),
        },
        {
          provide: getRepositoryToken(OutageEvent),
          useValue: createMockRepository(),
        },
      ],
    }).compile();

    scheduler = module.get<OutageScheduler>(OutageScheduler);
    rawEventRepository = module.get(getRepositoryToken(RawEvent));
    outageEventRepository = module.get(getRepositoryToken(OutageEvent));
  });

  it('should be defined', () => {
    expect(scheduler).toBeDefined();
  });

  describe('handleCron', () => {
    it('should do nothing if no raw events are found', async () => {
      rawEventRepository.find.mockResolvedValue([]);
      await scheduler.handleCron();
      expect(outageEventRepository.manager.connection.createQueryRunner).not.toHaveBeenCalled();
    });

    it('should group continuous events into a single outage', async () => {
      const controllerId = 'CTRL-001';
      const eventType = EventType.LED_OUTAGE;
      const baseTime = 1700000000; // A base timestamp

      const rawEvents: Partial<RawEvent>[] = [
        { controllerId, eventType, timestamp: baseTime }, // 10:00
        { controllerId, eventType, timestamp: baseTime + 600 }, // 10:10
        { controllerId, eventType, timestamp: baseTime + 1200 }, // 10:20
      ];

      rawEventRepository.find.mockResolvedValue(rawEvents);
      
      const queryRunner = outageEventRepository.manager.connection.createQueryRunner();
      queryRunner.manager.find.mockResolvedValue([]); // No existing events

      await scheduler.handleCron();
      
      expect(queryRunner.manager.save).toHaveBeenCalledTimes(1);
      expect(queryRunner.manager.save).toHaveBeenCalledWith({
        controllerId,
        eventType,
        startTime: baseTime,
        endTime: baseTime + 1200,
      });
    });

    it('should split events into two outages when gap is > 60 minutes', async () => {
        const controllerId = 'CTRL-002';
        const eventType = EventType.TEMPERATURE_OUTAGE;
        const baseTime = 1700000000; // 10:00
  
        const rawEvents: Partial<RawEvent>[] = [
          { controllerId, eventType, timestamp: baseTime },         // 10:00
          { controllerId, eventType, timestamp: baseTime + 600 },      // 10:10
          { controllerId, eventType, timestamp: baseTime + 600 + 3601 },// 11:10:01 (gap > 1hr)
        ];
  
        rawEventRepository.find.mockResolvedValue(rawEvents);
        
        const queryRunner = outageEventRepository.manager.connection.createQueryRunner();
        queryRunner.manager.find.mockResolvedValue([]); // No existing events each time
  
        await scheduler.handleCron();
        
        // It should try to save twice
        expect(queryRunner.manager.save).toHaveBeenCalledTimes(2);
        
        // First outage event
        expect(queryRunner.manager.save).toHaveBeenCalledWith({
          controllerId,
          eventType,
          startTime: baseTime,
          endTime: baseTime + 600,
        });

        // Second outage event
        expect(queryRunner.manager.save).toHaveBeenCalledWith({
            controllerId,
            eventType,
            startTime: baseTime + 600 + 3601,
            endTime: baseTime + 600 + 3601,
          });
      });

      it('should correctly group out-of-order events', async () => {
        const controllerId = 'CTRL-003';
        const eventType = EventType.PANEL_OUTAGE;
        const baseTime = 1700000000; // 10:00
  
        // Events are out of order in the array, but the find mock returns them sorted
        const rawEvents: Partial<RawEvent>[] = [
            { controllerId, eventType, timestamp: baseTime }, // 10:00
            { controllerId, eventType, timestamp: baseTime + 600 }, // 10:10
            { controllerId, eventType, timestamp: baseTime + 1800 }, // 10:30
            { controllerId, eventType, timestamp: baseTime + 1200 }, // 10:20 (late arrival)
        ];

        // The scheduler's first step is to query with `order: { timestamp: 'ASC' }`
        const sortedEvents = rawEvents.sort((a,b) => a.timestamp - b.timestamp);
  
        rawEventRepository.find.mockResolvedValue(sortedEvents);
        
        const queryRunner = outageEventRepository.manager.connection.createQueryRunner();
        queryRunner.manager.find.mockResolvedValue([]);
  
        await scheduler.handleCron();
        
        expect(queryRunner.manager.save).toHaveBeenCalledTimes(1);
        expect(queryRunner.manager.save).toHaveBeenCalledWith({
          controllerId,
          eventType,
          startTime: baseTime,
          endTime: baseTime + 1800, // Should cover the full range
        });
      });

      it('should merge a new outage with an existing one', async () => {
        const controllerId = 'CTRL-004';
        const eventType = EventType.LED_OUTAGE;
        const baseTime = 1700000000;
  
        // This is the new event being processed
        const rawEvents: Partial<RawEvent>[] = [
            { controllerId, eventType, timestamp: baseTime + 1800 }, // 10:30
            { controllerId, eventType, timestamp: baseTime + 2400 }, // 10:40
        ];
        rawEventRepository.find.mockResolvedValue(rawEvents);
        
        // This is the event already in the OutageEvent table
        const existingEvent: OutageEvent = {
            id: 'uuid-1',
            controllerId,
            eventType,
            startTime: baseTime, // 10:00
            endTime: baseTime + 1200, // 10:20
        };

        const queryRunner = outageEventRepository.manager.connection.createQueryRunner();
        // The upsert logic should find the existing event
        queryRunner.manager.find.mockResolvedValue([existingEvent]);
  
        await scheduler.handleCron();
        
        // Should find and delete the old event
        expect(queryRunner.manager.delete).toHaveBeenCalledWith(['uuid-1']);
        
        // Should save the new, merged event
        expect(queryRunner.manager.save).toHaveBeenCalledWith({
          controllerId,
          eventType,
          startTime: baseTime, // Merged start time
          endTime: baseTime + 2400, // Merged end time
        });
      });
  });
});
