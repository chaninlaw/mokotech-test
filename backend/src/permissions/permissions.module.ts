import { Global, Module } from '@nestjs/common';
import { PermissionService } from './permission.service.js';
import { RequiresAttributeGuard } from './requires-attribute.guard.js';

@Global()
@Module({
  providers: [PermissionService, RequiresAttributeGuard],
  exports: [PermissionService, RequiresAttributeGuard],
})
export class PermissionsModule {}
