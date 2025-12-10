import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

export enum EventType {
  PANEL_OUTAGE = 'panel_outage',
  TEMPERATURE_OUTAGE = 'temperature_outage',
  LED_OUTAGE = 'led_outage',
}

@Entity({ name: 'raw_events' })
@Index(['controllerId', 'eventType', 'timestamp'])
export class RawEvent {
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
  timestamp: number;

  @CreateDateColumn()
  createdAt: Date;
}
