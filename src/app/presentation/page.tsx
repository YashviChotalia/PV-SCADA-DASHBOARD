'use client';

import React, { useState, useEffect } from 'react';
import ScadaLayout from '@/components/layout/ScadaLayout';
import TopologyGraph from '@/components/topology/TopologyGraph';
import { useScadaStore } from '@/store/useScadaStore';
import { Button, Tag, Row, Col, Tooltip } from 'antd';
import {
  PlayCircleOutlined,
  PauseCircleOutlined,
  ReloadOutlined,
  LeftOutlined,
  RightOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  SearchOutlined,
  BulbOutlined,
  ApiOutlined,
  RiseOutlined,
} from '@ant-design/icons';
import confetti from 'canvas-confetti';

const STORY_STEPS = [
  {
    stepNum: 1,
    title: '1. Normal State',
    shortLabel: 'Normal 6P',
    subtitle: 'Uniform Irradiance',
    icon: CheckCircleOutlined,
    scenario: 'NORMAL' as const,
    topology: '6P' as const,
    description: 'All six PV modules operate under uniform solar irradiance (~980 W/m²). Modules contribute balanced current to the 6P baseline configuration.',
    badgeColor: 'blue',
  },
  {
    stepNum: 2,
    title: '2. Disturbance Detected',
    shortLabel: 'PV5 Shaded',
    subtitle: 'Partial Shading',
    icon: WarningOutlined,
    scenario: 'PARTIAL_SHADING_PV5' as const,
    topology: '6P' as const,
    description: 'Localized obstruction on module PV5 drops its output from 2.16 W to 1.28 W (-39%). In series strings, this creates a severe current bottleneck.',
    badgeColor: 'orange',
  },
  {
    stepNum: 3,
    title: '3. Root-Cause Diagnosis',
    shortLabel: 'Diagnosis',
    subtitle: 'Health Index H_PV5',
    icon: SearchOutlined,
    scenario: 'PARTIAL_SHADING_PV5' as const,
    topology: '6P' as const,
    description: 'The SCADA engine computes Health Index H_PV5 = 0.61. High-severity alarm ALM-PV5-SHADE is raised with suspected cause: localized shading.',
    badgeColor: 'red',
  },
  {
    stepNum: 4,
    title: '4. Candidate Evaluation',
    shortLabel: 'Evaluation',
    subtitle: 'Deterministic Ranking',
    icon: BulbOutlined,
    scenario: 'PARTIAL_SHADING_PV5' as const,
    topology: '6P' as const,
    description: 'Deterministic rule engine simulates candidates: 6P (18.2 W), 2S3P (20.1 W), 3S2P (21.7 W). 3S2P is ranked #1 with +19.2% expected gain.',
    badgeColor: 'purple',
  },
  {
    stepNum: 5,
    title: '5. Safe Reconfiguration',
    shortLabel: 'BBM Switch',
    subtitle: 'Break-Before-Make',
    icon: ApiOutlined,
    scenario: 'SUCCESSFUL_RECONFIGURATION' as const,
    topology: '3S2P' as const,
    description: 'ESP32 controller executes BBM switching: isolates master relay K9, enforces 200ms settling delay, actuates 3S2P matrix, reconnects load.',
    badgeColor: 'cyan',
  },
  {
    stepNum: 6,
    title: '6. Post-Switch Verification',
    shortLabel: 'Verified Gain',
    subtitle: 'Energy Recovery',
    icon: RiseOutlined,
    scenario: 'SUCCESSFUL_RECONFIGURATION' as const,
    topology: '3S2P' as const,
    description: 'Controller measures post-switch power: 18.20 W → 21.40 W (+17.6% actual gain). Gain exceeds +10.0% safety threshold. Verification passes!',
    badgeColor: 'green',
  },
];

export default function PresentationPage() {
  const { setScenario, telemetry, diagnosis, nextTick } = useScadaStore();
  const [currentStep, setCurrentStep] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  // Apply step scenario to store
  useEffect(() => {
    const step = STORY_STEPS[currentStep];
    setScenario(step.scenario);
  }, [currentStep, setScenario]);

  // Telemetry tick
  useEffect(() => {
    const id = setInterval(() => nextTick(), 1000);
    return () => clearInterval(id);
  }, [nextTick]);

  // Confetti on step 6
  useEffect(() => {
    if (currentStep === 5) {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
      });
    }
  }, [currentStep]);

  // Auto-play story timer (5.5s per slide)
  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev < STORY_STEPS.length - 1) return prev + 1;
        setIsAutoPlaying(false);
        return prev;
      });
    }, 5500);
    return () => clearInterval(timer);
  }, [isAutoPlaying]);

  const activeStory = STORY_STEPS[currentStep];

  return (
    <ScadaLayout>
      <div style={{ maxWidth: '100%', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Top Header Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1E2A38', margin: 0, letterSpacing: '-0.01em' }}>
                Interactive Presentation Walkthrough
              </h1>
              <span className="rv-pill success" style={{ fontSize: '0.65rem' }}>
                STAGE {currentStep + 1} OF 6
              </span>
            </div>
            <p style={{ color: '#7A90A7', fontSize: '0.75rem', margin: '2px 0 0 0' }}>
              Deterministic Closed-Loop SCADA: Sensing → Diagnosis → Candidate Evaluation → BBM Switching → Verification
            </p>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Button
              size="small"
              type={isAutoPlaying ? 'default' : 'primary'}
              icon={isAutoPlaying ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
              onClick={() => setIsAutoPlaying(!isAutoPlaying)}
              style={{
                background: isAutoPlaying ? undefined : '#1BA97F',
                borderColor: '#1BA97F',
                fontWeight: 600,
                fontSize: '0.78rem',
              }}
            >
              {isAutoPlaying ? 'Pause Story' : 'Auto-Play Story'}
            </Button>
            <Tooltip title="Restart walkthrough from stage 1">
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => { setCurrentStep(0); setIsAutoPlaying(false); }}
                style={{ fontSize: '0.78rem' }}
              >
                Restart
              </Button>
            </Tooltip>
          </div>
        </div>

        {/* Step Progress Chips */}
        <div
          className="rv-card"
          style={{
            padding: '8px 10px',
            display: 'flex',
            gap: 6,
            overflowX: 'auto',
            alignItems: 'center',
            background: '#ffffff',
            borderRadius: 8,
          }}
        >
          {STORY_STEPS.map((s, idx) => {
            const isActive = currentStep === idx;
            const isPassed = currentStep > idx;
            const Icon = s.icon;

            return (
              <button
                key={s.stepNum}
                onClick={() => { setCurrentStep(idx); setIsAutoPlaying(false); }}
                style={{
                  flex: '1 1 0',
                  minWidth: 100,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: `1.5px solid ${isActive ? '#1BA97F' : isPassed ? '#D4E8E0' : '#EDF1F6'}`,
                  background: isActive ? 'rgba(27,169,127,0.1)' : isPassed ? '#F9FBFB' : '#ffffff',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: isActive ? '#1BA97F' : isPassed ? '#E8F7F2' : '#F0F4F8',
                    color: isActive ? '#ffffff' : isPassed ? '#1BA97F' : '#7A90A7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {isPassed ? '✓' : s.stepNum}
                </div>
                <div style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: isActive ? 700 : 600, color: isActive ? '#1BA97F' : '#1E2A38' }}>
                    {s.shortLabel}
                  </div>
                  <div style={{ fontSize: '0.6rem', color: '#7A90A7' }}>
                    {s.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Responsive Two-Column Layout */}
        <Row gutter={[12, 12]} style={{ alignItems: 'stretch' }}>
          {/* Left: Narrative & Technical Insights Card */}
          <Col xs={24} lg={13}>
            <div
              className="rv-card"
              style={{
                padding: '16px 18px',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="rv-pill success" style={{ fontSize: '0.65rem' }}>
                      STEP {currentStep + 1} OF 6
                    </span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1BA97F', fontFamily: 'monospace' }}>
                      SCENARIO: {activeStory.scenario}
                    </span>
                  </div>
                  <Tag color={activeStory.badgeColor}>
                    {activeStory.subtitle.toUpperCase()}
                  </Tag>
                </div>

                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#1E2A38', margin: '0 0 6px 0', lineHeight: 1.3 }}>
                  {activeStory.title}
                </h2>

                <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.55, margin: '0 0 12px 0' }}>
                  {activeStory.description}
                </p>

                {/* Stage-Specific Insight Panel */}
                {currentStep === 0 && (
                  <div style={{ background: '#E8F7F2', border: '1px solid #A7F3D0', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#065F46', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <CheckCircleOutlined /> Optimal Array Health
                    </div>
                    <div style={{ color: '#047857', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      All 6 modules generating ~2.16 W each with Health Index = 1.00. Total array power: <strong>{telemetry.totalPower.toFixed(2)} W</strong>.
                    </div>
                  </div>
                )}

                {currentStep === 1 && (
                  <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#92400E', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <WarningOutlined /> Mismatch Bottleneck in Action
                    </div>
                    <div style={{ color: '#B45309', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      PV5 power drops to 1.28 W (-39%). In series strings, current is restricted by the weakest module, dragging down overall string output.
                    </div>
                  </div>
                )}

                {currentStep === 2 && (
                  <div style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#991B1B', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <SearchOutlined /> Evidence-Based Root Cause Diagnosis
                    </div>
                    <div style={{ color: '#B91C1C', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      {diagnosis?.evidence || 'Measured 1.28 W vs 2.10 W reference model. Suspected cause: Partial Shading. High severity alarm dispatched.'}
                    </div>
                  </div>
                )}

                {currentStep === 3 && (
                  <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#1E40AF', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <BulbOutlined /> Deterministic Candidate Ranking
                    </div>
                    <div style={{ color: '#1D4ED8', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      6P: 18.2 W | 2S3P: 20.1 W | <strong>3S2P: 21.7 W (Selected for +19.2% expected gain, isolates PV5)</strong>
                    </div>
                  </div>
                )}

                {currentStep === 4 && (
                  <div style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#5B21B6', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <ApiOutlined /> Break-Before-Make Safe Switching Sequence
                    </div>
                    <div style={{ color: '#6D28D9', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      Relay K9 opens load → 200ms settling delay → 15-relay matrix routes 3S2P topology → K9 closes load safely without arcs.
                    </div>
                  </div>
                )}

                {currentStep === 5 && (
                  <div style={{ background: '#E8F7F2', border: '1px solid #A7F3D0', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: '#065F46', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <RiseOutlined /> Verified Power Recovery: +17.6%
                    </div>
                    <div style={{ color: '#047857', fontSize: '0.72rem', marginTop: 3, lineHeight: 1.4 }}>
                      Measured array output recovered from 18.20 W to 21.40 W (+3.20 W). Exceeds +10.0% verification gate. Closed-loop complete!
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation Controls */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  borderTop: '1px solid #EDF1F6',
                }}
              >
                <Button
                  size="small"
                  disabled={currentStep === 0}
                  icon={<LeftOutlined />}
                  onClick={() => { setCurrentStep((p) => p - 1); setIsAutoPlaying(false); }}
                  style={{ fontSize: '0.75rem' }}
                >
                  Previous
                </Button>

                <div style={{ display: 'flex', gap: 4 }}>
                  {STORY_STEPS.map((_, i) => (
                    <div
                      key={i}
                      onClick={() => { setCurrentStep(i); setIsAutoPlaying(false); }}
                      style={{
                        width: currentStep === i ? 16 : 6,
                        height: 6,
                        borderRadius: 3,
                        background: currentStep === i ? '#1BA97F' : '#D4E8E0',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                      }}
                    />
                  ))}
                </div>

                {currentStep === STORY_STEPS.length - 1 ? (
                  <Button
                    size="small"
                    type="primary"
                    icon={<ReloadOutlined />}
                    onClick={() => { setCurrentStep(0); setIsAutoPlaying(false); }}
                    style={{ background: '#1BA97F', borderColor: '#1BA97F', fontSize: '0.75rem', fontWeight: 700 }}
                  >
                    Replay Story
                  </Button>
                ) : (
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => { setCurrentStep((p) => p + 1); setIsAutoPlaying(false); }}
                    style={{ background: '#1BA97F', borderColor: '#1BA97F', fontSize: '0.75rem', fontWeight: 700 }}
                  >
                    Next Stage <RightOutlined />
                  </Button>
                )}
              </div>
            </div>
          </Col>

          {/* Right: Live Topology Graph & Metrics */}
          <Col xs={24} lg={11}>
            <div
              className="rv-card"
              style={{
                padding: '14px 16px',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                  <div className="rv-section-title" style={{ fontSize: '0.85rem' }}>
                    Active Electrical Topology Graph
                  </div>
                  <Tag color="blue" style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                    {telemetry.topology}
                  </Tag>
                </div>

                <TopologyGraph compact={true} />
              </div>

              {/* Metrics Summary Strip */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                  marginTop: 6,
                  paddingTop: 8,
                  borderTop: '1px solid #EDF1F6',
                }}
              >
                <div style={{ background: '#F5F7FA', padding: '6px 8px', borderRadius: 6, textAlign: 'center' }}>
                  <div className="rv-label" style={{ fontSize: '0.65rem' }}>Total Power</div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#1E2A38', marginTop: 1 }}>
                    {telemetry.totalPower.toFixed(2)} W
                  </div>
                </div>
                <div style={{ background: '#F5F7FA', padding: '6px 8px', borderRadius: 6, textAlign: 'center' }}>
                  <div className="rv-label" style={{ fontSize: '0.65rem' }}>Efficiency</div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#1BA97F', marginTop: 1 }}>
                    {telemetry.arrayEfficiency.toFixed(1)}%
                  </div>
                </div>
                <div style={{ background: '#F5F7FA', padding: '6px 8px', borderRadius: 6, textAlign: 'center' }}>
                  <div className="rv-label" style={{ fontSize: '0.65rem' }}>PV5 Health</div>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      color: (telemetry.panels[4]?.healthIndex ?? 1) < 0.75 ? '#FFA726' : '#1BA97F',
                      marginTop: 1,
                    }}
                  >
                    {Math.round((telemetry.panels[4]?.healthIndex ?? 1) * 100)}%
                  </div>
                </div>
              </div>
            </div>
          </Col>
        </Row>
      </div>
    </ScadaLayout>
  );
}

