import { Module } from '@nestjs/common';
import { DeferralController } from './deferral.controller.js';
import { DeferralService } from './deferral.service.js';

@Module({
  controllers: [DeferralController],
  providers: [DeferralService],
})
export class DeferralModule {}
