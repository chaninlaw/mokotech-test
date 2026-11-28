import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Clock } from '../clock/clock.js';
import { parseIdParam } from '../common/id-param.js';
import {
  type Page,
  containsPattern,
  parseListQuery,
} from '../common/list-query.js';
import { type Criticality, Equipment } from './equipment.entity.js';

export interface EquipmentView {
  id: number;
  tagNo: string;
  name: string;
  location: string;
  criticality: Criticality;
  currentDueDate: string;
  /** Current due date is before today (Asia/Bangkok). */
  isOverdue: boolean;
}

export interface EquipmentSummary {
  /** Current due date is before today. */
  overdue: number;
  /** Not overdue, and due within `DUE_SOON_DAYS` days of today. */
  dueSoon: number;
}

export const DUE_SOON_DAYS = 7;

/** Sort keys match the frontend table's column ids. */
const SORT_COLUMNS = {
  tagNo: ['e.tagNo'],
  equipment: ['e.name', 'e.location'],
  criticality: ['e.criticality'],
  currentDueDate: ['e.nextDueDate'],
} as const;
type SortKey = keyof typeof SORT_COLUMNS;
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[];

function toView(e: Equipment, today: string): EquipmentView {
  return {
    id: e.id,
    tagNo: e.tagNo,
    name: e.name,
    location: e.location,
    criticality: e.criticality,
    currentDueDate: e.nextDueDate,
    // YYYY-MM-DD strings compare correctly as text.
    isOverdue: e.nextDueDate < today,
  };
}

@Controller('equipment')
export class EquipmentController {
  constructor(
    @InjectRepository(Equipment)
    private readonly equipment: Repository<Equipment>,
    private readonly clock: Clock,
  ) {}

  /** One page of equipment, soonest due first unless `sort` says otherwise; `q` searches tag, name and location. */
  @Get()
  async list(
    @Query() query: Record<string, unknown>,
  ): Promise<Page<EquipmentView, EquipmentSummary>> {
    const { page, pageSize, q, sort } = parseListQuery(query, SORT_KEYS);
    const today = this.clock.today();

    const rows = this.equipment.createQueryBuilder('e');
    if (q !== null) {
      rows.where(
        '(e.tag_no ILIKE :q OR e.name ILIKE :q OR e.location ILIKE :q)',
        { q: containsPattern(q) },
      );
    }
    const columns = sort ? SORT_COLUMNS[sort.key] : SORT_COLUMNS.currentDueDate;
    const direction = sort?.desc ? 'DESC' : 'ASC';
    for (const column of columns) rows.addOrderBy(column, direction);
    // A unique tiebreaker keeps rows from moving between pages.
    rows.addOrderBy('e.id', 'ASC');

    const [[found, total], summary] = await Promise.all([
      rows
        .offset((page - 1) * pageSize)
        .limit(pageSize)
        .getManyAndCount(),
      this.summary(today),
    ]);
    return {
      items: found.map((e) => toView(e, today)),
      total,
      page,
      pageSize,
      summary,
    };
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<EquipmentView> {
    const found = await this.equipment.findOneBy({ id: parseIdParam(id) });
    if (!found) throw new NotFoundException(`Equipment ${id} not found`);
    return toView(found, this.clock.today());
  }

  private async summary(today: string): Promise<EquipmentSummary> {
    const row = await this.equipment
      .createQueryBuilder('e')
      .select(
        'COUNT(*) FILTER (WHERE e.next_due_date < :today)::int',
        'overdue',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE e.next_due_date >= :today
           AND e.next_due_date <= CAST(:today AS date) + CAST(:soonDays AS int))::int`,
        'dueSoon',
      )
      .setParameters({ today, soonDays: DUE_SOON_DAYS })
      .getRawOne<EquipmentSummary>();
    return row ?? { overdue: 0, dueSoon: 0 };
  }
}
