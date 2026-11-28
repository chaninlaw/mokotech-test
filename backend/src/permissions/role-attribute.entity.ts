import { Entity, PrimaryColumn } from 'typeorm';
import type { Role } from '../users/app-user.entity.js';
import type { Attribute } from './attribute.js';

/** Attributes every user of a role gets (the role's preset). Seeded by migration. */
@Entity({ name: 'role_attribute' })
export class RoleAttribute {
  @PrimaryColumn({ type: 'varchar', length: 30 })
  role: Role;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  attribute: Attribute;
}
