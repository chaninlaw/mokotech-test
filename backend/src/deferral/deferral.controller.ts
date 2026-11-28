import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.guard.js';
import { RequiresAttribute } from '../permissions/requires-attribute.guard.js';
import type { AppUser } from '../users/app-user.entity.js';
import type { DeferralStatus } from './deferral-request.entity.js';
import { DeferralService } from './deferral.service.js';
import { parseSubmitDeferral } from './submit-deferral.dto.js';

export interface DeferralRequestView {
  id: number;
  cycleId: number;
  equipmentId: number;
  requestedById: number;
  previousDueDate: string;
  requestedDueDate: string;
  reason: string;
  status: DeferralStatus;
  createdAt: string;
}

@Controller('deferral-requests')
export class DeferralController {
  constructor(private readonly deferrals: DeferralService) {}

  @Post()
  @RequiresAttribute('deferral.request')
  async submit(
    @CurrentUser() user: AppUser,
    @Body() body: unknown,
  ): Promise<DeferralRequestView> {
    const r = await this.deferrals.submit(user, parseSubmitDeferral(body));
    return {
      id: r.id,
      cycleId: r.cycleId,
      equipmentId: r.equipmentId,
      requestedById: r.requestedById,
      previousDueDate: r.previousDueDate,
      requestedDueDate: r.requestedDueDate,
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
