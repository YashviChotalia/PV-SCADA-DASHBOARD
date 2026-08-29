import { Controller, Get, Param } from '@nestjs/common';
import { DeviceService } from './device.service';

@Controller('api/devices')
export class DeviceController {
  constructor(private readonly deviceService: DeviceService) {}

  @Get()
  listDevices() {
    return this.deviceService.listDevices();
  }

  @Get(':id')
  getDevice(@Param('id') id: string) {
    return this.deviceService.getDeviceById(id);
  }
}
