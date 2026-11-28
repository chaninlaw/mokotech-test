import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Public } from '../auth/current-user.guard.js';
import { AppUser } from './app-user.entity.js';

@Controller('users')
export class UsersController {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  /** Public: the frontend's user switcher loads this before a user is chosen. */
  @Public()
  @Get()
  list(): Promise<AppUser[]> {
    return this.users.find({ order: { id: 'ASC' } });
  }
}
