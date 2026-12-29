import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseBoolPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import { AreaDto, CreateAreaDto, UpdateAreaDto } from './areas.dto.js';
import { AreasService } from './areas.service.js';

@ApiTags('areas')
@ApiCookieAuth()
@Controller('areas')
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  /** Your areas, active first, with their open task counts. */
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('includeArchived', new ParseBoolPipe({ optional: true })) includeArchived?: boolean,
  ): Promise<AreaDto[]> {
    return this.areas.list(user.id, includeArchived ?? false);
  }

  /** Create an area such as "Deep work" or "Admin". */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAreaDto): Promise<AreaDto> {
    return this.areas.create(user.id, dto);
  }

  /** Rename, recolour, archive or unarchive an area. */
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: UpdateAreaDto,
  ): Promise<AreaDto> {
    return this.areas.update(user.id, id, dto);
  }

  /** Delete an area. Its tasks stay, without an area. */
  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.areas.remove(user.id, id);
  }
}
