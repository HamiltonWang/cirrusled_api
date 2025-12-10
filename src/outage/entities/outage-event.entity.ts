import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';
import { EventType } from './raw-event.entity';

@Entity({ name: 'outage_events' })
@Index(['controllerId', 'eventType', 'startTime', 'endTime'])
export class OutageEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  controllerId: string;

  @Column({
    type: 'enum',
    enum: EventType,
  })
  eventType: EventType;

  @Column({ type: 'bigint' })
  startTime: number;

  @Column({ type: 'bigint' })
  endTime: number;
}
