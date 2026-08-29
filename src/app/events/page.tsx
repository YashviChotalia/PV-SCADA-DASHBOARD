'use client';

import React from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';

const eventTypeAbbr: Record<string, string> = {
  TELEMETRY: 'TLM', ALARM: 'ALM', OPTIMIZATION: 'OPT', COMMAND: 'CMD',
  SWITCHING: 'SWT', VERIFICATION: 'VRF', FAULT: 'FLT', SYSTEM: 'SYS',
};
const eventColor: Record<string, string> = {
  TELEMETRY: '#1a73e8', ALARM: '#dc2626', OPTIMIZATION: '#7c3aed',
  COMMAND: '#d97706', SWITCHING: '#0891b2', VERIFICATION: '#16a34a',
  FAULT: '#dc2626', SYSTEM: '#94a3b8',
};
const actorColor: Record<string, string> = {
  CONTROLLER: '#1a73e8', OPTIMIZER: '#7c3aed', OPERATOR: '#d97706', SYSTEM: '#94a3b8',
};

export default function EventsPage() {
  const { events } = useScadaStore();

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>Sequence of Events (SOE) Timeline</h1>
        <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>Chronological operational audit log — every system action recorded</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
        {/* Main timeline */}
        <div className="rv-card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {events.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#E2EFE9', margin: '0 auto 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669', fontSize: '1rem', fontWeight: 700 }}>0</div>
                <div>No events recorded yet.</div>
              </div>
            )}
            {events.map((ev, i) => (
              <div key={ev.id || i} style={{ display: 'flex', gap: 16 }}>
                {/* Left: line + dot */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 28, flexShrink: 0 }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: 8, flexShrink: 0, marginTop: 2,
                    background: `${eventColor[ev.eventType]}15`,
                    border: `1.5px solid ${eventColor[ev.eventType]}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.58rem', fontFamily: 'monospace', fontWeight: 800,
                    color: eventColor[ev.eventType],
                  }}>
                    {eventTypeAbbr[ev.eventType] || ev.eventType.slice(0,3)}
                  </div>
                  {i < events.length - 1 && <div style={{ width: 2, flex: 1, background: '#e8edf3', minHeight: 16 }} />}
                </div>

                {/* Right: content */}
                <div style={{ flex: 1, paddingBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#1e2d3d', lineHeight: 1.4 }}>{ev.message}</div>
                    <div style={{ flexShrink: 0, textAlign: 'right' }}>
                      <div style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#94a3b8' }}>
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </div>
                      <div style={{ fontSize: '0.62rem', color: '#d1d5db' }}>
                        {new Date(ev.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <span style={{ fontSize: '0.65rem', fontWeight: 700, background: `${eventColor[ev.eventType]}15`, color: eventColor[ev.eventType], padding: '2px 8px', borderRadius: 10 }}>
                      {ev.eventType}
                    </span>
                    <span style={{ fontSize: '0.65rem', fontWeight: 700, background: `${actorColor[ev.actor]}15`, color: actorColor[ev.actor], padding: '2px 8px', borderRadius: 10 }}>
                      {ev.actor}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: summary stats */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="rv-card" style={{ padding: 18 }}>
            <div className="rv-section-title" style={{ marginBottom: 12 }}>Event Summary</div>
            {Object.entries(eventTypeAbbr).map(([type]) => {
              const count = events.filter(e => e.eventType === type).length;
              return (
                <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px solid #f0f3f7' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: eventColor[type], display: 'inline-block', flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: '0.78rem', color: '#5a6a7a' }}>{type}</span>
                  <span style={{ fontWeight: 700, color: eventColor[type] }}>{count}</span>
                </div>
              );
            })}
          </div>

          <div className="rv-card" style={{ padding: 18 }}>
            <div className="rv-section-title" style={{ marginBottom: 12 }}>Actors</div>
            {(['CONTROLLER', 'OPTIMIZER', 'OPERATOR', 'SYSTEM'] as const).map(actor => {
              const count = events.filter(e => e.actor === actor).length;
              return (
                <div key={actor} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f0f3f7', fontSize: '0.78rem' }}>
                  <span style={{ color: '#5a6a7a' }}>{actor}</span>
                  <span style={{ fontWeight: 700, color: actorColor[actor] }}>{count}</span>
                </div>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0 0', fontSize: '0.78rem' }}>
              <span style={{ fontWeight: 700 }}>Total Events</span>
              <span style={{ fontWeight: 700, color: '#1a73e8' }}>{events.length}</span>
            </div>
          </div>
        </div>
      </div>
    </ScadaLayout>
  );
}
