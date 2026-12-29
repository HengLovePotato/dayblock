import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  TaskDetailDto,
  TaskDto,
  UpdateTaskDto,
} from './tasks.dto.js';
import { TasksService } from './tasks.service.js';

@ApiTags('tasks')
@ApiCookieAuth()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  /** Tasks with logged, scheduled, forecast and still-needed minutes. Open tasks by default. */
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListTasksQueryDto): Promise<TaskDto[]> {
    return this.tasks.list(user, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTaskDto): Promise<TaskDetailDto> {
    return this.tasks.create(user, dto);
  }

  /** One task with every block planned for it. */
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<TaskDetailDto> {
    return this.tasks.get(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskDetailDto> {
    return this.tasks.update(user, id, dto);
  }

  /** Delete a task without logged time (409 TASK_HAS_HISTORY otherwise; drop it instead). */
  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.tasks.remove(user, id);
  }

  /** Mark done. Planned blocks from today on are removed; logged time feeds calibration. */
  @HttpCode(200)
  @Post(':id/complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<TaskDetailDto> {
    return this.tasks.close(user, id, 'DONE');
  }

  /** Drop a task you won't do. Planned blocks from today on are removed. */
  @HttpCode(200)
  @Post(':id/drop')
  drop(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<TaskDetailDto> {
    return this.tasks.close(user, id, 'DROPPED');
  }

  /** Reopen a done or dropped task. */
  @HttpCode(200)
  @Post(':id/reopen')
  reopen(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<TaskDetailDto> {
    return this.tasks.reopen(user, id);
  }
}
