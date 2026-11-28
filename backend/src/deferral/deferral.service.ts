import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, IsNull, QueryFailedError } from 'typeorm';
import { Clock } from '../clock/clock.js';
import { Equipment } from '../equipment/equipment.entity.js';
import type { AppUser } from '../users/app-user.entity.js';
import { DeferralRequest } from './deferral-request.entity.js';
import { InspectionCycle } from './inspection-cycle.entity.js';
import type { SubmitDeferralInput } from './submit-deferral.dto.js';

const UNIQUE_VIOLATION = '23505';
const ALREADY_PENDING = 'This equipment already has a pending deferral request';

@Injectable()
export class DeferralService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Stores a pending deferral request in the equipment's open inspection
   * cycle, opening one at the current due date if needed. The equipment row
   * is locked first so concurrent submits for it run one after another; the
   * partial unique indexes back this up and surface as 422.
   */
  async submit(
    user: AppUser,
    input: SubmitDeferralInput,
  ): Promise<DeferralRequest> {
    const today = this.clock.today();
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

        const pending = await em.existsBy(DeferralRequest, {
          equipmentId: equipment.id,
          status: 'pending',
        });
        if (pending) {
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
