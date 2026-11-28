import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AppUser } from '../users/app-user.entity.js';
import type { Attribute } from './attribute.js';
import { PermissionService } from './permission.service.js';

const REQUIRED_ATTRIBUTE = 'permissions:requiredAttribute';

/**
 * Refuses the route with 403 unless the current user has `attribute`.
 * Runs after the global CurrentUserGuard, so the user is already loaded.
 */
export const RequiresAttribute = (attribute: Attribute) =>
  applyDecorators(
    SetMetadata(REQUIRED_ATTRIBUTE, attribute),
    UseGuards(RequiresAttributeGuard),
  );

@Injectable()
export class RequiresAttributeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const attribute = this.reflector.get<Attribute | undefined>(
      REQUIRED_ATTRIBUTE,
      context.getHandler(),
    );
    if (!attribute) return true;
    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AppUser }>().user;
    if (!user || !(await this.permissions.has(user, attribute))) {
      throw new ForbiddenException(`Requires the ${attribute} attribute`);
    }
    return true;
  }
}
