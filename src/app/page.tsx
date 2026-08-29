'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import LandingNav from '@/components/landing/LandingNav';
import ParallaxHeroScene from '@/components/landing/ParallaxHeroScene';
import InteractiveCyberMesh from '@/components/landing/InteractiveCyberMesh';
import CustomCursor from '@/components/landing/CustomCursor';
import { useScadaStore } from '@/store/useScadaStore';

export default function LandingPage() {
  const { telemetry } = useScadaStore();

  return (
    <div
      className="rv-landing-root"
      style={{
        backgroundColor: '#F8FAF9',
        color: '#132E24',
        minHeight: '100vh',
        width: '100%',
        overflowX: 'hidden',
        position: 'relative',
        fontFamily: "'Poppins', sans-serif",
      }}
    >
      {/* Interactive Cursor Glow Follower */}
      <CustomCursor />

      {/* Interactive Cyber Energy Mesh Background (Pastel Green & White) */}
      <InteractiveCyberMesh />

      {/* Floating Glassmorphism Navigation Bar */}
      <LandingNav />

      {/* ── HERO SECTION ────────────────────────────────────────── */}
      <section
        id="hero"
        style={{
          minHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          paddingTop: 100,
          paddingBottom: 48,
          paddingLeft: 24,
          paddingRight: 24,
          maxWidth: 1280,
          margin: '0 auto',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Hero Narrative Heading */}
        <div style={{ textAlign: 'center', maxWidth: 880, margin: '0 auto 32px auto' }}>
          <motion.h1
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8 }}
            style={{
              fontSize: 'clamp(2.4rem, 5vw, 3.8rem)',
              fontWeight: 800,
              color: '#132E24',
              lineHeight: 1.15,
              letterSpacing: '-0.02em',
              margin: '0 0 16px 0',
            }}
          >
            Automated Solar <br />
            <span
              style={{
                background: 'linear-gradient(135deg, #10B981 0%, #059669 60%, #34D399 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                display: 'inline-block',
              }}
            >
              Topology Optimization
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
            style={{
              color: '#4A6B5D',
              fontSize: '1rem',
              lineHeight: 1.7,
              maxWidth: 680,
              margin: '0 auto 26px auto',
              fontWeight: 500,
            }}
          >
            REVARQ continuously monitors per-module health, detects localized shading bottlenecks in real time,
            and executes safe break-before-make array reconfiguration to recover lost power.
          </motion.p>

          {/* Action CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.25 }}
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 14 }}
          >
            <Link
              href="/overview"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '14px 30px',
                borderRadius: 14,
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.92rem',
                textDecoration: 'none',
                boxShadow: '0 8px 28px rgba(16, 185, 129, 0.35)',
                transition: 'all 0.25s ease',
              }}
            >
              Launch SCADA Dashboard
            </Link>
            <Link
              href="/presentation"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '14px 26px',
                borderRadius: 14,
                background: '#FFFFFF',
                border: '1.5px solid #D1FAE5',
                color: '#132E24',
                fontWeight: 600,
                fontSize: '0.92rem',
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.06)',
                transition: 'all 0.25s ease',
              }}
            >
              Interactive Walkthrough
            </Link>
          </motion.div>
        </div>

        {/* ── 3D PARALLAX HERO SCENE (Pastel Green & White) ──────── */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.35 }}
        >
          <ParallaxHeroScene />
        </motion.div>
      </section>

      {/* ── SECTION 2: THE MISMATCH BOTTLENECK ─────────────────────── */}
      <section
        id="problem"
        style={{
          padding: '90px 24px',
          borderTop: '1px solid #E2EFE9',
          background: '#FFFFFF',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ maxWidth: 1240, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', maxWidth: 700, margin: '0 auto 54px auto' }}>
            <div style={{ color: '#059669', fontFamily: 'monospace', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700, marginBottom: 8 }}>
              The Physics of Solar Loss
            </div>
            <h2 style={{ fontSize: 'clamp(2rem, 3.8vw, 2.8rem)', fontWeight: 800, color: '#132E24', margin: '0 0 16px 0', letterSpacing: '-0.01em' }}>
              Why A Single Shaded Panel Bottlenecks The Entire Array
            </h2>
            <p style={{ color: '#4A6B5D', fontSize: '0.95rem', lineHeight: 1.7, margin: 0 }}>
              In conventional fixed series strings, the current of the entire circuit is constrained by its weakest link.
              A single 39% shaded module throttles all series-connected healthy modules, causing severe power losses.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 28 }}>
            <div
              style={{
                background: '#FFFFFF',
                border: '1.5px solid #FEE2E2',
                borderRadius: 20,
                padding: 32,
                boxShadow: '0 8px 28px rgba(239, 68, 68, 0.06)',
                transition: 'transform 0.3s ease',
              }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: '#FEE2E2', border: '1px solid #FECACA', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626', marginBottom: 20, fontSize: '0.85rem', fontFamily: 'monospace', fontWeight: 800 }}>
                01
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#132E24', margin: '0 0 12px 0' }}>Series String Current Bottleneck</h3>
              <p style={{ color: '#4A6B5D', fontSize: '0.88rem', lineHeight: 1.7, margin: 0 }}>
                Kirchhoff&apos;s Current Law dictates uniform current through series strings. When PV5 drops to 0.13A due to cloud cover, PV4 and PV6 are artificially choked despite receiving full irradiance.
              </p>
            </div>

            <div
              style={{
                background: '#FFFFFF',
                border: '1.5px solid #FEF3C7',
                borderRadius: 20,
                padding: 32,
                boxShadow: '0 8px 28px rgba(245, 158, 11, 0.06)',
                transition: 'transform 0.3s ease',
              }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: '#FEF3C7', border: '1px solid #FDE68A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706', marginBottom: 20, fontSize: '0.85rem', fontFamily: 'monospace', fontWeight: 800 }}>
                02
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#132E24', margin: '0 0 12px 0' }}>Break-Before-Make Safe Relays</h3>
              <p style={{ color: '#4A6B5D', fontSize: '0.88rem', lineHeight: 1.7, margin: 0 }}>
                Live reconfiguration without isolation causes catastrophic short-circuit arcs. REVARQ utilizes a 15-relay matrix with master contact isolation (K9) and guaranteed 200ms settling delays.
              </p>
            </div>

            <div
              style={{
                background: '#FFFFFF',
                border: '1.5px solid #D1FAE5',
                borderRadius: 20,
                padding: 32,
                boxShadow: '0 8px 28px rgba(16, 185, 129, 0.08)',
                transition: 'transform 0.3s ease',
              }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669', marginBottom: 20, fontSize: '0.85rem', fontFamily: 'monospace', fontWeight: 800 }}>
                03
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#132E24', margin: '0 0 12px 0' }}>Post-Switch Closed-Loop Verification</h3>
              <p style={{ color: '#4A6B5D', fontSize: '0.88rem', lineHeight: 1.7, margin: 0 }}>
                The supervisor never blindly assumes reconfiguration succeeded. It actively validates actual recovery (+17.6%) against the +10.0% safety threshold, executing automatic rollback if gain is unverified.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 3: DETERMINISTIC DECISION PROVENANCE ──────────── */}
      <section
        id="engine"
        style={{
          padding: '90px 24px',
          borderTop: '1px solid #E2EFE9',
          background: '#F8FAF9',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ maxWidth: 1240, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 48, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ color: '#059669', fontFamily: 'monospace', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}>
                Rule Engine & Optimization Logic
              </div>
              <h2 style={{ fontSize: 'clamp(2rem, 3.8vw, 2.8rem)', fontWeight: 800, color: '#132E24', margin: 0, letterSpacing: '-0.01em' }}>
                Explainable Decision Provenance — Not Black-Box AI
              </h2>
              <p style={{ color: '#4A6B5D', fontSize: '0.95rem', lineHeight: 1.7, margin: 0 }}>
                Industrial SCADA operators require absolute determinism. REVARQ employs an explainable 4-step mathematical candidate evaluation pipeline with complete audit traceability for every switching decision.
              </p>

              {/* 4-Step Pipeline Steps */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 10 }}>
                {[
                  { step: '01', title: 'Telemetry Ingestion & Calibration', desc: 'Reads per-panel INA219 current/voltage at 100ms intervals.' },
                  { step: '02', title: 'Health Index Calculation', desc: 'Computes normalized health vector H = [H1...H6] with variance filtering.' },
                  { step: '03', title: 'Topological Matrix Evaluation', desc: 'Simulates 6P, 3S2P, and 2S3P models against KCL current constraints.' },
                  { step: '04', title: 'Break-Before-Make Safe Execution', desc: 'Opens K9 isolation contact, cycles 15 BBM relays, and confirms recovery.' },
                ].map((item) => (
                  <div key={item.step} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: '#ECFDF5', border: '1.5px solid #A7F3D0', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontFamily: 'monospace', fontWeight: 800, flexShrink: 0 }}>
                      {item.step}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#132E24' }}>{item.title}</div>
                      <div style={{ fontSize: '0.82rem', color: '#4A6B5D', marginTop: 2 }}>{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Candidate Evaluation Live Ranking Card */}
            <div
              style={{
                background: '#FFFFFF',
                border: '1.5px solid #D1FAE5',
                borderRadius: 22,
                padding: 28,
                boxShadow: '0 12px 36px rgba(16, 185, 129, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #E2EFE9', paddingBottom: 16, marginBottom: 18 }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#059669', fontWeight: 700 }}>LIVE CANDIDATE RANKING</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#132E24', marginTop: 2 }}>Reconfiguration Arbitrator</div>
                </div>
                <div style={{ fontSize: '0.72rem', fontFamily: 'monospace', fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}>VERIFIED</div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  { rank: 1, name: '3S2P (Selected)', predicted: '12.42 W', gain: '+17.6%', status: 'EXECUTED', color: '#059669', bg: '#ECFDF5', border: '#A7F3D0' },
                  { rank: 2, name: '2S3P (Suboptimal)', predicted: '11.85 W', gain: '+12.2%', status: 'CANDIDATE', color: '#0284C7', bg: '#F0F9FF', border: '#BAE6FD' },
                  { rank: 3, name: '6P (Degraded Base)', predicted: '10.56 W', gain: '0.0%', status: 'REJECTED', color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
                ].map((row) => (
                  <div
                    key={row.rank}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      borderRadius: 12,
                      background: row.bg,
                      border: `1.5px solid ${row.border}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: '0.8rem', fontFamily: 'monospace', fontWeight: 800, color: row.color }}>#{row.rank}</span>
                      <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#132E24' }}>{row.name}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <span style={{ fontSize: '0.85rem', fontFamily: 'monospace', color: '#4A6B5D', fontWeight: 600 }}>{row.predicted}</span>
                      <span style={{ fontSize: '0.85rem', fontFamily: 'monospace', fontWeight: 800, color: row.color }}>{row.gain}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 4: INDUSTRIAL HARDWARE STACK ───────────────────── */}
      <section
        id="hardware"
        style={{
          padding: '90px 24px',
          borderTop: '1px solid #E2EFE9',
          background: '#FFFFFF',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ maxWidth: 1240, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', maxWidth: 700, margin: '0 auto 54px auto' }}>
            <div style={{ color: '#059669', fontFamily: 'monospace', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700, marginBottom: 8 }}>
              Physical Layer Architecture
            </div>
            <h2 style={{ fontSize: 'clamp(2rem, 3.8vw, 2.8rem)', fontWeight: 800, color: '#132E24', margin: '0 0 16px 0' }}>
              Engineered For Robust Field Operation
            </h2>
            <p style={{ color: '#4A6B5D', fontSize: '0.95rem', lineHeight: 1.7, margin: 0 }}>
              Hardware-in-the-loop validated embedded micro-controller stack supporting sub-second telemetry acquisition and arc-free switching.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 }}>
            {[
              { num: '01', title: 'ESP32 Dual-Core RTOS', spec: '240MHz • FreeRTOS', desc: 'Handles sensor I2C polling on Core 0 and WebSocket SCADA telemetry on Core 1.' },
              { num: '02', title: '6× INA219 Shunt Sensors', spec: '12-bit ADC • ±3.2A', desc: 'Precision high-side voltage and current monitoring across every individual PV module.' },
              { num: '03', title: '15-Relay Reconfiguration Matrix', spec: 'Break-Before-Make Safe', desc: 'Gold-plated mechanical relays configured with interlocking logic to eliminate short-circuit loops.' },
              { num: '04', title: 'Hardware Isolation (K9)', spec: 'Master Isolation Cutoff', desc: 'Galvanic contactor disconnects inverter input during relay transitions to suppress inductive arcs.' },
            ].map((hw, idx) => (
              <div
                key={idx}
                style={{
                  background: '#FFFFFF',
                  border: '1.5px solid #E2EFE9',
                  borderRadius: 18,
                  padding: 26,
                  boxShadow: '0 6px 20px rgba(16, 185, 129, 0.05)',
                  transition: 'all 0.3s ease',
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 10, background: '#ECFDF5', border: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669', marginBottom: 16, fontSize: '0.78rem', fontFamily: 'monospace', fontWeight: 800 }}>
                  {hw.num}
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#132E24', margin: '0 0 4px 0' }}>{hw.title}</h4>
                <div style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#059669', fontWeight: 700, marginBottom: 10 }}>{hw.spec}</div>
                <p style={{ color: '#4A6B5D', fontSize: '0.82rem', lineHeight: 1.6, margin: 0 }}>{hw.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────────── */}
      <footer
        style={{
          padding: '50px 24px',
          borderTop: '1px solid #E2EFE9',
          background: '#F8FAF9',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-transparent.png" alt="REVARQ Logo" style={{ height: 38, objectFit: 'contain' }} />
          </div>

          <div style={{ display: 'flex', gap: 24, fontSize: '0.82rem', color: '#4A6B5D' }}>
            <Link href="/overview" style={{ color: '#2D4A3E', textDecoration: 'none', fontWeight: 600 }}>SCADA Dashboard</Link>
            <Link href="/presentation" style={{ color: '#2D4A3E', textDecoration: 'none', fontWeight: 600 }}>Presentation Mode</Link>
            <Link href="/live" style={{ color: '#2D4A3E', textDecoration: 'none', fontWeight: 600 }}>Live Telemetry</Link>
            <Link href="/topology" style={{ color: '#2D4A3E', textDecoration: 'none', fontWeight: 600 }}>Topology Graph</Link>
          </div>

          <div style={{ fontSize: '0.78rem', color: '#5A7C6E', fontFamily: 'monospace' }}>
            © 2026 REVARQ PV-SCADA • Adaptive Energy. Reconfigured.
          </div>
        </div>
      </footer>
    </div>
  );
}
