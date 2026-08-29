import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { CommandService } from './command.service';
import { RequestTopologyCommandDto, ControllerAckDto } from './command.dto';

@Controller('api/commands')
export class CommandController {
  constructor(private readonly commandService: CommandService) {}

  @Post('request')
  async requestTopology(@Body() dto: RequestTopologyCommandDto) {
    return this.commandService.issueTopologyCommand(dto);
  }

  @Post('ack')
  async handleControllerAck(@Body() dto: ControllerAckDto) {
    return this.commandService.handleControllerAck(dto);
  }

  @Get(':id')
  async getCommand(@Param('id') id: string) {
    return this.commandService.getCommand(id);
  }

  @Get()
  async listRecent(@Query('limit') limit?: number) {
    return this.commandService.listRecentCommands(limit ? Number(limit) : 20);
  }
}
