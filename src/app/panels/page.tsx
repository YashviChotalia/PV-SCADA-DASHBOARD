'use client';

import React, { useEffect } from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';

export default function PanelsPage() {
  const { telemetry, nextTick, isPlaying, selectedAssetId, selectAsset } = useScadaStore();

  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => nextTick(), 1000);
    return () => clearInterval(id);
  }, [isPlaying, nextTick]);

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>PV Module Detail View</h1>
        <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>Per-module telemetry, health index, and performance deviation</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
        {telemetry.panels.map(p => {
          const hi = p.healthIndex;
          const hiPct = Math.round(hi * 100);
          const devPct = ((p.power / p.expectedPower - 1) * 100).toFixed(1);
          const isSel = selectedAssetId === p.id;

          let borderColor = '#e8edf3', headerBg = '#f5f7fa', tagBg = '#dcfce7', tagColor = '#16a34a', tagText = 'Healthy';
          if (p.status === 'SHADED')       { borderColor = '#fcd34d'; headerBg = '#fffbeb'; tagBg = '#fef3c7'; tagColor = '#d97706'; tagText = 'Shaded'; }
          if (p.status === 'SENSOR_FAULT') { borderColor = '#fca5a5'; headerBg = '#fff5f5'; tagBg = '#fee2e2'; tagColor = '#dc2626'; tagText = 'Sensor Fault'; }
          if (p.quality === 'BAD')          { borderColor = '#fca5a5'; headerBg = '#fff5f5'; tagBg = '#fee2e2'; tagColor = '#dc2626'; tagText = 'Bad Data'; }

          return (
            <div
              key={p.id}
              onClick={() => selectAsset(isSel ? null : p.id)}
              style={{
                background: '#fff', borderRadius: 12, border: `2px solid ${isSel ? '#1a73e8' : borderColor}`,
                boxShadow: isSel ? '0 0 0 3px rgba(26,115,232,.15), 0 4px 16px rgba(0,0,0,.08)' : '0 1px 4px rgba(0,0,0,.06)',
                cursor: 'pointer', overflow: 'hidden', transition: 'all 0.2s',
              }}
            >
              {/* Header */}
              <div style={{ background: headerBg, padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e8edf3' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#0f1923' }}>{p.id}</div>
                  <div style={{ fontSize: '0.72rem', color: '#5a6a7a', fontFamily: 'monospace' }}>{p.source}</div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: tagBg, color: tagColor, padding: '3px 10px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: tagColor, display: 'inline-block' }} />
                    {tagText}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: 4, textAlign: 'right' }}>Quality: {p.quality}</div>
                </div>
              </div>

              {/* Main metrics */}
              <div style={{ padding: '16px 18px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                  {[
                    { label: 'Voltage', val: p.voltage.toFixed(2), unit: 'V' },
                    { label: 'Current', val: p.current.toFixed(3), unit: 'A' },
                    { label: 'Power', val: p.power.toFixed(3), unit: 'W' },
                  ].map(m => (
                    <div key={m.label} style={{ background: '#f5f7fa', borderRadius: 8, padding: '10px 8px', textAlign: 'center' }}>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f1923' }}>{m.val}</div>
                      <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>{m.label} ({m.unit})</div>
                    </div>
                  ))}
                </div>

                {/* Health index bar */}
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5a6a7a' }}>Health Index (H = P/P_expected)</span>
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: hi < 0.75 ? '#dc2626' : '#16a34a' }}>{hiPct}%</span>
                  </div>
                  <div style={{ height: 8, background: '#f0f3f7', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${hiPct}%`, background: hi >= 0.85 ? '#22c55e' : hi >= 0.65 ? '#f59e0b' : '#ef4444', borderRadius: 4, transition: 'width 0.5s' }} />
                  </div>
                </div>

                {/* Expected vs measured */}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ background: '#f5f7fa', borderRadius: 8, padding: '10px 12px', flex: 1, marginRight: 8 }}>
                    <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>Expected Power</div>
                    <div style={{ fontWeight: 700, color: '#0f1923' }}>{p.expectedPower.toFixed(3)} W</div>
                  </div>
                  <div style={{ background: hi < 0.75 ? '#fff5f5' : '#f0fdf4', borderRadius: 8, padding: '10px 12px', flex: 1 }}>
                    <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>Deviation</div>
                    <div style={{ fontWeight: 700, color: hi < 0.75 ? '#dc2626' : '#16a34a' }}>
                      {Number(devPct) > 0 ? '+' : ''}{devPct}%
                    </div>
                  </div>
                </div>

                {/* Temperature & Irradiance */}
                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ flex: 1, fontSize: '0.72rem', color: '#5a6a7a' }}>Temp: <strong>{p.temperature.toFixed(1)} °C</strong></div>
                  <div style={{ flex: 1, fontSize: '0.72rem', color: '#5a6a7a' }}>Irr: <strong>{p.irradiance.toFixed(0)} W/m²</strong></div>
                </div>

                {/* Timestamp */}
                <div style={{ marginTop: 10, fontSize: '0.65rem', color: '#d1d5db', fontFamily: 'monospace' }}>
                  Last: {new Date(p.timestamp).toLocaleTimeString()}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ScadaLayout>
  );
}
