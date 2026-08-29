'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useScadaStore } from '@/store/useScadaStore';

// Dynamically import 3D Canvas
const SolarArray3D = dynamic(() => import('@/components/landing/SolarArray3D'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '100%', minHeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a1017', color: '#1BA97F', fontFamily: 'monospace', fontSize: '0.75rem' }}>
      INITIALIZING 3D WEBGL SHADER PIPELINE...
    </div>
  ),
});

export default function ParallaxHeroScene() {
  const { telemetry, setScenario } = useScadaStore();
  const [activeStage, setActiveStage] = useState(0); // 0: Optimal 6P, 1: Shading PV5, 2: Reconfig 3S2P
  const [timeFilter, setTimeFilter] = useState<'LIVE' | '1H' | '24H' | '7D'>('LIVE');
  const [currentTime, setCurrentTime] = useState('04:32:15');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(now.toTimeString().split(' ')[0]);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  // Mouse Parallax Springs
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { damping: 25, stiffness: 120 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const rotateX = useTransform(smoothY, [-0.5, 0.5], [5, -5]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-6, 6]);

  const card1X = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const card1Y = useTransform(smoothY, [-0.5, 0.5], [-8, 8]);

  const card2X = useTransform(smoothX, [-0.5, 0.5], [10, -10]);
  const card2Y = useTransform(smoothY, [-0.5, 0.5], [-8, 8]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleStageSelect = (stageIdx: number) => {
    setActiveStage(stageIdx);
    if (stageIdx === 0) setScenario('NORMAL');
    if (stageIdx === 1) setScenario('PARTIAL_SHADING_PV5');
    if (stageIdx === 2) setScenario('SUCCESSFUL_RECONFIGURATION');
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: 24,
        overflow: 'hidden',
        perspective: 1200,
        boxShadow: '0 20px 50px rgba(16, 185, 129, 0.12), 0 0 0 1px #D1FAE5',
        background: 'radial-gradient(ellipse at 50% 50%, #F0FDF4 0%, #E6F4EA 50%, #F8FAF9 100%)',
      }}
    >
      <motion.div
        style={{
          position: 'relative',
          width: '100%',
          minHeight: 620,
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Subtle Pastel Grid Matrix Pattern */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `
              linear-gradient(to right, rgba(16, 185, 129, 0.06) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(16, 185, 129, 0.06) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />

        {/* Ambient Top Glow */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: '20%',
            right: '20%',
            height: 200,
            background: 'radial-gradient(ellipse at 50% 0%, rgba(16, 185, 129, 0.15) 0%, rgba(248, 250, 249, 0) 70%)',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />

        {/* ── CARD 1: TOP-LEFT PV PLANT OVERVIEW ──────────────────── */}
        <motion.div
          style={{
            position: 'absolute',
            top: 20,
            left: 20,
            x: card1X,
            y: card1Y,
            zIndex: 10,
            width: 230,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1.5px solid #D1FAE5',
            borderRadius: 16,
            padding: '14px 16px',
            boxShadow: '0 12px 32px rgba(16, 185, 129, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#059669', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
              PV PLANT OVERVIEW
            </span>
            <span style={{ fontSize: '0.65rem', fontFamily: 'monospace', color: '#10B981', fontWeight: 700 }}>ARRAY 1</span>
          </div>

          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: '0.65rem', color: '#5A7C6E', textTransform: 'uppercase', fontWeight: 600 }}>System Health</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: activeStage === 1 ? '#D97706' : '#059669', fontFamily: 'monospace' }}>
              {activeStage === 1 ? '73.4%' : '99.7%'}
            </div>
          </div>

          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: '0.65rem', color: '#5A7C6E', textTransform: 'uppercase', fontWeight: 600 }}>Array Power</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10B981', fontFamily: 'monospace' }}>
              {telemetry.totalPower.toFixed(2)} <span style={{ fontSize: '0.75rem', color: '#5A7C6E' }}>W</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingTop: 8, borderTop: '1px solid #E2EFE9' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: activeStage === 1 ? '#F59E0B' : '#10B981',
                display: 'inline-block',
                boxShadow: `0 0 8px ${activeStage === 1 ? '#F59E0B' : '#10B981'}`,
              }}
            />
            <span style={{ fontSize: '0.7rem', color: '#132E24', fontWeight: 700 }}>
              {activeStage === 1 ? 'SHADING DETECTED' : 'NORMAL OPERATION'}
            </span>
          </div>
        </motion.div>

        {/* ── CARD 2: TOP-RIGHT LIVE SCADA WAVEFORM FEED ─────────── */}
        <motion.div
          style={{
            position: 'absolute',
            top: 20,
            right: 20,
            x: card2X,
            y: card2Y,
            zIndex: 10,
            width: 260,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1.5px solid #D1FAE5',
            borderRadius: 16,
            padding: '14px 16px',
            boxShadow: '0 12px 32px rgba(16, 185, 129, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: '#059669', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
              LIVE SCADA FEED
            </span>
            <span style={{ fontSize: '0.62rem', fontFamily: 'monospace', color: '#10B981', fontWeight: 800 }}>LIVE</span>
          </div>

          {/* Time Filter Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
            {(['LIVE', '1H', '24H', '7D'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTimeFilter(t)}
                style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  fontSize: '0.62rem',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: timeFilter === t ? '#10B981' : '#F0FDF4',
                  color: timeFilter === t ? '#FFFFFF' : '#059669',
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Live Waveform SVG Chart */}
          <div style={{ height: 50, width: '100%', marginBottom: 8 }}>
            <svg viewBox="0 0 200 50" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              <defs>
                <linearGradient id="feedGlowPastel" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d={
                  activeStage === 1
                    ? 'M0,22 Q30,42 60,32 T120,44 T180,38 L200,40 L200,50 L0,50 Z'
                    : 'M0,26 Q30,12 60,22 T120,15 T180,18 L200,15 L200,50 L0,50 Z'
                }
                fill="url(#feedGlowPastel)"
              />
              <path
                d={
                  activeStage === 1
                    ? 'M0,22 Q30,42 60,32 T120,44 T180,38 L200,40'
                    : 'M0,26 Q30,12 60,22 T120,15 T180,18 L200,15'
                }
                fill="none"
                stroke={activeStage === 1 ? '#F59E0B' : '#10B981'}
                strokeWidth="2.5"
              />
            </svg>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.64rem', fontFamily: 'monospace' }}>
            <span style={{ color: '#059669', fontWeight: 700 }}>● P_ARRAY: {telemetry.totalPower.toFixed(2)}W</span>
            <span style={{ color: '#10B981', fontWeight: 700 }}>● EFF: 98.4%</span>
          </div>
        </motion.div>

        {/* ── CARD 3: BOTTOM-LEFT SOE EVENT / RELAY AUDIT LOGS ───── */}
        <motion.div
          style={{
            position: 'absolute',
            bottom: 84,
            left: 20,
            zIndex: 10,
            width: 260,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            border: '1.5px solid #D1FAE5',
            borderRadius: 14,
            padding: '12px 14px',
            boxShadow: '0 10px 28px rgba(16, 185, 129, 0.08)',
          }}
          className="hidden md:block"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.65rem', fontFamily: 'monospace', color: '#059669', fontWeight: 700 }}>
              SOE AUDIT LOGS
            </span>
            <span style={{ fontSize: '0.65rem', fontFamily: 'monospace', color: '#10B981', fontWeight: 700 }}>{currentTime}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.64rem', fontFamily: 'monospace' }}>
            <div style={{ color: '#2D4A3E', borderLeft: '2px solid #10B981', paddingLeft: 6 }}>
              [INA219] All 6 modules calibrated (100ms)
            </div>
            {activeStage >= 1 && (
              <div style={{ color: '#D97706', borderLeft: '2px solid #F59E0B', paddingLeft: 6 }}>
                [WARN] PV5 Shading Bottleneck: I=0.13A
              </div>
            )}
            {activeStage === 2 && (
              <div style={{ color: '#059669', borderLeft: '2px solid #10B981', paddingLeft: 6, fontWeight: 700 }}>
                [EXEC] 3S2P Reconfig: Relays K1-K15 safe BBM
              </div>
            )}
          </div>
        </motion.div>

        {/* ── CENTER: INTERACTIVE 3D PHOTOVOLTAIC ARRAY CANVAS ──── */}
        <div style={{ position: 'relative', height: 520, width: '100%', zIndex: 5 }}>
          <SolarArray3D stage={activeStage} />
        </div>

        {/* ── BOTTOM DOCKED INTERACTIVE SCENARIO CONTROLS ────────── */}
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: 14,
            right: 14,
            zIndex: 15,
            background: 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1.5px solid #D1FAE5',
            borderRadius: 18,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            boxShadow: '0 12px 32px rgba(16, 185, 129, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#ECFDF5', border: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669', fontSize: '0.72rem', fontFamily: 'monospace', fontWeight: 800 }}>
              PV
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#132E24' }}>
                DYNAMIC TOPOLOGY SIMULATOR
              </div>
              <div style={{ fontSize: '0.68rem', color: '#5A7C6E', fontFamily: 'monospace' }}>
                Active: <strong style={{ color: '#059669' }}>{telemetry.topology}</strong> • Relays: 15 BBM • Gain: <strong style={{ color: '#D97706' }}>+17.6%</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => handleStageSelect(0)}
              style={{
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: '0.78rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s',
                background: activeStage === 0 ? '#10B981' : '#F0FDF4',
                color: activeStage === 0 ? '#FFFFFF' : '#059669',
                boxShadow: activeStage === 0 ? '0 4px 16px rgba(16, 185, 129, 0.35)' : 'none',
              }}
            >
              1. Optimal (6P)
            </button>
            <button
              onClick={() => handleStageSelect(1)}
              style={{
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: '0.78rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s',
                background: activeStage === 1 ? '#F59E0B' : '#FEF3C7',
                color: activeStage === 1 ? '#FFFFFF' : '#D97706',
                boxShadow: activeStage === 1 ? '0 4px 16px rgba(245, 158, 11, 0.35)' : 'none',
              }}
            >
              2. Shading (PV5)
            </button>
            <button
              onClick={() => handleStageSelect(2)}
              style={{
                padding: '8px 16px',
                borderRadius: 10,
                fontSize: '0.78rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.2s',
                background: activeStage === 2 ? '#10B981' : '#F0FDF4',
                color: activeStage === 2 ? '#FFFFFF' : '#059669',
                boxShadow: activeStage === 2 ? '0 4px 16px rgba(16, 185, 129, 0.35)' : 'none',
              }}
            >
              3. Reconfig (3S2P)
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
