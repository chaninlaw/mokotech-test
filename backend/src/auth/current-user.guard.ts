import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import type { Repository } from 'typeorm';
import { AppUser } from '../users/app-user.entity.js';

const IS_PUBLIC = 'auth:isPublic';

/** Lets a route skip the X-User-Id check (used by the user switcher's list). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

type RequestWithUser = Request & { user?: AppUser };

const INT4_MAX = 2_147_483_647;

/** Parses X-User-Id as a positive int4; anything else is treated as missing. */
export function parseUserId(header: unknown): number | null {
  if (typeof header !== 'string' || !/^[1-9]\d{0,9}$/.test(header)) {
    return null;
  }
  const id = Number(header);
  return id <= INT4_MAX ? id : null;
}

/**
 * Identifies the caller from the X-User-Id header (no login in this system)
 * and rejects a missing or unknown id with 401. Registered globally.
 */
@Injectable()
export class CurrentUserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const id = parseUserId(req.headers['x-user-id']);
    if (id === null) {
      throw new UnauthorizedException('X-User-Id header is missing or invalid');
    }
    const user = await this.users.findOneBy({ id });
    if (!user) throw new UnauthorizedException(`Unknown user ${id}`);
    req.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AppUser => {
    const user = context.switchToHttp().getRequest<RequestWithUser>().user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
