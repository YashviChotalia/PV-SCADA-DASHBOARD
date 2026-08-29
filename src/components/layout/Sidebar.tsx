'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Tooltip } from 'antd';
import { useScadaStore } from '@/store/useScadaStore';

const NAV = [
  {
    section: 'MAIN',
    items: [
      { key: 'overview',     label: 'Overview',           href: '/overview'     },
      { key: 'live',         label: 'Live SCADA',         href: '/live'         },
      { key: 'topology',     label: 'Topology Graph',     href: '/topology'     },
      { key: 'panels',       label: 'PV Modules',         href: '/panels'       },
    ],
  },
  {
    section: 'MONITORING',
    items: [
      { key: 'alarms',       label: 'Alarms',             href: '/alarms',      badge: true },
      { key: 'events',       label: 'SOE Audit Log',      href: '/events'       },
      { key: 'analytics',    label: 'Analytics',          href: '/analytics'    },
    ],
  },
  {
    section: 'INTELLIGENCE',
    items: [
      { key: 'optimization', label: 'Decision Provenance', href: '/optimization' },
      { key: 'simulation',   label: 'Simulation',          href: '/simulation'   },
      { key: 'presentation', label: 'Presentation Mode',   href: '/presentation' },
    ],
  },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen?: boolean;
  onOverlayClick?: () => void;
}

export default function Sidebar({ collapsed, onToggle, mobileOpen, onOverlayClick }: SidebarProps) {
  const pathname = usePathname();
  const { alarms, telemetry } = useScadaStore();
  const activeAlarms = alarms.filter(a => a.status === 'ACTIVE').length;

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={`rv-sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={onOverlayClick}
      />

      <aside className={`rv-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        {/* Logo */}
        <div className="rv-sidebar-logo" style={{ padding: '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {!collapsed ? (
            <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-transparent.png"
                alt="REVARQ Logo"
                style={{ height: 42, maxWidth: '100%', objectFit: 'contain', display: 'block' }}
              />
            </Link>
          ) : (
            <Link href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-transparent.png"
                alt="REVARQ Logo"
                style={{ height: 32, width: 32, objectFit: 'cover', borderRadius: 6 }}
              />
            </Link>
          )}
        </div>

        {/* Nav */}
        <nav className="rv-sidebar-nav">
          {NAV.map(group => (
            <div key={group.section} style={{ marginBottom: 6 }}>
              {!collapsed && <div className="rv-nav-section-label">{group.section}</div>}
              {group.items.map(item => {
                              const isActive = pathname === item.href || (pathname === '/' && item.href === '/overview');
                
                const linkContent = (
                  <Link
                    href={item.href}
                    className={`rv-nav-item ${isActive ? 'active' : ''}`}
                    style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}
                  >
                    {!collapsed && <span className="rv-nav-item-label">{item.label}</span>}
                    {!collapsed && item.badge && activeAlarms > 0 && (
                      <span className="rv-nav-badge">{activeAlarms}</span>
                    )}
                  </Link>
                );

                if (collapsed) {
                  return (
                    <Tooltip key={item.key} title={item.label} placement="right">
                      {linkContent}
                    </Tooltip>
                  );
                }

                return <React.Fragment key={item.key}>{linkContent}</React.Fragment>;
              })}
            </div>
          ))}
        </nav>

        {/* System summary footer — hidden when collapsed */}
        {!collapsed && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid #E2EFE9', flexShrink: 0 }}>
            <div style={{ background: '#ECFDF5', borderRadius: 10, padding: '10px 12px', border: '1px solid #A7F3D0' }}>
              <div style={{ fontSize: '0.65rem', color: '#059669', marginBottom: 6, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Operational State
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#4A6B5D', marginBottom: 4 }}>
                <span>Topology</span>
                <strong style={{ color: '#059669', fontFamily: 'monospace' }}>{telemetry.topology}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#4A6B5D', marginBottom: 4 }}>
                <span>Live Power</span>
                <strong style={{ color: '#132E24' }}>{telemetry.totalPower.toFixed(2)} W</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#4A6B5D' }}>
                <span>Controller</span>
                <strong style={{ color: telemetry.commsHealth === 'CONNECTED' ? '#059669' : '#EF4444' }}>
                  {telemetry.commsHealth}
                </strong>
              </div>
            </div>
          </div>
        )}

      </aside>
    </>
  );
}
