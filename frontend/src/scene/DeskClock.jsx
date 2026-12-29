// frontend/src/scene/DeskClock.jsx
// Zone 2: Minimalist UKIO-style digital desk clock displaying real-time HH:MM, weekday & DD/MM
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { drawDigitalClockCanvas } from './textures.js';

export default function DeskClock({
  position = [-3.35, 0, -2.18],
  rotation = [0, 0.34, 0],
  isNight = false,
  onHover,
}) {
  const [tickNow, setTickNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setTickNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { canvas, ctx, tex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const context = c.getContext('2d');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { canvas: c, ctx: context, tex: t };
  }, []);

  useEffect(() => {
    drawDigitalClockCanvas(ctx, canvas.width, canvas.height, tickNow, isNight);
    tex.needsUpdate = true;
  }, [ctx, canvas, tex, tickNow, isNight]);

  useEffect(() => {
    return () => tex.dispose();
  }, [tex]);

  const timeLabel = tickNow.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateLabel = tickNow.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <group
      position={position}
      rotation={rotation}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'default';
        onHover?.({ kind: 'clock', label: timeLabel, meta: dateLabel });
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover?.(null);
      }}
    >
      {/* Warm ivory matte rounded clock casing (matching UKIO reference photo #4) */}
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.56, 0.72, 0.44]} />
        <meshStandardMaterial color="#e8e0d2" roughness={0.62} metalness={0.05} />
      </mesh>

      {/* Subtle chamfered top button */}
      <mesh position={[0, 0.735, -0.02]}>
        <boxGeometry args={[0.42, 0.03, 0.14]} />
        <meshStandardMaterial color="#d5cbb9" roughness={0.55} />
      </mesh>

      {/* Thin rubber feet */}
      <mesh position={[-0.56, 0.015, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.3]} />
        <meshStandardMaterial color="#423d35" roughness={0.9} />
      </mesh>
      <mesh position={[0.56, 0.015, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.3]} />
        <meshStandardMaterial color="#423d35" roughness={0.9} />
      </mesh>

      {/* Crisp recessed LCD screen face */}
      <mesh position={[0, 0.36, 0.224]}>
        <planeGeometry args={[1.42, 0.6]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}
