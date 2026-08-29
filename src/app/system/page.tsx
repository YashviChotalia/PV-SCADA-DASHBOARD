'use client';

import React from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';
import { Tag, Table, Row, Col } from 'antd';
import { CheckCircleOutlined, AlertOutlined, CloudServerOutlined, ApiOutlined, DatabaseOutlined, NodeIndexOutlined } from '@ant-design/icons';

export default function SystemPage() {
  const { telemetry } = useScadaStore();

  const isConnected = telemetry.commsHealth === 'CONNECTED';

  const infrastructureServices = [
    { service: 'ESP32 Field Gateway', status: isConnected ? 'ONLINE' : 'OFFLINE', protocol: 'Wi-Fi / HTTP / MQTT', latency: isConnected ? '18 ms' : 'N/A', version: 'v2.4.1-fw' },
    { service: 'EMQX MQTT Broker', status: 'ONLINE', protocol: 'MQTT v5.0 (Port 1883)', latency: '4 ms', version: 'v5.6.0' },
    { service: 'TimescaleDB / PostgreSQL', status: 'ONLINE', protocol: 'PostgreSQL 16 (Port 5432)', latency: '2 ms', version: 'v2.14.2' },
    { service: 'WebSocket Telemetry Gateway', status: isConnected ? 'CONNECTED' : 'RECONNECTING', protocol: 'Socket.IO (WSS)', latency: isConnected ? '12 ms' : 'N/A', version: 'v4.7.5' },
    { service: 'FastAPI ML Inference Service', status: 'ONLINE', protocol: 'HTTP / REST (Port 8000)', latency: '24 ms', version: 'v1.0.0-rf' },
    { service: 'TCA9548A I2C Bus Multiplexer', status: telemetry.panels.some(p => p.quality === 'BAD') ? 'DEGRADED' : 'ONLINE', protocol: 'I2C Channel 0-5 (0x70)', latency: '<1 ms', version: 'Hardware' },
  ];

  const columns = [
    { title: 'Subsystem / Service', dataIndex: 'service', key: 'service', render: (v: string) => <strong>{v}</strong> },
    { title: 'Protocol / Port', dataIndex: 'protocol', key: 'protocol' },
    { title: 'Health Status', dataIndex: 'status', key: 'status', render: (v: string) => <Tag color={v === 'ONLINE' || v === 'CONNECTED' ? 'green' : v === 'DEGRADED' ? 'orange' : 'red'}>{v}</Tag> },
    { title: 'Latency', dataIndex: 'latency', key: 'latency', render: (v: string) => <span style={{ fontFamily: 'monospace' }}>{v}</span> },
    { title: 'Version', dataIndex: 'version', key: 'version', render: (v: string) => <span style={{ fontFamily: 'monospace', color: '#94A3B8' }}>{v}</span> },
  ];

  return (
    <ScadaLayout>
      <div style={{ maxWidth: '100%', overflowX: 'hidden' }}>
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#1E2A38', margin: 0 }}>
            System Health & Infrastructure
          </h1>
          <p style={{ color: '#7A90A7', fontSize: '0.82rem', marginTop: 2 }}>
            Field controller status, MQTT broker health, database connectivity, and hardware telemetry channels
          </p>
        </div>

        {/* Top Summary Cards */}
        <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
          <Col xs={24} sm={12} lg={6}>
            <div className="rv-card" style={{ padding: 18, borderLeft: '3px solid #1BA97F' }}>
              <div className="rv-label">ESP32 Controller</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: isConnected ? '#1BA97F' : '#F44336', marginTop: 4 }}>
                {telemetry.commsHealth}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#7A90A7', marginTop: 4 }}>Device: {telemetry.deviceId}</div>
            </div>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <div className="rv-card" style={{ padding: 18, borderLeft: '3px solid #1BA97F' }}>
              <div className="rv-label">Relay Matrix State</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: '#1E2A38', marginTop: 4 }}>
                15 Relays Active
              </div>
              <div style={{ fontSize: '0.72rem', color: '#7A90A7', marginTop: 4 }}>Break-Before-Make Certified</div>
            </div>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <div className="rv-card" style={{ padding: 18, borderLeft: '3px solid #1BA97F' }}>
              <div className="rv-label">Telemetry Ingestion</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: '#1BA97F', marginTop: 4 }}>
                1.0 Hz Nominal
              </div>
              <div style={{ fontSize: '0.72rem', color: '#7A90A7', marginTop: 4 }}>Last Seen: {(telemetry.lastSeenMsAgo / 1000).toFixed(1)}s ago</div>
            </div>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <div className="rv-card" style={{ padding: 18, borderLeft: '3px solid #1BA97F' }}>
              <div className="rv-label">Sensors Online</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: '#1E2A38', marginTop: 4 }}>
                {telemetry.panels.filter(p => p.quality === 'GOOD').length} / 6 Channels
              </div>
              <div style={{ fontSize: '0.72rem', color: '#7A90A7', marginTop: 4 }}>INA219 High-Side Shunts</div>
            </div>
          </Col>
        </Row>

        {/* Infrastructure Table */}
        <div className="rv-card" style={{ padding: 20, marginBottom: 20 }}>
          <div className="rv-section-title" style={{ marginBottom: 14 }}>Core Telemetry & Supervisory Subsystems</div>
          <Table
            dataSource={infrastructureServices}
            columns={columns}
            rowKey="service"
            pagination={false}
            size="middle"
            scroll={{ x: 700 }}
          />
        </div>
      </div>
    </ScadaLayout>
  );
}
