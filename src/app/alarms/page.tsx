'use client';

import React from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';
import { Table, Tag, Button } from 'antd';

export default function AlarmsPage() {
  const { alarms, acknowledgeAlarm } = useScadaStore();

  const sevColor: Record<string, string> = { CRITICAL: 'red', HIGH: 'orange', MEDIUM: 'gold', LOW: 'blue', INFO: 'default' };
  const stColor: Record<string, string> = { ACTIVE: 'red', ACKNOWLEDGED: 'orange', CLEARED: 'green', ARCHIVED: 'default' };

  const columns = [
    { title: 'Severity', dataIndex: 'severity', key: 'sev', width: 100, render: (v: string) => <Tag color={sevColor[v]}>{v}</Tag> },
    { title: 'Status', dataIndex: 'status', key: 'st', width: 120, render: (v: string) => <Tag color={stColor[v]}>{v}</Tag> },
    { title: 'Asset', dataIndex: 'asset', key: 'asset', width: 140, render: (v: string) => <strong>{v}</strong> },
    { title: 'Condition', dataIndex: 'condition', key: 'cond' },
    { title: 'Suspected Cause', dataIndex: 'suspectedCause', key: 'cause' },
    { title: 'Evidence', dataIndex: 'evidence', key: 'ev', ellipsis: true },
    {
      title: 'Timestamp', dataIndex: 'timestamp', key: 'ts', width: 160,
      render: (v: string) => <span style={{ fontFamily: 'monospace', fontSize: '0.72rem' }}>{new Date(v).toLocaleString()}</span>
    },
    {
      title: 'Action', key: 'action', width: 130,
      render: (_: any, row: any) => row.status === 'ACTIVE'
        ? <Button size="small" type="primary" onClick={() => acknowledgeAlarm(row.id)}>Acknowledge</Button>
        : row.acknowledgedBy ? <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>By {row.acknowledgedBy}</span> : null
    },
  ];

  const activeCount = alarms.filter(a => a.status === 'ACTIVE').length;

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>Alarm Management</h1>
          <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>SCADA alarm lifecycle — Active, Acknowledged, Cleared</p>
        </div>
        <span className={`rv-pill ${activeCount > 0 ? 'critical' : 'healthy'}`} style={{ fontSize: '0.75rem' }}>
          <span className={`rv-dot ${activeCount > 0 ? 'pulse' : ''}`} />
          {activeCount} Active Alarm{activeCount !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Summary stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 20 }}>
        {[
          { label: 'Active', val: alarms.filter(a => a.status === 'ACTIVE').length, color: '#dc2626', bg: '#fee2e2' },
          { label: 'Acknowledged', val: alarms.filter(a => a.status === 'ACKNOWLEDGED').length, color: '#d97706', bg: '#fef3c7' },
          { label: 'Cleared', val: alarms.filter(a => a.status === 'CLEARED').length, color: '#16a34a', bg: '#dcfce7' },
          { label: 'Total', val: alarms.length, color: '#1a73e8', bg: '#e8f0fd' },
        ].map(s => (
          <div key={s.label} className="rv-card" style={{ padding: 18, textAlign: 'center', background: s.bg, border: `1px solid ${s.color}30` }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: s.color }}>{s.val}</div>
            <div className="rv-label" style={{ color: s.color }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div className="rv-card" style={{ padding: 20 }}>
        <Table
          dataSource={alarms}
          columns={columns}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 20 }}
          scroll={{ x: 1100 }}
          expandable={{
            expandedRowRender: (row: any) => (
              <div style={{ padding: '10px 20px', background: '#f5f7fa' }}>
                <div style={{ fontSize: '0.78rem', color: '#5a6a7a', marginBottom: 6 }}>
                  <strong>Full Evidence:</strong> {row.evidence}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#5a6a7a' }}>
                  <strong>Description:</strong> {row.description}
                </div>
                {row.acknowledgedAt && (
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 6 }}>
                    Acknowledged by {row.acknowledgedBy} at {new Date(row.acknowledgedAt).toLocaleString()}
                  </div>
                )}
              </div>
            )
          }}
        />

        {alarms.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
            <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#ECFDF5', border: '2px solid #A7F3D0', margin: '0 auto 12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ color: '#059669', fontSize: '1.1rem', fontWeight: 800, lineHeight: 1 }}>0</span>
            </div>
            <div style={{ fontWeight: 600, color: '#16a34a', marginBottom: 6 }}>No Active Alarms</div>
            <div style={{ fontSize: '0.82rem' }}>The array is operating within expected conditions.</div>
          </div>
        )}
      </div>
    </ScadaLayout>
  );
}
