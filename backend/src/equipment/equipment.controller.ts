import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Clock } from '../clock/clock.js';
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

@Controller('equipment')
export class EquipmentController {
  constructor(
    @InjectRepository(Equipment)
    private readonly equipment: Repository<Equipment>,
    private readonly clock: Clock,
  ) {}

  @Get()
  async list(): Promise<EquipmentView[]> {
    const today = this.clock.today();
    const rows = await this.equipment.find({
      order: { nextDueDate: 'ASC', id: 'ASC' },
    });
    // YYYY-MM-DD strings compare correctly as text.
    return rows.map((e) => ({
      id: e.id,
      tagNo: e.tagNo,
      name: e.name,
      location: e.location,
      criticality: e.criticality,
      currentDueDate: e.nextDueDate,
      isOverdue: e.nextDueDate < today,
    }));
  }
}
