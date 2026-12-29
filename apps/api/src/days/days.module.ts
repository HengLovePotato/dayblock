import { Module } from '@nestjs/common';
import { InsightsModule } from '../insights/insights.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { BlocksController } from './blocks.controller.js';
import { BlocksService } from './blocks.service.js';
import { DaysController } from './days.controller.js';
import { DaysService } from './days.service.js';

@Module({
  imports: [InsightsModule, TasksModule],
  controllers: [DaysController, BlocksController],
  providers: [DaysService, BlocksService],
})
export class DaysModule {}
