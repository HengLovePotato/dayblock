import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError, notFound } from '../common/api-error.js';
import type { AreaColor } from '../domain/palette.js';
import type { Area } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AreaDto, AreaRefDto, CreateAreaDto, UpdateAreaDto } from './areas.dto.js';

export function toAreaRef(area: Pick<Area, 'id' | 'name' | 'color'>): AreaRefDto {
  return { id: area.id, name: area.name, color: area.color as AreaColor };
}

function toAreaDto(area: Area, openTasks: number): AreaDto {
  return {
    ...toAreaRef(area),
    archived: area.archivedAt !== null,
    openTasks,
    createdAt: area.createdAt.toISOString(),
  };
}

@Injectable()
export class AreasService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, includeArchived: boolean): Promise<AreaDto[]> {
    const areas = await this.prisma.area.findMany({
      where: { userId, ...(includeArchived ? {} : { archivedAt: null }) },
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
      include: { _count: { select: { tasks: { where: { status: 'OPEN' } } } } },
    });
    return areas.map((a) => toAreaDto(a, a._count.tasks));
  }

  async create(userId: string, dto: CreateAreaDto): Promise<AreaDto> {
    await this.assertNameFree(userId, dto.name);
    const area = await this.prisma.area.create({
      data: { userId, name: dto.name, color: dto.color ?? 'blue' },
    });
    return toAreaDto(area, 0);
  }

  async update(userId: string, id: string, dto: UpdateAreaDto): Promise<AreaDto> {
    const area = await this.find(userId, id);
    if (dto.name !== undefined) await this.assertNameFree(userId, dto.name, id);
    const updated = await this.prisma.area.update({
      where: { id: area.id },
      data: {
        name: dto.name,
        color: dto.color,
        ...(dto.archived === undefined
          ? {}
          : { archivedAt: dto.archived ? (area.archivedAt ?? new Date()) : null }),
      },
      include: { _count: { select: { tasks: { where: { status: 'OPEN' } } } } },
    });
    return toAreaDto(updated, updated._count.tasks);
  }

  /** Deleting an area keeps its tasks; they just lose the area. */
  async remove(userId: string, id: string): Promise<void> {
    const area = await this.find(userId, id);
    await this.prisma.area.delete({ where: { id: area.id } });
  }

  async find(userId: string, id: string): Promise<Area> {
    const area = await this.prisma.area.findFirst({ where: { id, userId } });
    if (!area) throw notFound('Area');
    return area;
  }

  private async assertNameFree(userId: string, name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.area.findFirst({
      where: {
        userId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (clash) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        'DUPLICATE',
        `You already have an area called "${clash.name}".`,
      );
    }
  }
}
