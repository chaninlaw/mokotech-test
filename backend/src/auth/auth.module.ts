import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppUser } from '../users/app-user.entity.js';
import { CurrentUserGuard } from './current-user.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([AppUser])],
  providers: [{ provide: APP_GUARD, useClass: CurrentUserGuard }],
})
export class AuthModule {}
