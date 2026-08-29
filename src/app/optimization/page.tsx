'use client';

import React from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import { useScadaStore } from '@/store/useScadaStore';
import { Tag, Button } from 'antd';
import { RobotOutlined, CheckCircleOutlined, WarningOutlined, SafetyCertificateOutlined, ArrowRightOutlined } from '@ant-design/icons';

export default function OptimizationPage() {
  const { decision, diagnosis, telemetry, beforeAfter, requestTopologyChange, activeCommand } = useScadaStore();

  const isRecommendedActive = decision?.selectedTopology === telemetry.topology;

  return (
    <ScadaLayout>
      <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f1923' }}>
            Decision Provenance & Reasoning Engine
          </h1>
          <p style={{ color: '#5a6a7a', fontSize: '0.85rem' }}>
            Deterministic rule-based candidate evaluation, constraint verification, and explainable decision logs
          </p>
        </div>
        {!isRecommendedActive && decision && (
          <Button 
            type="primary" 
            size="large"
            disabled={!!activeCommand}
            onClick={() => requestTopologyChange(decision.selectedTopology, `Optimized for ${decision.observedCondition}`)}
            style={{ background: '#10B981', borderColor: '#10B981', fontWeight: 600 }}
          >
            Apply Recommended ({decision.selectedTopology})
          </Button>
        )}
      </div>

      {/* Decision Summary Card */}
      <div className="rv-card" style={{ padding: 24, marginBottom: 20, borderLeft: '4px solid #1a73e8' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div className="rv-label" style={{ color: '#1a73e8' }}>ACTIVE DECISION PROVENANCE ID</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f1923', fontFamily: 'monospace', marginTop: 4 }}>
              {decision?.id || 'OPT-DEFAULT'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Tag color={decision?.confidence === 'HIGH' ? 'green' : 'orange'}>
              {decision?.confidence} CONFIDENCE
            </Tag>
            <Tag color="blue">RULE-BASED OPTIMIZER (NOT AI)</Tag>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, background: '#f5f7fa', padding: 16, borderRadius: 8, marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Observed Trigger Condition</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f1923', marginTop: 4 }}>
              {decision?.observedCondition}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>Recommended Topology</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1a73e8', marginTop: 4, fontFamily: 'monospace' }}>
              {decision?.selectedTopology} ({(decision?.expectedGainPct ?? 0) > 0 ? `+${decision?.expectedGainPct}% gain` : 'Nominal'})
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 600 }}>System State Alignment</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: isRecommendedActive ? '#16a34a' : '#d97706', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              {isRecommendedActive ? <CheckCircleOutlined style={{ fontSize: 16 }} /> : <WarningOutlined style={{ fontSize: 16 }} />}
              {isRecommendedActive ? 'Currently Active' : 'Action Recommended'}
            </div>
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#5a6a7a', marginBottom: 4 }}>
            Explanation & Provenance Rationale:
          </div>
          <p style={{ color: '#1e2d3d', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
            {decision?.reason}
          </p>
        </div>
      </div>

      {/* Candidate Evaluation Grid */}
      <div className="rv-card" style={{ padding: 24, marginBottom: 20 }}>
        <div className="rv-section-title" style={{ marginBottom: 4 }}>Exhaustive Candidate Comparison</div>
        <p style={{ color: '#5a6a7a', fontSize: '0.82rem', marginBottom: 16 }}>
          Evaluated against electrical constraints, minimum switching gain threshold, and interlock rules.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
          {decision?.candidates.map((cand) => {
            const isSelected = cand.topology === decision.selectedTopology;
            const isCurrentlyActive = cand.topology === telemetry.topology;

            return (
              <div 
                key={cand.topology}
                style={{
                  background: isSelected ? '#eff6ff' : '#ffffff',
                  border: `2px solid ${isSelected ? '#1a73e8' : '#e8edf3'}`,
                  borderRadius: 10,
                  padding: 16,
                  position: 'relative',
                  boxShadow: isSelected ? '0 4px 12px rgba(26,115,232,0.15)' : 'none'
                }}
              >
                {isSelected && (
                  <span style={{ 
                    position: 'absolute', top: -10, right: 12, 
                    background: '#1a73e8', color: 'white', 
                    fontSize: '0.65rem', fontWeight: 700, 
                    padding: '2px 8px', borderRadius: 12 
                  }}>
                    BEST CANDIDATE
                  </span>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1.2rem', color: '#0f1923' }}>
                    {cand.topology}
                  </div>
                  {isCurrentlyActive && (
                    <Tag color="green">CURRENT</Tag>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: 6 }}>
                  <span style={{ fontSize: '1.8rem', fontWeight: 700, color: isSelected ? '#1a73e8' : '#1e2d3d' }}>
                    {cand.predictedPower.toFixed(2)}
                  </span>
                  <span style={{ fontSize: '0.9rem', color: '#94a3b8' }}>W</span>
                </div>

                <div style={{ fontSize: '0.75rem', color: cand.expectedGainPct > 0 ? '#16a34a' : '#5a6a7a', fontWeight: 600, marginBottom: 8 }}>
                  {cand.expectedGainPct > 0 ? `+${cand.expectedGainPct}% improvement` : cand.expectedGainPct < 0 ? 'Negative Yield' : 'Baseline Reference'}
                </div>

                <div style={{ fontSize: '0.72rem', color: '#64748b', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 8 }}>
                  {cand.reason}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Decision Rules & Verification Thresholds */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="rv-card" style={{ padding: 20 }}>
          <div className="rv-section-title" style={{ marginBottom: 12 }}>Safety & Reconfiguration Rules</div>
          <ul style={{ paddingLeft: 20, fontSize: '0.82rem', color: '#475569', lineHeight: 1.8 }}>
            <li><strong>Break-Before-Make Enforcement:</strong> Master output relay K9 isolates downstream load before topology switching.</li>
            <li><strong>Minimum Gain Threshold:</strong> Reconfiguration only executed if expected recovery exceeds <strong>+10.0%</strong>.</li>
            <li><strong>Relay Settling Window:</strong> 200 ms settling delay between contact release and energizing target paths.</li>
            <li><strong>Rollback Safeguard:</strong> If post-switch actual measurement yields less than +10.0%, automatic rollback to baseline is triggered.</li>
          </ul>
        </div>

        <div className="rv-card" style={{ padding: 20 }}>
          <div className="rv-section-title" style={{ marginBottom: 12 }}>Latest Post-Switch Verification</div>
          {beforeAfter ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.85rem', color: '#475569' }}>Verification Status:</span>
                <Tag color={beforeAfter.verificationStatus === 'PASS' ? 'green' : 'red'}>
                  {beforeAfter.verificationStatus}
                </Tag>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.85rem', color: '#475569' }}>Measured Gain:</span>
                <strong style={{ color: beforeAfter.relativeGainPct >= 10 ? '#16a34a' : '#dc2626' }}>
                  {beforeAfter.relativeGainPct > 0 ? '+' : ''}{beforeAfter.relativeGainPct}%
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.85rem', color: '#475569' }}>Expected vs Actual Error:</span>
                <span>{beforeAfter.predictionErrorPp} pp</span>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#94a3b8', fontSize: '0.85rem' }}>
              No recent switching event. System in steady state.
            </div>
          )}
        </div>
      </div>
    </ScadaLayout>
  );
}
