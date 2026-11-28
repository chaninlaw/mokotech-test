import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { AppUser } from '../users/app-user.entity.js';
import type { Attribute } from './attribute.js';

/** An extra attribute granted to one user on top of their role preset. Grant-only. */
@Entity({ name: 'user_attribute' })
export class UserAttribute {
  @PrimaryColumn({ name: 'user_id', type: 'integer' })
  userId: number;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  attribute: Attribute;

  @ManyToOne(() => AppUser, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: AppUser;
}
