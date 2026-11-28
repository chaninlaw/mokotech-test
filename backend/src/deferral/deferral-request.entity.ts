import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Equipment } from '../equipment/equipment.entity.js';
import { AppUser } from '../users/app-user.entity.js';
import { InspectionCycle } from './inspection-cycle.entity.js';

export type DeferralStatus = 'pending' | 'approved' | 'rejected' | 'expired';

@Entity({ name: 'deferral_request' })
@Check(
  'deferral_request_status_check',
  `status IN ('pending', 'approved', 'rejected', 'expired')`,
)
@Check(
  'deferral_request_decided_at_iff_decided',
  `(status = 'pending') = (decided_at IS NULL)`,
)
@Index('deferral_request_one_pending_per_equipment', ['equipmentId'], {
  unique: true,
  where: `status = 'pending'`,
})
export class DeferralRequest {
  @PrimaryGeneratedColumn({ type: 'integer' })
  id: number;

  @Column({ name: 'cycle_id', type: 'integer' })
  cycleId: number;

  @ManyToOne(() => InspectionCycle)
  @JoinColumn({ name: 'cycle_id' })
  cycle?: InspectionCycle;

  @Column({ name: 'equipment_id', type: 'integer' })
  equipmentId: number;

  @ManyToOne(() => Equipment)
  @JoinColumn({ name: 'equipment_id' })
  equipment?: Equipment;

  @Column({ name: 'requested_by', type: 'integer' })
  requestedById: number;

  @ManyToOne(() => AppUser)
  @JoinColumn({ name: 'requested_by' })
  requestedBy?: AppUser;

  /** The equipment's current due date when the request was submitted. */
  @Column({ name: 'previous_due_date', type: 'date' })
  previousDueDate: string;

  @Column({ name: 'requested_due_date', type: 'date' })
  requestedDueDate: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar', length: 20 })
  status: DeferralStatus;

  /** Null on a non-pending row means the system closed it. */
  @Column({ name: 'decided_by', type: 'integer', nullable: true })
  decidedById: number | null;

  @ManyToOne(() => AppUser)
  @JoinColumn({ name: 'decided_by' })
  decidedBy?: AppUser | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
