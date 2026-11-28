import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { AppUser } from '../users/app-user.entity.js';
import type { Attribute } from './attribute.js';

/**
 * Hand-written permission check (ADR 0002, no CASL): a user's effective
 * attributes are their role's preset in `role_attribute` plus their own
 * grants in `user_attribute`. Grant-only; there is no deny.
 */
@Injectable()
export class PermissionService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async attributesOf(
    user: Pick<AppUser, 'id' | 'role'>,
  ): Promise<Set<Attribute>> {
    const rows: { attribute: Attribute }[] = await this.dataSource.query(
      `SELECT attribute FROM role_attribute WHERE role = $1
       UNION
       SELECT attribute FROM user_attribute WHERE user_id = $2`,
      [user.role, user.id],
    );
    return new Set(rows.map((r) => r.attribute));
  }

  async has(
    user: Pick<AppUser, 'id' | 'role'>,
    attribute: Attribute,
  ): Promise<boolean> {
    return (await this.attributesOf(user)).has(attribute);
  }
}
