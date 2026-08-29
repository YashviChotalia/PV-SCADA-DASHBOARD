import { Injectable } from '@nestjs/common';

@Injectable()
export class DeviceService {
  private readonly devices = [
    {
      deviceId: 'REVARQ-PV-CTRL-01',
      name: 'PV Array Controller #1',
      hardware: 'ESP32 Dual-Core (NodeMCU-32S)',
      firmwareVersion: 'v2.4.1-fw',
      multiplexer: 'TCA9548A I2C',
      sensorCount: 6,
      sensorModel: 'INA219 High-Side Shunt',
      relayCount: 15,
      supportedTopologies: ['6P', '2S3P', '3S2P', 'SAFE_OFF'],
      nominalArrayPowerW: 12.94,
      nominalModulePowerW: 2.16,
      commsStatus: 'CONNECTED',
    },
  ];

  public getDeviceById(id: string) {
    return this.devices.find((d) => d.deviceId === id) || this.devices[0];
  }

  public listDevices() {
    return this.devices;
  }
}
