import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Equipment } from '../equipment/equipment.entity.js';

/**
 * The stretch of time an equipment waits for its next inspection; every
 * deferral in it counts toward the same §4.2 limits. Closing is out of scope.
 */
@Entity({ name: 'inspection_cycle' })
@Index('inspection_cycle_one_open_per_equipment', ['equipmentId'], {
  unique: true,
  where: 'closed_at IS NULL',
})
export class InspectionCycle {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @Column({ name: 'equipment_id', type: 'integer' })
  equipmentId: number;

  @ManyToOne(() => Equipment)
  @JoinColumn({ name: 'equipment_id' })
  equipment?: Equipment;

  /** The current due date when the cycle's first request was made (YYYY-MM-DD). */
  @Column({ name: 'original_due_date', type: 'date' })
  originalDueDate: string;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
