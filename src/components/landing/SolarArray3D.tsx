'use client';

import React, { useRef, useState, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Html, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';

// ─── PROCEDURAL PHOTOREALISTIC SOLAR CELL TEXTURE GENERATOR ──────
function createSolarCellTexture(isShaded = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // White/light EVA backsheet
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 1024, 1024);

  const cols = 6;
  const rows = 10;
  const gap = 5;
  const marginX = 14;
  const marginY = 14;

  const cellW = (1024 - marginX * 2 - (cols - 1) * gap) / cols;
  const cellH = (1024 - marginY * 2 - (rows - 1) * gap) / rows;
  const cornerCut = 9; // Monocrystalline chamfered corner size

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = marginX + c * (cellW + gap);
      const y = marginY + r * (cellH + gap);

      // Draw monocrystalline wafer cell with chamfered corners
      ctx.beginPath();
      ctx.moveTo(x + cornerCut, y);
      ctx.lineTo(x + cellW - cornerCut, y);
      ctx.lineTo(x + cellW, y + cornerCut);
      ctx.lineTo(x + cellW, y + cellH - cornerCut);
      ctx.lineTo(x + cellW - cornerCut, y + cellH);
      ctx.lineTo(x + cornerCut, y + cellH);
      ctx.lineTo(x, y + cellH - cornerCut);
      ctx.lineTo(x, y + cornerCut);
      ctx.closePath();

      // Deep silicon wafer gradient
      const grad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
      if (isShaded) {
        grad.addColorStop(0, '#78350f');
        grad.addColorStop(0.5, '#92400e');
        grad.addColorStop(1, '#451a03');
      } else {
        grad.addColorStop(0, '#064e3b');
        grad.addColorStop(0.3, '#047857');
        grad.addColorStop(0.7, '#065f46');
        grad.addColorStop(1, '#022c22');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // Anti-reflective subtle crystalline sheen
      ctx.fillStyle = isShaded ? 'rgba(251, 191, 36, 0.08)' : 'rgba(52, 211, 153, 0.12)';
      ctx.fill();

      // Horizontal micro-fingers (conductive silver grid lines)
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.lineWidth = 1;
      const fingerCount = 22;
      for (let f = 1; f < fingerCount; f++) {
        const fy = y + (f * cellH) / fingerCount;
        ctx.beginPath();
        ctx.moveTo(x + 2, fy);
        ctx.lineTo(x + cellW - 2, fy);
        ctx.stroke();
      }

      // Vertical 5-Busbar silver ribbon conductors
      const busbars = [0.18, 0.34, 0.5, 0.66, 0.82];
      ctx.fillStyle = '#f1f5f9';
      for (const bb of busbars) {
        const bx = x + cellW * bb - 1.5;
        ctx.fillRect(bx, y, 3, cellH);

        // Subtle solder tab highlights
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx + 0.5, y, 1.5, cellH);
        ctx.fillStyle = '#f1f5f9';
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

interface PanelProps {
  id: string;
  position: [number, number, number];
  isShaded?: boolean;
  power: number;
  health: number;
  isSelected?: boolean;
  onHover: (id: string | null) => void;
}

function PVModule({ id, position, isShaded = false, power, health, isSelected, onHover }: PanelProps) {
  const meshRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const solarTexture = useMemo(() => createSolarCellTexture(isShaded), [isShaded]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const targetScale = isSelected || hovered ? 1.04 : 1.0;
    meshRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), delta * 6);
  });

  return (
    <group
      ref={meshRef}
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHover(id);
      }}
      onPointerOut={() => {
        setHovered(false);
        onHover(null);
      }}
    >
      {/* Outer Anodized Aluminum Beveled Frame */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.98, 0.08, 1.34]} />
        <meshStandardMaterial
          color="#cbd5e1"
          metalness={0.85}
          roughness={0.25}
        />
      </mesh>

      {/* Frame Inner Recess / Border Lip */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[1.92, 0.06, 1.28]} />
        <meshStandardMaterial
          color="#94a3b8"
          metalness={0.9}
          roughness={0.2}
        />
      </mesh>

      {/* Photovoltaic Silicon Wafer Surface with Procedural Texture */}
      <mesh position={[0, 0.045, 0]}>
        <boxGeometry args={[1.88, 0.015, 1.24]} />
        <meshStandardMaterial
          map={solarTexture}
          roughness={0.15}
          metalness={0.3}
          emissive={isShaded ? '#78350f' : '#064e3b'}
          emissiveIntensity={isShaded ? 0.35 : 0.25}
        />
      </mesh>

      {/* Protective Anti-Reflective Tempered Glass Sheen */}
      <mesh position={[0, 0.055, 0]}>
        <boxGeometry args={[1.88, 0.005, 1.24]} />
        <meshPhysicalMaterial
          color={isShaded ? '#fef3c7' : '#ecfdf5'}
          transparent
          opacity={0.3}
          roughness={0.05}
          metalness={0.1}
          transmission={0.85}
          ior={1.5}
        />
      </mesh>

      {/* Rear Junction Box & MC4 Cable Ports */}
      <group position={[0, -0.05, 0.3]}>
        <mesh>
          <boxGeometry args={[0.22, 0.04, 0.16]} />
          <meshStandardMaterial color="#1e293b" roughness={0.7} />
        </mesh>
        {/* Red / Black DC leads */}
        <mesh position={[-0.06, -0.02, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.08]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0.06, -0.02, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.08]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>

      {/* Warning Beacon if Shaded */}
      {isShaded && (
        <group position={[0, 0.35, 0]}>
          <mesh>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshBasicMaterial color="#f59e0b" />
          </mesh>
          <pointLight color="#f59e0b" intensity={2.0} distance={1.5} />
        </group>
      )}

      {/* 3D Label & Telemetry HUD (Crisp White & Pastel Green) */}
      <Html position={[0, 0.45, 0]} center distanceFactor={7}>
        <div
          style={{
            background: isShaded ? '#FEF3C7' : '#FFFFFF',
            border: `1.5px solid ${isShaded ? '#F59E0B' : '#10B981'}`,
            borderRadius: 8,
            padding: '4px 10px',
            color: '#132E24',
            fontSize: '11px',
            fontFamily: 'monospace',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 16px rgba(16, 185, 129, 0.15)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontWeight: 800, color: isShaded ? '#D97706' : '#059669', fontSize: '11px' }}>
            {id} {isShaded ? '• SHADED' : '• 100%'}
          </div>
          <div style={{ color: '#2D4A3E', fontSize: '10px', marginTop: 1, fontWeight: 600 }}>
            {power.toFixed(2)}W | H:{(health * 100).toFixed(0)}%
          </div>
        </div>
      </Html>
    </group>
  );
}

// ─── INDUSTRIAL MOUNTING RACK & RAILS ─────────────────────────────
function SolarRackingStructure() {
  return (
    <group position={[0, -0.15, 0]}>
      {/* 2 Long Horizontal Aluminum C-Channel Rails */}
      <mesh position={[0, 0, -0.85]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 0.07, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.85]} castShadow receiveShadow>
        <boxGeometry args={[6.8, 0.07, 0.08]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
      </mesh>

      {/* 4 Galvanized Steel Vertical Support Legs */}
      {[-2.8, -0.9, 0.9, 2.8].map((lx, i) => (
        <group key={i} position={[lx, -0.35, 0]}>
          <mesh position={[0, 0, -0.85]}>
            <cylinderGeometry args={[0.035, 0.035, 0.7]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.85]}>
            <cylinderGeometry args={[0.035, 0.035, 0.7]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} />
          </mesh>
          {/* Diagonal Cross Strut */}
          <mesh rotation={[0.7, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 1.8]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Mid-Clamps and End-Clamps on Panels */}
      {[-3.1, -1.05, 1.05, 3.1].map((cx, i) => (
        <group key={i}>
          <mesh position={[cx, 0.06, -0.85]}>
            <boxGeometry args={[0.04, 0.03, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.9} />
          </mesh>
          <mesh position={[cx, 0.06, 0.85]}>
            <boxGeometry args={[0.04, 0.03, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// Glowing Topology Energy Conduits / Buslines
function TopologyConduits({ stage }: { stage: number }) {
  const curvePoints1 = useMemo(() => [
    new THREE.Vector3(-2.3, -0.02, 0.85),
    new THREE.Vector3(0, -0.02, 0.85),
    new THREE.Vector3(2.3, -0.02, 0.85),
  ], []);

  const curvePoints2 = useMemo(() => [
    new THREE.Vector3(-2.3, -0.02, -0.85),
    new THREE.Vector3(0, -0.02, -0.85),
    new THREE.Vector3(2.3, -0.02, -0.85),
  ], []);

  const curve1 = useMemo(() => new THREE.CatmullRomCurve3(curvePoints1), [curvePoints1]);
  const curve2 = useMemo(() => new THREE.CatmullRomCurve3(curvePoints2), [curvePoints2]);

  const geom1 = useMemo(() => new THREE.TubeGeometry(curve1, 32, 0.025, 8, false), [curve1]);
  const geom2 = useMemo(() => new THREE.TubeGeometry(curve2, 32, 0.025, 8, false), [curve2]);

  const matColor = stage === 1 ? '#f59e0b' : '#10b981';

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={geom1}>
        <meshStandardMaterial
          color={matColor}
          emissive={matColor}
          emissiveIntensity={1.2}
          roughness={0.1}
        />
      </mesh>
      <mesh geometry={geom2}>
        <meshStandardMaterial
          color={matColor}
          emissive={matColor}
          emissiveIntensity={1.2}
          roughness={0.1}
        />
      </mesh>
    </group>
  );
}

// Floating Photon Energy Particles
function PhotonField({ count = 100 }: { count?: number }) {
  const points = useMemo(() => {
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * 14;
      p[i * 3 + 1] = (Math.random() - 0.5) * 6;
      p[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    return p;
  }, [count]);

  const pointsRef = useRef<THREE.Points>(null);

  useFrame((state, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.05;
      pointsRef.current.rotation.x += delta * 0.02;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={points}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.05}
        color="#34D399"
        transparent
        opacity={0.5}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function SceneContent({ stage }: { stage: number }) {
  const [hoveredPanel, setHoveredPanel] = useState<string | null>(null);
  const groupRef = useRef<THREE.Group>(null);

  // Subtle Mouse Parallax Follow & Realistic 24° Tilt
  useFrame(({ pointer }, delta) => {
    if (groupRef.current) {
      const baseTilt = 0.42; // ~24 degree realistic rack tilt angle
      const targetRotX = baseTilt + pointer.y * 0.12;
      const targetRotY = (pointer.x * 0.2) - 0.08;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetRotX, delta * 3);
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotY, delta * 3);
    }
  });

  const panelData = [
    { id: 'PV1', pos: [-2.1, 0, -0.85] as [number, number, number], power: 2.16, health: 1.0, isShaded: false },
    { id: 'PV2', pos: [0, 0, -0.85] as [number, number, number], power: 2.15, health: 0.99, isShaded: false },
    { id: 'PV3', pos: [2.1, 0, -0.85] as [number, number, number], power: 2.16, health: 1.0, isShaded: false },
    { id: 'PV4', pos: [-2.1, 0, 0.85] as [number, number, number], power: 2.16, health: 1.0, isShaded: false },
    { id: 'PV5', pos: [0, 0, 0.85] as [number, number, number], power: stage >= 1 ? 1.28 : 2.15, health: stage >= 1 ? 0.61 : 0.99, isShaded: stage >= 1 },
    { id: 'PV6', pos: [2.1, 0, 0.85] as [number, number, number], power: 2.14, health: 0.98, isShaded: false },
  ];

  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 3.6, 6.2]} rotation={[-0.45, 0, 0]} fov={40} />
      
      {/* Lighting Setup for Vibrant Monocrystalline Silicon */}
      <ambientLight intensity={1.3} color="#F0FDF4" />
      <directionalLight position={[6, 14, 8]} intensity={2.8} color="#ffffff" castShadow />
      <directionalLight position={[-6, 10, -4]} intensity={1.0} color="#ecfdf5" />
      <pointLight position={[-4, 3, 2]} color="#10B981" intensity={2.2} />
      <pointLight position={[4, 3, 2]} color="#f59e0b" intensity={1.6} />

      <PhotonField count={100} />

      <Float speed={1.2} rotationIntensity={0.04} floatIntensity={0.1}>
        <group ref={groupRef} position={[0, -0.1, 0]}>
          {panelData.map((p) => (
            <PVModule
              key={p.id}
              id={p.id}
              position={p.pos}
              isShaded={p.isShaded}
              power={p.power}
              health={p.health}
              isSelected={hoveredPanel === p.id}
              onHover={setHoveredPanel}
            />
          ))}

          <SolarRackingStructure />
          <TopologyConduits stage={stage} />
        </group>
      </Float>
    </>
  );
}

export default function SolarArray3D({ stage = 0 }: { stage?: number }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div style={{ width: '100%', height: '100%', minHeight: 480, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F0FDF4', color: '#059669', fontSize: '0.75rem', fontFamily: 'monospace', borderRadius: 16 }}>
        INITIALIZING 3D WEBGL PIPELINE...
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', minHeight: 480, position: 'relative' }}>
      <Canvas
        shadows
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ width: '100%', height: '100%', minHeight: 480, display: 'block', background: 'transparent' }}
      >
        <SceneContent stage={stage} />
      </Canvas>
    </div>
  );
}


