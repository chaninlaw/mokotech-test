import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.guard.js';
import { type Page, parseListQuery } from '../common/list-query.js';
import type { Criticality } from '../equipment/equipment.entity.js';
import { RequiresAttribute } from '../permissions/requires-attribute.guard.js';
import type { AppUser } from '../users/app-user.entity.js';
import {
  assertPendingFilter,
  parseRequestId,
  readDecisionNote,
} from './deferral-params.js';
import type {
  DeferralRequest,
  DeferralStatus,
} from './deferral-request.entity.js';
import {
  DeferralService,
  PENDING_SORT_KEYS,
  type PendingDeferral,
  type PendingSummary,
} from './deferral.service.js';
import type { RequiredLevel } from './over-limit-policy.js';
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
  decidedById: number | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface PendingDeferralView {
  id: number;
  equipment: {
    id: number;
    tagNo: string;
    name: string;
    location: string;
    criticality: Criticality;
    currentDueDate: string;
  };
  requester: { id: number; fullName: string };
  previousDueDate: string;
  requestedDueDate: string;
  reason: string;
  createdAt: string;
  requiredLevel: RequiredLevel;
  /** The requested date is before today; only closing is allowed. */
  isExpired: boolean;
  /** Whether the current user holds the attribute `requiredLevel` asks for (to decide, or to close once expired). */
  canDecide: boolean;
}

function toView(r: DeferralRequest): DeferralRequestView {
  return {
    id: r.id,
    cycleId: r.cycleId,
    equipmentId: r.equipmentId,
    requestedById: r.requestedById,
    previousDueDate: r.previousDueDate,
    requestedDueDate: r.requestedDueDate,
    reason: r.reason,
    status: r.status,
    decidedById: r.decidedById,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionNote: r.decisionNote,
    createdAt: r.createdAt.toISOString(),
  };
}

function toPendingView({
  request: r,
  requiredLevel,
  isExpired,
  canDecide,
}: PendingDeferral): PendingDeferralView {
  return {
    id: r.id,
    equipment: {
      id: r.equipment.id,
      tagNo: r.equipment.tagNo,
      name: r.equipment.name,
      location: r.equipment.location,
      criticality: r.equipment.criticality,
      currentDueDate: r.equipment.nextDueDate,
    },
    requester: { id: r.requestedBy.id, fullName: r.requestedBy.fullName },
    previousDueDate: r.previousDueDate,
    requestedDueDate: r.requestedDueDate,
    reason: r.reason,
    createdAt: r.createdAt.toISOString(),
    requiredLevel,
    isExpired,
    canDecide,
  };
}

@Controller('deferral-requests')
export class DeferralController {
  constructor(private readonly deferrals: DeferralService) {}

  /** Any user may list; `canDecide` tells the UI where to show decision buttons. */
  @Get()
  async list(
    @CurrentUser() user: AppUser,
    @Query() query: Record<string, unknown>,
  ): Promise<Page<PendingDeferralView, PendingSummary>> {
    assertPendingFilter(query.status);
    const found = await this.deferrals.listPending(
      user,
      parseListQuery(query, PENDING_SORT_KEYS),
    );
    return { ...found, items: found.items.map(toPendingView) };
  }

  @Post()
  @RequiresAttribute('deferral.request')
  async submit(
    @CurrentUser() user: AppUser,
    @Body() body: unknown,
  ): Promise<DeferralRequestView> {
    return toView(await this.deferrals.submit(user, parseSubmitDeferral(body)));
  }

  // The required attribute depends on the request, so the service checks it.
  @Post(':id/approve')
  @HttpCode(200)
  async approve(
    @CurrentUser() user: AppUser,
    @Param('id') id: string,
  ): Promise<DeferralRequestView> {
    return toView(await this.deferrals.approve(user, parseRequestId(id)));
  }

  @Post(':id/reject')
  @HttpCode(200)
  async reject(
    @CurrentUser() user: AppUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<DeferralRequestView> {
    return toView(
      await this.deferrals.reject(
        user,
        parseRequestId(id),
        readDecisionNote(body),
      ),
    );
  }

  @Post(':id/close')
  @HttpCode(200)
  async close(
    @CurrentUser() user: AppUser,
    @Param('id') id: string,
  ): Promise<DeferralRequestView> {
    return toView(await this.deferrals.close(user, parseRequestId(id)));
  }
}
