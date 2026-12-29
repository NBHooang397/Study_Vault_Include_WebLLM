// frontend/src/scene/LabWindow.jsx
// Zone 3: Enlarged mullioned lab window with dynamic animated outdoor scenery
// (sunny clouds, rain, falling autumn leaves, flying birds) & real-time Day/Night sky
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const WEATHER_LABELS = {
  sunny: 'Nắng dịu & mây trôi',
  rain: 'Mưa ngoài trời',
  leaves: 'Lá thu rơi',
  birds: 'Chim bay qua khung cửa',
};

function createSkyTexture(isNight, weather) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 320);

  if (isNight) {
    if (weather === 'rain') {
      g.addColorStop(0, '#0f1726');
      g.addColorStop(0.65, '#1d2b40');
      g.addColorStop(1, '#26374b');
    } else {
      g.addColorStop(0, '#101a30');
      g.addColorStop(0.55, '#1e3054');
      g.addColorStop(1, '#314568');
    }
  } else if (weather === 'rain') {
    g.addColorStop(0, '#8596a3');
    g.addColorStop(0.65, '#aebac2');
    g.addColorStop(1, '#cfd6d8');
  } else if (weather === 'leaves') {
    g.addColorStop(0, '#8ab4d0');
    g.addColorStop(0.55, '#f0d8b2');
    g.addColorStop(1, '#f7e6c4');
  } else {
    g.addColorStop(0, '#78b0d8');
    g.addColorStop(0.55, '#c8e4ef');
    g.addColorStop(1, '#fff3d6');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);

  if (isNight) {
    // Twinkling stars
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 97) % 490) + 10;
      const sy = ((i * 53) % 190) + 10;
      const sr = i % 5 === 0 ? 2.1 : 1.2;
      ctx.fillStyle = `rgba(255, 250, 224, ${0.45 + (i % 4) * 0.14})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crescent moon
    if (weather !== 'rain') {
      ctx.fillStyle = '#fdf2c8';
      ctx.beginPath();
      ctx.arc(388, 76, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#192a49';
      ctx.beginPath();
      ctx.arc(400, 70, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'sunny' || weather === 'birds') {
    // Soft sun halo
    const sr = ctx.createRadialGradient(135, 78, 8, 135, 78, 92);
    sr.addColorStop(0, 'rgba(255, 248, 214, 0.96)');
    sr.addColorStop(0.35, 'rgba(255, 238, 178, 0.45)');
    sr.addColorStop(1, 'rgba(255, 238, 178, 0)');
    ctx.fillStyle = sr;
    ctx.fillRect(30, 0, 220, 190);
  }

  // Distant rolling hill & tree silhouettes
  ctx.fillStyle = isNight ? '#192626' : weather === 'rain' ? '#637672' : '#6f8b6f';
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.quadraticCurveTo(130, 222, 265, 252);
  ctx.quadraticCurveTo(395, 216, 512, 248);
  ctx.lineTo(512, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isNight ? '#121c1c' : weather === 'rain' ? '#4d605d' : '#536d53';
  ctx.beginPath();
  ctx.moveTo(0, 278);
  ctx.quadraticCurveTo(180, 246, 340, 274);
  ctx.quadraticCurveTo(440, 254, 512, 276);
  ctx.lineTo(512, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function LabWindow({
  position = [-2.55, 3.05, -9.08],
  woodTex,
  isNight,
  weather,
  onCycleWeather,
  onHover,
  reducedMotion,
}) {
  const rainRef = useRef([]);
  const leavesRef = useRef([]);
  const birdsRef = useRef([]);
  const cloudsRef = useRef([]);

  const skyTex = useMemo(() => createSkyTexture(isNight, weather), [isNight, weather]);
  useEffect(() => () => skyTex.dispose(), [skyTex]);

  // Deterministic particle seeds
  const rainSeeds = useMemo(
    () => Array.from({ length: 44 }, (_, i) => ({
      x: ((i * 37) % 660) / 100 - 3.3,
      y: ((i * 73) % 390) / 100 - 1.95,
      speed: 3.4 + (i % 5) * 0.55,
    })),
    []
  );
  const leafSeeds = useMemo(
    () => Array.from({ length: 18 }, (_, i) => ({
      x: ((i * 61) % 660) / 100 - 3.3,
      y: ((i * 89) % 390) / 100 - 1.95,
      speed: 0.55 + (i % 4) * 0.14,
      color: ['#c96f2d', '#b58429', '#a64d2b', '#d9a441'][i % 4],
      phase: i * 1.1,
    })),
    []
  );
  const birdSeeds = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({
      x: -3.6 + i * 1.15,
      y: 0.55 + (i % 3) * 0.36 - (i % 2) * 0.18,
      speed: 0.62 + (i % 3) * 0.16,
      phase: i * 0.9,
      scale: 0.72 + (i % 3) * 0.18,
    })),
    []
  );

  useFrame(({ clock }, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    // Drifting clouds
    cloudsRef.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.x += (0.14 + i * 0.04) * dt;
      if (mesh.position.x > 3.6) mesh.position.x = -3.6;
    });

    // Animated slanting raindrops
    if (weather === 'rain') {
      rainRef.current.forEach((mesh, i) => {
        if (!mesh) return;
        const s = rainSeeds[i];
        mesh.position.y -= s.speed * dt;
        mesh.position.x -= s.speed * 0.22 * dt;
        if (mesh.position.y < -2.0) {
          mesh.position.y = 2.0;
          mesh.position.x = s.x;
        }
      });
    }

    // Animated tumbling autumn leaves
    if (weather === 'leaves') {
      leavesRef.current.forEach((mesh, i) => {
        if (!mesh) return;
        const s = leafSeeds[i];
        mesh.position.y -= s.speed * dt;
        mesh.position.x += (0.48 + Math.sin(t * 1.4 + s.phase) * 0.42) * dt;
        mesh.rotation.z = Math.sin(t * 2.1 + s.phase) * 0.65;
        if (mesh.position.y < -2.05 || mesh.position.x > 3.55) {
          mesh.position.y = 2.05;
          mesh.position.x = ((i * 53) % 520) / 100 - 3.4;
        }
      });
    }

    // Animated gliding & flapping birds
    if (weather === 'birds' || (weather === 'sunny' && !isNight)) {
      birdsRef.current.forEach((grp, i) => {
        if (!grp) return;
        const s = birdSeeds[i];
        grp.position.x += s.speed * dt;
        grp.position.y = s.y + Math.sin(t * 2.2 + s.phase) * 0.1;
        if (grp.position.x > 3.85) grp.position.x = -3.85;
        const flap = Math.sin(t * 7.5 + s.phase) * 0.42;
        if (grp.children[0]) grp.children[0].rotation.z = flap;
        if (grp.children[1]) grp.children[1].rotation.z = -flap;
      });
    }
  });

  const hoveredRef = useRef(false);

  const emitHover = (nextWeather = weather) => {
    const lightMeta = isNight
      ? 'Ban đêm (đèn điện)'
      : nextWeather === 'rain'
      ? 'Ban ngày (ánh sáng dịu)'
      : 'Ban ngày (nắng cửa sổ)';
    onHover?.({
      kind: 'window',
      label: `Cửa sổ phòng lab · ${WEATHER_LABELS[nextWeather] || nextWeather}`,
      meta: `${lightMeta} · Bấm để đổi cảnh`,
    });
  };

  useEffect(() => {
    if (hoveredRef.current) emitHover(weather);
  }, [weather, isNight]);

  const W = 7.2;
  const H = 4.05;

  return (
    <group
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        hoveredRef.current = true;
        document.body.style.cursor = 'pointer';
        emitHover(weather);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
        onHover?.(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onCycleWeather?.();
      }}
    >
      {/* Sky backdrop inside window recess */}
      <mesh position={[0, 0, -0.08]}>
        <planeGeometry args={[W - 0.16, H - 0.16]} />
        <meshBasicMaterial key={`${isNight}-${weather}`} map={skyTex} toneMapped={false} />
      </mesh>

      {/* Soft drifting clouds */}
      {!isNight && (
        <>
          <mesh
            ref={(el) => (cloudsRef.current[0] = el)}
            position={[-1.4, 1.05, -0.05]}
          >
            <planeGeometry args={[1.9, 0.52]} />
            <meshBasicMaterial
              color={weather === 'rain' ? '#cfd6d9' : '#fffaf0'}
              transparent
              opacity={weather === 'rain' ? 0.65 : 0.72}
            />
          </mesh>
          <mesh
            ref={(el) => (cloudsRef.current[1] = el)}
            position={[1.5, 0.68, -0.05]}
          >
            <planeGeometry args={[2.2, 0.58]} />
            <meshBasicMaterial
              color={weather === 'rain' ? '#c2cbd0' : '#fffaf0'}
              transparent
              opacity={weather === 'rain' ? 0.6 : 0.65}
            />
          </mesh>
        </>
      )}

      {/* Raindrops */}
      {weather === 'rain' &&
        rainSeeds.map((s, i) => (
          <mesh
            key={i}
            ref={(el) => (rainRef.current[i] = el)}
            position={[s.x, s.y, -0.02]}
            rotation={[0, 0, -0.22]}
          >
            <planeGeometry args={[0.028, 0.34]} />
            <meshBasicMaterial color={isNight ? '#a7c2db' : '#e6f0f5'} transparent opacity={0.62} />
          </mesh>
        ))}

      {/* Falling autumn leaves */}
      {weather === 'leaves' &&
        leafSeeds.map((s, i) => (
          <mesh
            key={i}
            ref={(el) => (leavesRef.current[i] = el)}
            position={[s.x, s.y, -0.02]}
          >
            <planeGeometry args={[0.16, 0.1]} />
            <meshBasicMaterial color={s.color} side={THREE.DoubleSide} />
          </mesh>
        ))}

      {/* Flying bird silhouettes */}
      {(weather === 'birds' || (weather === 'sunny' && !isNight)) &&
        birdSeeds.slice(0, weather === 'birds' ? 6 : 2).map((s, i) => (
          <group
            key={i}
            ref={(el) => (birdsRef.current[i] = el)}
            position={[s.x, s.y, -0.02]}
            scale={s.scale}
          >
            <mesh position={[-0.1, 0, 0]}>
              <boxGeometry args={[0.2, 0.032, 0.01]} />
              <meshBasicMaterial color={isNight ? '#dce6f5' : '#2e3832'} />
            </mesh>
            <mesh position={[0.1, 0, 0]}>
              <boxGeometry args={[0.2, 0.032, 0.01]} />
              <meshBasicMaterial color={isNight ? '#dce6f5' : '#2e3832'} />
            </mesh>
          </group>
        ))}

      {/* Walnut window frame & 3x2 mullions */}
      <mesh position={[0, H / 2, 0.08]}>
        <boxGeometry args={[W + 0.28, 0.2, 0.22]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[0, -H / 2, 0.1]}>
        <boxGeometry args={[W + 0.36, 0.24, 0.28]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[-W / 2, 0, 0.08]}>
        <boxGeometry args={[0.2, H + 0.16, 0.22]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[W / 2, 0, 0.08]}>
        <boxGeometry args={[0.2, H + 0.16, 0.22]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      {/* Vertical mullions */}
      <mesh position={[-W / 6, 0, 0.06]}>
        <boxGeometry args={[0.12, H, 0.14]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[W / 6, 0, 0.06]}>
        <boxGeometry args={[0.12, H, 0.14]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      {/* Horizontal transom bar */}
      <mesh position={[0, 0.2, 0.06]}>
        <boxGeometry args={[W, 0.12, 0.14]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
    </group>
  );
}
