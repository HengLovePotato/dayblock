import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import {
  DayDto,
  DayReviewDto,
  PlanRequestDto,
  PlanResultDto,
  ReflowRequestDto,
  ReflowResultDto,
} from './days.dto.js';
import { DaysService } from './days.service.js';

const DateParam = () =>
  ApiParam({ name: 'date', description: 'Local date, YYYY-MM-DD', example: '2026-12-30' });

@ApiTags('days')
@ApiCookieAuth()
@Controller('days')
export class DaysController {
  constructor(private readonly days: DaysService) {}

  /** A day's blocks, free gaps and totals, with missed blocks flagged. */
  @DateParam()
  @Get(':date')
  get(@CurrentUser() user: AuthUser, @Param('date') date: string): Promise<DayDto> {
    return this.days.getDay(user, date);
  }

  /**
   * "Plan my day": place open tasks into free time using learned estimates. Preview by default;
   * send `apply: true` to create the blocks. Today is planned from now on; past days are refused.
   */
  @DateParam()
  @HttpCode(200)
  @Post(':date/plan')
  plan(
    @CurrentUser() user: AuthUser,
    @Param('date') date: string,
    @Body() dto: PlanRequestDto,
  ): Promise<PlanResultDto> {
    return this.days.plan(user, date, dto);
  }

  /**
   * "I'm running late": push movable blocks forward from now (or `from`), around events and pinned
   * blocks. Blocks that no longer fit are bumped (skipped) when applied.
   */
  @DateParam()
  @HttpCode(200)
  @Post(':date/reflow')
  reflow(
    @CurrentUser() user: AuthUser,
    @Param('date') date: string,
    @Body() dto: ReflowRequestDto,
  ): Promise<ReflowResultDto> {
    return this.days.reflow(user, date, dto);
  }

  /** End-of-day review: planned against done, estimate accuracy and what carries over. */
  @DateParam()
  @Get(':date/review')
  review(@CurrentUser() user: AuthUser, @Param('date') date: string): Promise<DayReviewDto> {
    return this.days.review(user, date);
  }
}
