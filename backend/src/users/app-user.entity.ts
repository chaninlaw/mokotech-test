import { Column, Entity, PrimaryColumn } from 'typeorm';

export type Role = 'requester' | 'supervisor' | 'department_manager';

@Entity({ name: 'app_user' })
export class AppUser {
  @PrimaryColumn({ type: 'integer' })
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  username: string;

  @Column({ name: 'full_name', type: 'varchar', length: 120 })
  fullName: string;

  @Column({
    type: 'varchar',
    length: 30,
    comment: 'requester | supervisor | department_manager',
  })
  role: Role;
}
