import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

export type Criticality = 'A' | 'B' | 'C';

@Entity({ name: 'equipment' })
@Check('equipment_criticality_check', `criticality IN ('A', 'B', 'C')`)
export class Equipment {
  @PrimaryColumn({ type: 'integer' })
  id: number;

  @Column({ name: 'tag_no', type: 'varchar', length: 30, unique: true })
  tagNo: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 60 })
  location: string;

  @Column({ type: 'char', length: 1 })
  criticality: Criticality;

  /** Calendar date as `YYYY-MM-DD` (pg `date` columns come back as strings). */
  @Column({ name: 'next_due_date', type: 'date' })
  nextDueDate: string;
}
