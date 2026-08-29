import { Controller, Get } from '@nestjs/common';
import { MLService } from './ml.service';

@Controller('api/ml')
export class MLController {
  constructor(private readonly mlService: MLService) {}

  @Get('predictions')
  getPredictions() {
    return this.mlService.getPredictions();
  }
}
