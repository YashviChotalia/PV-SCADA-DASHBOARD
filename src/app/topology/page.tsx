'use client';

import React, { useEffect } from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import TopologyGraph from '@/components/topology/TopologyGraph';
import { useScadaStore } from '@/store/useScadaStore';
import { Button, Modal, Select } from 'antd';
import { SimulationEngine } from '@/services/simulationEngine';
import { TopologyType } from '@/types/scada';

export default function TopologyPage() {
  const { telemetry, activeTopology, decision, requestTopologyChange, nextTick, isPlaying, activeCommand } = useScadaStore();
  const [requesting, setRequesting] = React.useState(false);
  const [targetTopo, setTargetTopo] = React.useState<TopologyType>('3S2P');

  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => nextTick(), 1000);
    return () => clearInterval(id);
  }, [isPlaying, nextTick]);

  const candidates = SimulationEngine.evaluateCandidates(telemetry);

  const handleRequest = async () => {
    setRequesting(false);
    await requestTopologyChange(targetTopo, 'Operator manual topology request');
  };

  const commandSteps = [
    'IDLE', 'REQUESTED', 'VALIDATING', 'SAFE_ISOLATION', 'CONFIGURING', 'ACTIVATING', 'STABILIZING', 'VERIFYING', 'COMPLETE', 'FAILED', 'ROLLBACK'
  ];
  const activeIdx = activeCommand ? commandSteps.indexOf(activeCommand.state) : 0;

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>Electrical Topology</h1>
          <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>Active configuration and candidate evaluation for 6-module PV array</p>
        </div>
        <Button type="primary" onClick={() => setRequesting(true)} disabled={!!activeCommand}>
          Request Topology Change
        </Button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 20 }}>
        <div className="rv-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
            <div className="rv-section-title">Active Topology Graph</div>
            <span className="rv-pill blue" style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{activeTopology}</span>
          </div>
          <TopologyGraph />

          {/* Topology descriptions */}
          <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {(['6P', '2S3P', '3S2P', 'SAFE_OFF'] as TopologyType[]).map(t => (
              <div key={t} style={{
                padding: '10px 12px', borderRadius: 8, textAlign: 'center', cursor: 'default',
                background: t === activeTopology ? '#e8f0fd' : '#f5f7fa',
                border: `1.5px solid ${t === activeTopology ? '#1a73e8' : '#e8edf3'}`,
              }}>
                <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.9rem', color: t === activeTopology ? '#1a73e8' : '#5a6a7a' }}>{t}</div>
                <div style={{ fontSize: '0.62rem', color: '#94a3b8', marginTop: 3 }}>
                  {t === '6P' && '6 Parallel'}
                  {t === '2S3P' && '2 Series 3 Parallel'}
                  {t === '3S2P' && '3 Series 2 Parallel'}
                  {t === 'SAFE_OFF' && 'Isolation State'}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Command state lifecycle */}
          {activeCommand && (
            <div className="rv-card" style={{ padding: 18 }}>
              <div className="rv-section-title" style={{ marginBottom: 12 }}>Controller State Machine</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {commandSteps.filter(s => s !== 'IDLE').map((step, i) => {
                  const real_i = i + 1;
                  const isDone = real_i < activeIdx;
                  const isNow = commandSteps[activeIdx] === step;
                  return (
                    <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                        background: isDone ? '#16a34a' : isNow ? '#1a73e8' : '#f0f3f7',
                        border: `2px solid ${isDone ? '#16a34a' : isNow ? '#1a73e8' : '#e8edf3'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.65rem', fontWeight: 700, color: isDone || isNow ? 'white' : '#94a3b8',
                        animation: isNow ? 'rv-pulse 1.5s infinite' : undefined,
                      }}>
                        {isDone ? '✓' : real_i}
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: isNow ? 700 : 500, color: isNow ? '#1a73e8' : isDone ? '#16a34a' : '#94a3b8', fontFamily: 'monospace' }}>
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 12, background: '#f5f7fa', borderRadius: 8, padding: '8px 12px', fontSize: '0.72rem', color: '#5a6a7a' }}>
                Progress: <strong>{activeCommand.progressPct}%</strong>
                {activeCommand.error && <div style={{ color: '#dc2626', marginTop: 4 }}>⚠ {activeCommand.error}</div>}
              </div>
            </div>
          )}

          {/* Active topology stats */}
          <div className="rv-card" style={{ padding: 18 }}>
            <div className="rv-section-title" style={{ marginBottom: 12 }}>Array Electrical Output</div>
            {[
              { label: 'Total Power', val: `${telemetry.totalPower.toFixed(2)} W` },
              { label: 'Bus Voltage', val: `${telemetry.totalVoltage.toFixed(2)} V` },
              { label: 'Bus Current', val: `${telemetry.totalCurrent.toFixed(3)} A` },
              { label: 'Array Efficiency', val: `${telemetry.arrayEfficiency.toFixed(1)}%` },
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0f3f7', fontSize: '0.82rem' }}>
                <span style={{ color: '#5a6a7a' }}>{m.label}</span>
                <strong style={{ color: '#0f1923' }}>{m.val}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Candidate evaluation table */}
      <div className="rv-card" style={{ padding: 20 }}>
        <div className="rv-section-title" style={{ marginBottom: 4 }}>Candidate Topology Evaluation</div>
        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 16 }}>Rule-based optimizer predicted outputs — not AI</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          {candidates.filter(c => c.topology !== 'SAFE_OFF').map(c => {
            const isSelected = c.topology === decision?.selectedTopology;
            const isActive = c.topology === activeTopology;
            return (
              <div key={c.topology} style={{
                padding: 18, borderRadius: 10,
                background: isSelected ? '#e8f0fd' : '#f5f7fa',
                border: `2px solid ${isSelected ? '#1a73e8' : '#e8edf3'}`,
                position: 'relative',
              }}>
                {isActive && (
                  <div style={{ position: 'absolute', top: 8, right: 8 }}>
                    <span className="rv-pill healthy" style={{ fontSize: '0.6rem' }}>ACTIVE</span>
                  </div>
                )}
                {isSelected && !isActive && (
                  <div style={{ position: 'absolute', top: 8, right: 8 }}>
                    <span className="rv-pill blue" style={{ fontSize: '0.6rem' }}>RECOMMENDED</span>
                  </div>
                )}
                <div style={{ fontFamily: 'monospace', fontSize: '1.15rem', fontWeight: 800, color: '#0f1923', marginBottom: 8 }}>{c.topology}</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 700, color: isSelected ? '#1a73e8' : '#0f1923', marginBottom: 4 }}>{c.predictedPower.toFixed(2)}</div>
                <div className="rv-label" style={{ marginBottom: 10 }}>W predicted</div>
                <div style={{ height: 6, background: '#e8edf3', borderRadius: 3, overflow: 'hidden', marginBottom: 8 }}>
                  <div style={{ height: '100%', background: isSelected ? '#1a73e8' : '#94a3b8', borderRadius: 3, width: `${(c.predictedPower / 25) * 100}%` }} />
                </div>
                <div style={{ fontSize: '0.72rem', color: '#5a6a7a' }}>{c.reason}</div>
                <div style={{ marginTop: 6, fontSize: '0.72rem', fontWeight: 700, color: c.expectedGainPct > 0 ? '#16a34a' : '#94a3b8' }}>
                  {c.expectedGainPct > 0 ? `+${c.expectedGainPct}% vs 6P` : 'Baseline'}
                </div>
              </div>
            );
          })}
        </div>

        {decision && (
          <div style={{ marginTop: 16, padding: '14px 18px', background: '#f0fdf4', borderRadius: 10, border: '1px solid #86efac' }}>
            <strong style={{ color: '#15803d', fontSize: '0.85rem' }}>Decision: Select {decision.selectedTopology}</strong>
            <p style={{ color: '#166534', fontSize: '0.75rem', marginTop: 4 }}>{decision.reason}</p>
          </div>
        )}
      </div>

      {/* Topology Change Modal */}
      <Modal
        title="Request Topology Reconfiguration"
        open={requesting}
        onCancel={() => setRequesting(false)}
        onOk={handleRequest}
        okText="Submit Request to Controller"
        okButtonProps={{ style: { background: '#1a73e8', borderColor: '#1a73e8' } }}
      >
        <div style={{ padding: '8px 0' }}>
          <p style={{ color: '#5a6a7a', fontSize: '0.85rem', marginBottom: 16 }}>
            This request will be sent to the ESP32 controller for safety validation and break-before-make switching.
            The browser does NOT directly control relays.
          </p>
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontWeight: 600, fontSize: '0.85rem', display: 'block', marginBottom: 6 }}>Target Topology</label>
            <Select
              value={targetTopo}
              onChange={setTargetTopo}
              style={{ width: '100%' }}
              options={[
                { value: '6P', label: '6P — All Six Modules Parallel' },
                { value: '2S3P', label: '2S3P — 2 Series × 3 Parallel Strings' },
                { value: '3S2P', label: '3S2P — 3 Series × 2 Parallel Strings' },
                { value: 'SAFE_OFF', label: 'SAFE/OFF — Electrical Isolation' },
              ]}
            />
          </div>
          <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', fontSize: '0.75rem', color: '#92400e' }}>
            ⚠ The controller will independently validate safety constraints, interlock states, and relay sequencing before executing any switching operation.
          </div>
        </div>
      </Modal>
    </ScadaLayout>
  );
}
