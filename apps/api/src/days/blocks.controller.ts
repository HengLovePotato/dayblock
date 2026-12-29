import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import { BlockDto, CreateBlockDto, FinishBlockDto, UpdateBlockDto } from './blocks.dto.js';
import { BlocksService } from './blocks.service.js';

@ApiTags('blocks')
@ApiCookieAuth()
@Controller('blocks')
export class BlocksController {
  constructor(private readonly blocks: BlocksService) {}

  /** Put a task, event or break on a day. 409 OVERLAP names the block in the way. */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBlockDto): Promise<BlockDto> {
    return this.blocks.create(user, dto);
  }

  /** Move, resize, rename (events and breaks) or pin a block. */
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: UpdateBlockDto,
  ): Promise<BlockDto> {
    return this.blocks.update(user, id, dto);
  }

  /** Delete a block that is not running or finished. */
  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.blocks.remove(user, id);
  }

  /** Start the timer on one of today's task blocks (one running block at a time). */
  @HttpCode(200)
  @Post(':id/start')
  start(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<BlockDto> {
    return this.blocks.act(user, id, 'start');
  }

  /** Finish a running block, or log a planned one afterwards. Optionally finish the task too. */
  @HttpCode(200)
  @Post(':id/finish')
  finish(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: FinishBlockDto,
  ): Promise<BlockDto> {
    return this.blocks.act(user, id, 'finish', dto);
  }

  /** Cancel a running block's timer without logging time. */
  @HttpCode(200)
  @Post(':id/stop')
  stop(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<BlockDto> {
    return this.blocks.act(user, id, 'stop');
  }

  /** Undo a finish: the block is planned again and its logged time removed. */
  @HttpCode(200)
  @Post(':id/reopen')
  reopen(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<BlockDto> {
    return this.blocks.act(user, id, 'reopen');
  }

  /** Skip a planned block; its time becomes free and its task needs planning again. */
  @HttpCode(200)
  @Post(':id/skip')
  skip(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<BlockDto> {
    return this.blocks.act(user, id, 'skip');
  }

  /** Bring a skipped block back, if its time is still free. */
  @HttpCode(200)
  @Post(':id/restore')
  restore(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<BlockDto> {
    return this.blocks.act(user, id, 'restore');
  }
}
