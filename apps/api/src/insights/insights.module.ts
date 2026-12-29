import { Module } from '@nestjs/common';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';
import { WorkloadService } from './workload.service.js';

@Module({
  controllers: [InsightsController],
  providers: [InsightsService, WorkloadService],
  exports: [WorkloadService],
})
export class InsightsModule {}
