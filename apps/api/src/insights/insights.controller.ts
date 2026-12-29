import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { CalibrationReportDto, WeekDto, WeekQueryDto } from './insights.dto.js';
import { InsightsService } from './insights.service.js';

@ApiTags('insights')
@ApiCookieAuth()
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  /** How long your work really takes compared with your estimates, overall and per area. */
  @Get('calibration')
  calibration(@CurrentUser() user: AuthUser): Promise<CalibrationReportDto> {
    return this.insights.calibration(user);
  }

  /** Planned and logged focus time per day for one week, split by area, with last week's total. */
  @Get('week')
  week(@CurrentUser() user: AuthUser, @Query() query: WeekQueryDto): Promise<WeekDto> {
    return this.insights.week(user, query.date);
  }
}
