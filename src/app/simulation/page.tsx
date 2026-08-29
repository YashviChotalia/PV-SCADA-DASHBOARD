'use client';

import React, { useEffect } from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';
import { ScenarioType } from '@/types/scada';
import { Button, Card, Tag, Radio } from 'antd';
import { CaretRightOutlined, PauseOutlined, ReloadOutlined, FastForwardOutlined, SlidersOutlined, SafetyOutlined, LaptopOutlined, WifiOutlined } from '@ant-design/icons';

export default function SimulationPage() {
  const { scenario, setScenario, isPlaying, togglePlay, nextTick, resetSimulation, tick, telemetry } = useScadaStore();

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => nextTick(), 1000);
    return () => clearInterval(interval);
  }, [isPlaying, nextTick]);

  const scenarioDescriptions: Record<ScenarioType, { title: string; desc: string; expectedEffect: string; severity: string }> = {
    NORMAL: {
      title: 'Normal Uniform Irradiance',
      desc: 'All 6 PV modules receive ~980 W/m² uniform solar irradiance. No shading, clean sensor channels.',
      expectedEffect: 'Array operates at maximum theoretical efficiency. Default 6P or 3S2P baseline.',
      severity: 'NORMAL',
    },
    PARTIAL_SHADING_PV5: {
      title: 'PV5 Partial Shading (-39%)',
      desc: 'Module PV5 receives localized shading (e.g. tree shadow/dust), reducing its current and power output by 39%.',
      expectedEffect: 'In 6P string topology, PV5 underperformance restricts total array contribution. Decision engine recommends 3S2P reconfiguration.',
      severity: 'WARNING',
    },
    MULTIPLE_SHADING: {
      title: 'Multiple Module Shading (PV2 & PV5)',
      desc: 'Modules PV2 and PV5 experience simultaneous diffuse cloud shading (~45% power reduction).',
      expectedEffect: 'Multi-string mismatch detected. System evaluates parallel reconfiguration to avoid series bottleneck.',
      severity: 'WARNING',
    },
    IRRADIANCE_VARIATION: {
      title: 'Dynamic Cloud Transients',
      desc: 'Simulates rapid fluctuations in ambient solar irradiance (650 to 950 W/m²) across the entire array.',
      expectedEffect: 'Tests algorithm stability against rapid solar transients to prevent excessive relay cycling.',
      severity: 'INFO',
    },
    TEMPERATURE_VARIATION: {
      title: 'Thermal Stress & Temperature Drift',
      desc: 'Array ambient temperature rises to 45°C–60°C, inducing negative voltage temperature coefficient drift (-0.4%/°C).',
      expectedEffect: 'Telemetry normalizes thermal drop to isolate electrical shading from temperature effects.',
      severity: 'INFO',
    },
    SENSOR_FAILURE_PV4: {
      title: 'Sensor Communication Failure (PV4 I2C Fault)',
      desc: 'Simulates INA219 sensor #4 I2C communication timeout or channel corruption on TCA9548A multiplexer.',
      expectedEffect: 'PV4 tagged as BAD data quality. Optimizer excludes faulty sensor reading from reconfiguration decision.',
      severity: 'CRITICAL',
    },
    COMMUNICATION_LOSS: {
      title: 'Controller Link / Network Disconnect',
      desc: 'Simulates loss of Ethernet/Wi-Fi communication between the ESP32 gateway and SCADA supervisor.',
      expectedEffect: 'SCADA marks all incoming data STALE. Local controller retains authoritative autonomous safe state.',
      severity: 'CRITICAL',
    },
    SUCCESSFUL_RECONFIGURATION: {
      title: 'Reconfiguration Sequence & Verification (PASS)',
      desc: 'Executes break-before-make transition from 6P to 3S2P. Post-switch measurement demonstrates +17.6% actual gain.',
      expectedEffect: 'Post-switch verification passes (> +10.0% threshold). System settles into optimized state.',
      severity: 'SUCCESS',
    },
    FAILED_RECONFIGURATION_ROLLBACK: {
      title: 'Failed Mitigation & Automatic Rollback',
      desc: 'Simulates unexpected secondary fault during reconfiguration where measured power gain (+1.9%) fails validation.',
      expectedEffect: 'Verification fails. Controller executes automatic safe rollback to initial baseline topology.',
      severity: 'CRITICAL',
    },
  };

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>
            Deterministic Simulation Sandbox
          </h1>
          <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>
            Deterministic scenario injection, telemetry clock stepping, and fault simulation for PV Array
          </p>
        </div>

        {/* Time / Stepping Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#ffffff', border: '1px solid #e8edf3', padding: '6px 12px', borderRadius: 8 }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', fontFamily: 'monospace' }}>
            TICK: {tick}s
          </span>
          <Button 
            size="small" 
            icon={isPlaying ? <PauseOutlined /> : <CaretRightOutlined />} 
            onClick={togglePlay}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </Button>
          <Button size="small" icon={<FastForwardOutlined />} onClick={nextTick}>
            Step +1s
          </Button>
          <Button size="small" icon={<ReloadOutlined />} onClick={resetSimulation}>
            Reset
          </Button>
        </div>
      </div>

      {/* Scenario Selection Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        {(Object.keys(scenarioDescriptions) as ScenarioType[]).map((key) => {
          const item = scenarioDescriptions[key];
          const isSelected = scenario === key;

          return (
            <div
              key={key}
              onClick={() => setScenario(key)}
              style={{
                background: isSelected ? '#eff6ff' : '#ffffff',
                border: `2px solid ${isSelected ? '#1a73e8' : '#e8edf3'}`,
                borderRadius: 12,
                padding: 18,
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: isSelected ? '0 4px 14px rgba(26,115,232,0.15)' : '0 1px 3px rgba(0,0,0,0.05)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f1923' }}>
                  {item.title}
                </span>
                <Tag color={item.severity === 'NORMAL' ? 'green' : item.severity === 'WARNING' ? 'orange' : item.severity === 'SUCCESS' ? 'blue' : 'red'}>
                  {item.severity}
                </Tag>
              </div>
              <p style={{ fontSize: '0.78rem', color: '#475569', marginBottom: 12, minHeight: 40 }}>
                {item.desc}
              </p>
              <div style={{ fontSize: '0.72rem', color: '#0284c7', background: '#f0f9ff', padding: '6px 10px', borderRadius: 6 }}>
                <strong>Expected Behavior:</strong> {item.expectedEffect}
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Telemetry Snapshot */}
      <div className="rv-card" style={{ padding: 20 }}>
        <div className="rv-section-title" style={{ marginBottom: 12 }}>Active Virtual Field Controller Snapshot</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
          {telemetry.panels.map((p) => (
            <div key={p.id} style={{ background: '#f5f7fa', padding: 12, borderRadius: 8, textAlign: 'center' }}>
              <div style={{ fontWeight: 700, color: '#0f1923', fontSize: '0.85rem' }}>{p.id}</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: p.status === 'SHADED' ? '#d97706' : p.quality === 'BAD' ? '#dc2626' : '#16a34a', marginTop: 4 }}>
                {p.power.toFixed(2)} W
              </div>
              <div style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: 2 }}>
                {p.voltage.toFixed(1)}V · {p.current.toFixed(2)}A
              </div>
              <Tag color={p.quality === 'GOOD' ? 'green' : 'red'} style={{ marginTop: 6, fontSize: '0.65rem' }}>
                {p.quality}
              </Tag>
            </div>
          ))}
        </div>
      </div>
    </ScadaLayout>
  );
}
