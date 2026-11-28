import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  type DataSource,
  type EntityManager,
  In,
  IsNull,
  QueryFailedError,
} from 'typeorm';
import { Clock } from '../clock/clock.js';
import {
  type ListQuery,
  type Page,
  containsPattern,
} from '../common/list-query.js';
import { Equipment } from '../equipment/equipment.entity.js';
import type { Attribute } from '../permissions/attribute.js';
import { PermissionService } from '../permissions/permission.service.js';
import type { AppUser } from '../users/app-user.entity.js';
import { DeferralRequest } from './deferral-request.entity.js';
import { isExpired } from './expiry.js';
import { InspectionCycle } from './inspection-cycle.entity.js';
import { type RequiredLevel, requiredLevel } from './over-limit-policy.js';
import type { SubmitDeferralInput } from './submit-deferral.dto.js';

const UNIQUE_VIOLATION = '23505';
const ALREADY_PENDING = 'This equipment already has a pending deferral request';

const ATTRIBUTE_FOR_LEVEL: Record<RequiredLevel, Attribute> = {
  standard: 'deferral.approve',
  over_limit: 'deferral.approve_over_limit',
};

export interface PendingDeferral {
  request: DeferralRequest & {
    equipment: Equipment;
    requestedBy: AppUser;
    cycle: InspectionCycle;
  };
  requiredLevel: RequiredLevel;
  /** The requested date is before today: it can only be closed, not approved or rejected. */
  isExpired: boolean;
  /** Whether `user` holds the attribute for `requiredLevel`: may decide it, or close it once expired. */
  canDecide: boolean;
}

/** Sort keys match the frontend table's column ids, plus the default order. */
const PENDING_SORT_COLUMNS = {
  equipment: 'eq.tagNo',
  requestedDueDate: 'r.requestedDueDate',
  createdAt: 'r.createdAt',
} as const;
export type PendingSortKey = keyof typeof PENDING_SORT_COLUMNS;
export const PENDING_SORT_KEYS = Object.keys(
  PENDING_SORT_COLUMNS,
) as PendingSortKey[];

export interface PendingSummary {
  /** Every pending request. */
  pending: number;
  /** Pending requests the user holds the attribute to decide (or close). */
  decidable: number;
}

export type PendingPage = Page<PendingDeferral, PendingSummary>;

type Decision =
  | { status: 'approved' }
  | { status: 'rejected'; note: string | null }
  | { status: 'expired' };

@Injectable()
export class DeferralService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly permissions: PermissionService,
  ) {}

  /**
   * One page of pending requests, oldest first unless `sort` says otherwise,
   * each with whether `user` may decide it. `q` searches the equipment's
   * tag, name and location, the reason and the requester's name.
   */
  async listPending(
    user: AppUser,
    { page, pageSize, q, sort }: ListQuery<PendingSortKey>,
  ): Promise<PendingPage> {
    const em = this.dataSource.manager;
    const today = this.clock.today();

    const rows = em
      .createQueryBuilder(DeferralRequest, 'r')
      .innerJoinAndSelect('r.equipment', 'eq')
      .innerJoinAndSelect('r.requestedBy', 'u')
      .innerJoinAndSelect('r.cycle', 'c')
      .where('r.status = :status', { status: 'pending' });
    if (q !== null) {
      rows.andWhere(
        `(eq.tag_no ILIKE :q OR eq.name ILIKE :q OR eq.location ILIKE :q
          OR r.reason ILIKE :q OR u.full_name ILIKE :q)`,
        { q: containsPattern(q) },
      );
    }
    const direction = sort?.desc ? 'DESC' : 'ASC';
    rows.orderBy(PENDING_SORT_COLUMNS[sort?.key ?? 'createdAt'], direction);
    // A unique tiebreaker keeps rows from moving between pages.
    rows.addOrderBy('r.id', 'ASC');

    const [[found, total], attributes, summary] = await Promise.all([
      // Every join is many-to-one, so offset/limit counts requests, not joined rows.
      rows
        .offset((page - 1) * pageSize)
        .limit(pageSize)
        .getManyAndCount(),
      this.permissions.attributesOf(user),
      this.pendingSummary(user),
    ]);
    // Safe: all three relations are joined above.
    const requests = found as PendingDeferral['request'][];
    const approved = await approvedDeferralsByCycle(
      em,
      requests.map((r) => r.cycleId),
    );
    const items = requests.map((request) => {
      const level = levelOf(
        request,
        request.equipment,
        request.cycle,
        approved,
      );
      return {
        request,
        requiredLevel: level,
        isExpired: isExpired(request, today),
        canDecide: attributes.has(ATTRIBUTE_FOR_LEVEL[level]),
      };
    });
    return { items, total, page, pageSize, summary };
  }

  /**
   * Counts over every pending request, ignoring search and paging. The level
   * comes from §4.2 in code, so every pending row is read; there is at most
   * one per equipment.
   */
  private async pendingSummary(user: AppUser): Promise<PendingSummary> {
    const em = this.dataSource.manager;
    const [found, attributes] = await Promise.all([
      em.find(DeferralRequest, {
        where: { status: 'pending' },
        relations: { equipment: true, cycle: true },
      }),
      this.permissions.attributesOf(user),
    ]);
    const approved = await approvedDeferralsByCycle(
      em,
      found.map((r) => r.cycleId),
    );
    const decidable = found.filter((r) =>
      attributes.has(
        // Safe: both relations are loaded above.
        ATTRIBUTE_FOR_LEVEL[levelOf(r, r.equipment!, r.cycle!, approved)],
      ),
    ).length;
    return { pending: found.length, decidable };
  }

  /** Approves a pending request and moves the equipment's current due date to the requested date. */
  approve(user: AppUser, requestId: number): Promise<DeferralRequest> {
    return this.decide(user, requestId, { status: 'approved' });
  }

  /** Rejects a pending request; `note` must be non-empty (null is a 400 after the permission check). */
  reject(
    user: AppUser,
    requestId: number,
    note: string | null,
  ): Promise<DeferralRequest> {
    return this.decide(user, requestId, { status: 'rejected', note });
  }

  /** Closes an expired request as `expired`, recording `user` as the one who closed it. Not a rejection. */
  close(user: AppUser, requestId: number): Promise<DeferralRequest> {
    return this.decide(user, requestId, { status: 'expired' });
  }

  /**
   * Locks the request's equipment row, then re-reads the request so the
   * status check sees any decision committed while this one waited for the
   * lock: of two simultaneous decisions one wins and the other gets 422.
   * Closing is a decision too, allowed only once the request has expired.
   * Order of refusals: 404, 422 (already decided), 422 (expired, or not
   * expired when closing), 403, 400 (missing note).
   */
  private async decide(
    user: AppUser,
    requestId: number,
    decision: Decision,
  ): Promise<DeferralRequest> {
    return this.dataSource.transaction(async (em) => {
      const found = await em.findOne(DeferralRequest, {
        where: { id: requestId },
        select: { id: true, equipmentId: true },
      });
      if (!found) {
        throw new NotFoundException(`Deferral request ${requestId} not found`);
      }
      const equipment = await em.findOneOrFail(Equipment, {
        where: { id: found.equipmentId },
        lock: { mode: 'pessimistic_write' },
      });
      const request = await em.findOneByOrFail(DeferralRequest, {
        id: requestId,
      });
      if (request.status !== 'pending') {
        throw new UnprocessableEntityException(
          `This deferral request is already ${request.status}`,
        );
      }
      const expired = isExpired(request, this.clock.today());
      if (decision.status === 'expired' && !expired) {
        throw new UnprocessableEntityException(
          'This deferral request has not expired; approve or reject it instead',
        );
      }
      if (decision.status !== 'expired' && expired) {
        throw new UnprocessableEntityException(
          `This deferral request expired: ${request.requestedDueDate} has passed, so it can only be closed`,
        );
      }

      // The locked equipment row gives criticality as of this decision.
      const cycle = await em.findOneByOrFail(InspectionCycle, {
        id: request.cycleId,
      });
      const approved = await approvedDeferralsByCycle(em, [request.cycleId]);
      const attribute =
        ATTRIBUTE_FOR_LEVEL[levelOf(request, equipment, cycle, approved)];
      if (!(await this.permissions.has(user, attribute))) {
        throw new ForbiddenException(`Requires the ${attribute} attribute`);
      }
      if (decision.status === 'rejected' && decision.note === null) {
        throw new BadRequestException('decisionNote must not be empty');
      }

      settle(request, decision, user.id);
      if (decision.status === 'approved') {
        equipment.nextDueDate = request.requestedDueDate;
        await em.save(equipment);
      }
      return em.save(request);
    });
  }

  /**
   * Stores a pending deferral request in the equipment's open inspection
   * cycle, opening one at the current due date if needed. The equipment row
   * is locked first so concurrent submits for it run one after another; the
   * partial unique indexes back this up and surface as 422. A pending
   * request that has expired does not block: once the new request passes
   * every check, the expired one is closed in the same transaction.
   */
  async submit(
    user: AppUser,
    input: SubmitDeferralInput,
  ): Promise<DeferralRequest> {
    try {
      return await this.dataSource.transaction(async (em) => {
        const equipment = await em.findOne(Equipment, {
          where: { id: input.equipmentId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!equipment) {
          throw new NotFoundException(
            `Equipment ${input.equipmentId} not found`,
          );
        }
        // Read after the lock, so a submit that waited past midnight sees the new day.
        const today = this.clock.today();

        const pending = await em.findOneBy(DeferralRequest, {
          equipmentId: equipment.id,
          status: 'pending',
        });
        if (pending && !isExpired(pending, today)) {
          throw new UnprocessableEntityException(ALREADY_PENDING);
        }
        // YYYY-MM-DD strings compare correctly as text.
        if (input.requestedDueDate <= equipment.nextDueDate) {
          throw new UnprocessableEntityException(
            `The new date must be after the current due date (${equipment.nextDueDate})`,
          );
        }
        if (input.requestedDueDate < today) {
          throw new UnprocessableEntityException(
            `The new date must not be before today (${today})`,
          );
        }
        if (pending) {
          // Expired: the system closes it, so there is no decider. Saved
          // before the insert below so the one-pending-per-equipment index
          // allows the new row.
          settle(pending, { status: 'expired' }, null);
          await em.save(pending);
        }

        const cycle =
          (await em.findOneBy(InspectionCycle, {
            equipmentId: equipment.id,
            closedAt: IsNull(),
          })) ??
          (await em.save(
            em.create(InspectionCycle, {
              equipmentId: equipment.id,
              originalDueDate: equipment.nextDueDate,
              closedAt: null,
            }),
          ));

        return em.save(
          em.create(DeferralRequest, {
            cycleId: cycle.id,
            equipmentId: equipment.id,
            requestedById: user.id,
            previousDueDate: equipment.nextDueDate,
            requestedDueDate: input.requestedDueDate,
            reason: input.reason,
            status: 'pending',
            decidedById: null,
            decidedAt: null,
            decisionNote: null,
          }),
        );
      });
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err.driverError as { code?: string }).code === UNIQUE_VIOLATION
      ) {
        throw new UnprocessableEntityException(ALREADY_PENDING);
      }
      throw err;
    }
  }
}

/**
 * Moves `request` out of pending as `decision` says, recording who decided
 * or closed it and when; `decidedById` null means the system closed it.
 * Only a rejection keeps a note. Does not save.
 */
function settle(
  request: DeferralRequest,
  decision: Decision,
  decidedById: number | null,
): void {
  request.status = decision.status;
  request.decidedById = decidedById;
  request.decidedAt = new Date();
  request.decisionNote = decision.status === 'rejected' ? decision.note : null;
}

/** §4.2 level of `request`, given its equipment and cycle as read now and the approved counts per cycle. */
function levelOf(
  request: DeferralRequest,
  equipment: Equipment,
  cycle: InspectionCycle,
  approvedByCycle: Map<number, number>,
): RequiredLevel {
  return requiredLevel({
    criticality: equipment.criticality,
    approvedDeferrals: approvedByCycle.get(request.cycleId) ?? 0,
    originalDueDate: cycle.originalDueDate,
    requestedDueDate: request.requestedDueDate,
  });
}

/** Approved deferrals per cycle id; cycles without any are absent. Only `approved` counts toward §4.2. */
async function approvedDeferralsByCycle(
  em: EntityManager,
  cycleIds: number[],
): Promise<Map<number, number>> {
  if (cycleIds.length === 0) return new Map();
  const rows = await em
    .createQueryBuilder(DeferralRequest, 'r')
    .select('r.cycleId', 'cycleId')
    .addSelect('COUNT(*)::int', 'count')
    .where({ cycleId: In([...new Set(cycleIds)]), status: 'approved' })
    .groupBy('r.cycleId')
    .getRawMany<{ cycleId: number; count: number }>();
  return new Map(rows.map((r) => [r.cycleId, r.count]));
}
