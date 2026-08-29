'use client';

import React, { useEffect } from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';
import dynamic from 'next/dynamic';

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false });

export default function AnalyticsPage() {
  const { telemetry, nextTick, isPlaying } = useScadaStore();
  const [powerHistory, setPowerHistory] = React.useState<{ time: string; power: number; efficiency: number }[]>([]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      nextTick();
      setPowerHistory(h => [
        ...h.slice(-29),
        { time: new Date().toLocaleTimeString(), power: telemetry.totalPower, efficiency: telemetry.arrayEfficiency }
      ]);
    }, 1000);
    return () => clearInterval(id);
  }, [isPlaying, nextTick, telemetry]);

  const powerOption = {
    backgroundColor: 'transparent',
    grid: { top: 30, right: 20, bottom: 40, left: 55 },
    tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#e8edf3', textStyle: { color: '#1e2d3d', fontSize: 12 } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    xAxis: {
      data: powerHistory.map(h => h.time),
      axisLabel: { color: '#94a3b8', fontSize: 9, rotate: 20 },
      axisLine: { lineStyle: { color: '#e8edf3' } }, splitLine: { show: false },
    },
    yAxis: [
      { name: 'Power (W)', axisLabel: { color: '#94a3b8', fontSize: 10 }, splitLine: { lineStyle: { color: '#f0f3f7', type: 'dashed' } }, axisLine: { show: false } },
      { name: 'Efficiency (%)', max: 100, position: 'right', axisLabel: { color: '#94a3b8', fontSize: 10 }, axisLine: { show: false }, splitLine: { show: false } },
    ],
    series: [
      {
        name: 'Array Power', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 0,
        lineStyle: { color: '#1a73e8', width: 2.5 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(26,115,232,0.2)' }, { offset: 1, color: 'rgba(26,115,232,0.02)' }] } },
        data: powerHistory.map(h => h.power),
      },
      {
        name: 'Efficiency', type: 'line', smooth: true, symbol: 'none', yAxisIndex: 1,
        lineStyle: { color: '#22c55e', width: 2, type: 'dashed' },
        data: powerHistory.map(h => h.efficiency),
      },
    ],
  };

  const panelPowerOption = {
    backgroundColor: 'transparent',
    grid: { top: 30, right: 20, bottom: 30, left: 50 },
    tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#e8edf3', textStyle: { fontSize: 12 } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    xAxis: {
      data: telemetry.panels.map(p => p.id),
      axisLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '600' },
      axisLine: { lineStyle: { color: '#e8edf3' } }, splitLine: { show: false },
    },
    yAxis: {
      axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v: number) => `${v.toFixed(1)}W` },
      splitLine: { lineStyle: { color: '#f0f3f7', type: 'dashed' } }, axisLine: { show: false },
    },
    series: [
      {
        name: 'Measured Power',
        type: 'bar', barGap: '10%', barMaxWidth: 30,
        data: telemetry.panels.map(p => ({
          value: p.power,
          itemStyle: { color: p.status === 'SHADED' ? '#f59e0b' : p.quality === 'BAD' ? '#ef4444' : '#1a73e8', borderRadius: [4, 4, 0, 0] }
        })),
      },
      {
        name: 'Expected Power',
        type: 'bar', barGap: '10%', barMaxWidth: 30,
        data: telemetry.panels.map(p => ({ value: p.expectedPower, itemStyle: { color: '#d1d5db', borderRadius: [4, 4, 0, 0] } })),
      },
    ],
  };

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>Analytics</h1>
        <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>Power trends, efficiency analysis, and per-module measured vs expected comparison</p>
      </div>

      {/* Summary row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 20 }}>
        {[
          { label: 'Total Power', val: `${telemetry.totalPower.toFixed(2)} W`, color: '#1a73e8' },
          { label: 'Efficiency', val: `${telemetry.arrayEfficiency.toFixed(1)} %`, color: '#22c55e' },
          { label: 'Theoretical Max', val: `${telemetry.panels.reduce((s, p) => s + p.expectedPower, 0).toFixed(2)} W`, color: '#7c3aed' },
          { label: 'Power Loss', val: `${(telemetry.panels.reduce((s, p) => s + p.expectedPower, 0) - telemetry.totalPower).toFixed(2)} W`, color: '#dc2626' },
        ].map(m => (
          <div key={m.label} className="rv-card" style={{ padding: 18, borderLeft: `4px solid ${m.color}` }}>
            <div className="rv-label">{m.label}</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: m.color, marginTop: 4 }}>{m.val}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        <div className="rv-card" style={{ padding: 20 }}>
          <div className="rv-section-title" style={{ marginBottom: 4 }}>Power & Efficiency Trend</div>
          <div className="rv-section-sub" style={{ marginBottom: 12 }}>Last 30 telemetry samples — live</div>
          {powerHistory.length > 0
            ? <ReactECharts option={powerOption} style={{ height: 220 }} />
            : <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>Collecting data...</div>
          }
        </div>

        <div className="rv-card" style={{ padding: 20 }}>
          <div className="rv-section-title" style={{ marginBottom: 4 }}>Measured vs Expected Power per Module</div>
          <div className="rv-section-sub" style={{ marginBottom: 12 }}>Blue = Measured · Gray = Expected · Amber = Shaded</div>
          <ReactECharts option={panelPowerOption} style={{ height: 220 }} />
        </div>
      </div>

      {/* Health deviation table */}
      <div className="rv-card" style={{ padding: 20 }}>
        <div className="rv-section-title" style={{ marginBottom: 14 }}>Module Performance Analysis</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ background: '#f5f7fa' }}>
              {['Module', 'Measured (W)', 'Expected (W)', 'Deviation', 'Health Index', 'Temperature (°C)', 'Status'].map(h => (
                <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: '#5a6a7a', borderBottom: '2px solid #e8edf3', fontSize: '0.72rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {telemetry.panels.map((p, i) => {
              const dev = ((p.power / p.expectedPower - 1) * 100).toFixed(1);
              const hi = (p.healthIndex * 100).toFixed(0);
              return (
                <tr key={p.id} style={{ background: i % 2 === 0 ? '#fff' : '#f9fafc', borderBottom: '1px solid #f0f3f7' }}>
                  <td style={{ padding: '10px 14px', fontWeight: 700 }}>{p.id}</td>
                  <td style={{ padding: '10px 14px', fontFamily: 'monospace' }}>{p.power.toFixed(3)}</td>
                  <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#94a3b8' }}>{p.expectedPower.toFixed(3)}</td>
                  <td style={{ padding: '10px 14px', fontWeight: 700, color: Number(dev) < -10 ? '#dc2626' : '#16a34a' }}>
                    {Number(dev) > 0 ? '+' : ''}{dev}%
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flex: 1, height: 6, background: '#f0f3f7', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${hi}%`, background: p.healthIndex >= 0.85 ? '#22c55e' : p.healthIndex >= 0.65 ? '#f59e0b' : '#ef4444', borderRadius: 3 }} />
                      </div>
                      <span style={{ fontWeight: 700, fontSize: '0.75rem', color: p.healthIndex < 0.75 ? '#dc2626' : '#16a34a' }}>{hi}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '10px 14px', fontFamily: 'monospace' }}>{p.temperature.toFixed(1)}</td>
                  <td style={{ padding: '10px 14px' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 10, fontSize: '0.65rem', fontWeight: 700,
                      background: p.status === 'HEALTHY' ? '#dcfce7' : p.status === 'SHADED' ? '#fef3c7' : '#fee2e2',
                      color: p.status === 'HEALTHY' ? '#16a34a' : p.status === 'SHADED' ? '#d97706' : '#dc2626',
                    }}>
                      {p.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </ScadaLayout>
  );
}
