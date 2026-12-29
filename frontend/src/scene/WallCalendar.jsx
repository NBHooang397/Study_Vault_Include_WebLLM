// frontend/src/scene/WallCalendar.jsx
// Zone 1: Real-time Vintage Kraft-Tab Wall Calendar with live Deadline countdown
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { computeDaysUntil, drawCalendarCanvas } from './textures.js';

export default function WallCalendar({
  position = [-7.85, 2.95, -9.02],
  now,
  deadline,
  onOpenDeadline,
  onHover,
  reducedMotion,
}) {
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const { canvas, ctx, tex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 768;
    const context = c.getContext('2d');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { canvas: c, ctx: context, tex: t };
  }, []);

  useEffect(() => {
    drawCalendarCanvas(ctx, canvas.width, canvas.height, now, deadline);
    tex.needsUpdate = true;
  }, [ctx, canvas, tex, now, deadline]);

  useEffect(() => {
    return () => tex.dispose();
  }, [tex]);

  useEffect(() => {
    if (!ref.current) return;
    const tz = hovered ? position[2] + 0.12 : position[2];
    if (reducedMotion) {
      ref.current.position.z = tz;
      return;
    }
    gsap.to(ref.current.position, { z: tz, duration: 0.22, ease: 'power2.out', overwrite: true });
  }, [hovered, position, reducedMotion]);

  const daysLeft = computeDaysUntil(deadline?.date, now);
  const meta =
    daysLeft !== null
      ? daysLeft > 0
        ? `${deadline.title || 'Deadline'} · Còn ${daysLeft} ngày`
        : daysLeft === 0
        ? `${deadline.title || 'Deadline'} · Hôm nay!`
        : `${deadline.title || 'Deadline'} · Quá hạn ${Math.abs(daysLeft)} ngày`
      : 'Bấm để đặt ngày Deadline';

  return (
    <group
      ref={ref}
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHover?.({ kind: 'calendar', label: 'Lịch học tập', meta });
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHover?.(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHover?.(null);
        onOpenDeadline?.();
      }}
    >
      {/* Subtle cardboard backing thickness */}
      <mesh position={[0, 0, -0.025]} castShadow receiveShadow>
        <boxGeometry args={[2.16, 3.22, 0.04]} />
        <meshStandardMaterial color="#b4a081" roughness={0.9} />
      </mesh>
      {/* Live calendar artwork face */}
      <mesh position={[0, 0, 0.004]}>
        <planeGeometry args={[2.14, 3.2]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}
