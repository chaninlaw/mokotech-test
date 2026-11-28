import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { ClockModule } from './clock/clock.module.js';
import { DeferralModule } from './deferral/deferral.module.js';
import { dataSourceOptions } from './database/data-source-options.js';
import { EquipmentModule } from './equipment/equipment.module.js';
import { PermissionsModule } from './permissions/permissions.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => dataSourceOptions() }),
    ClockModule,
    AuthModule,
    PermissionsModule,
    EquipmentModule,
    UsersModule,
    DeferralModule,
  ],
})
export class AppModule {}
