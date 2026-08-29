'use client';

import React from 'react';
import Link from 'next/link';
import { useScadaStore } from '@/store/useScadaStore';

export default function LandingNav() {
  const { telemetry } = useScadaStore();

  return (
    <header style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, padding: '16px 24px' }}>
      <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255, 255, 255, 0.94)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', border: '1.5px solid #D1FAE5', borderRadius: 18, padding: '10px 22px', boxShadow: '0 10px 30px rgba(16, 185, 129, 0.08)' }}>
        {/* Logo */}
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-transparent.png"
            alt="REVARQ"
            style={{ height: 40, objectFit: 'contain', display: 'block' }}
          />
        </Link>

        {/* Navigation Anchors */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: 28 }} className="hidden md:flex">
          <a href="#hero" style={{ color: '#2D4A3E', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none', transition: 'color 0.2s' }}>
            Overview
          </a>
          <a href="#problem" style={{ color: '#2D4A3E', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none', transition: 'color 0.2s' }}>
            Mismatch Problem
          </a>
          <a href="#engine" style={{ color: '#2D4A3E', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none', transition: 'color 0.2s' }}>
            Rule Engine
          </a>
          <a href="#hardware" style={{ color: '#2D4A3E', fontSize: '0.82rem', fontWeight: 600, textDecoration: 'none', transition: 'color 0.2s' }}>
            Hardware Stack
          </a>
        </nav>

        {/* Live Array Output Pill + Launch CTA */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: '0.75rem', fontFamily: 'monospace' }} className="hidden sm:flex">
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} className="animate-ping" />
            <span style={{ color: '#5A7C6E' }}>P_ARRAY:</span>
            <span style={{ color: '#059669', fontWeight: 800 }}>{telemetry.totalPower.toFixed(2)} W</span>
          </div>

          <Link
            href="/overview"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: 12,
              background: 'linear-gradient(135deg, #10B981, #059669)',
              color: '#FFFFFF',
              fontSize: '0.82rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
              transition: 'all 0.2s',
            }}
          >
            Launch SCADA
          </Link>
        </div>
      </div>
    </header>
  );
}
