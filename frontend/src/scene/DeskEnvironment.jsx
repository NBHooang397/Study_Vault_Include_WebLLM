// frontend/src/scene/DeskEnvironment.jsx
// Complete 5-Zone Vintage Microbiology Lab:
//   Zone 1: Real-time kraft wall calendar with Deadline countdown
//   Zone 2: Real-time UKIO-style digital desk clock (replacing magnifying glass & pen)
//   Zone 3: Enlarged mullioned window with live animated weather & day/night sky
//   Zone 4: Open two-tone walnut + beechwood dowel expandable bookrack at back-right corner
//   Zone 5: Vintage microbiology wall poster + tall glass-front lab cabinet on far right
//           Rear bench instruments shifted left so nothing hides behind the bookrack!
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import DeskClock from './DeskClock.jsx';
import LabWindow from './LabWindow.jsx';
import WallCalendar from './WallCalendar.jsx';
import {
  createLabTileTexture,
  createLabWallTexture,
  createSageDeskTexture,
  createSciPosterTexture,
  createWindowGoboTexture,
  createWoodTexture,
} from './textures.js';

export const SHELF_POS = [3.62, 0, -2.52];
export const SHELF_ROT_Y = -0.26;
export const SHELF_Y = 0.14;

function OpticalMicroscope({ position, rotation = [0, 0.35, 0] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.16, 0.96]} />
        <meshStandardMaterial color="#252927" roughness={0.5} metalness={0.62} />
      </mesh>
      <mesh position={[0, 0.2, -0.3]} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 0.22, 16]} />
        <meshStandardMaterial color="#252927" roughness={0.48} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.85, -0.3]} rotation={[0.16, 0, 0]} castShadow>
        <boxGeometry args={[0.18, 1.24, 0.22]} />
        <meshStandardMaterial color="#2a2f2c" roughness={0.48} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.72, 0.08]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.06, 0.56]} />
        <meshStandardMaterial color="#1f2321" roughness={0.42} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.765, 0.1]}>
        <boxGeometry args={[0.38, 0.015, 0.14]} />
        <meshStandardMaterial color="#dce8e4" transparent opacity={0.65} roughness={0.12} />
      </mesh>
      <mesh position={[0, 0.36, 0.08]} rotation={[0.5, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.04, 20]} />
        <meshStandardMaterial color="#b99345" roughness={0.3} metalness={0.82} />
      </mesh>
      <group position={[0, 1.44, -0.02]} rotation={[-0.38, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.11, 0.12, 0.92, 20]} />
          <meshStandardMaterial color="#b89140" roughness={0.3} metalness={0.84} />
        </mesh>
        <mesh position={[0, 0.52, 0]}>
          <cylinderGeometry args={[0.09, 0.1, 0.22, 18]} />
          <meshStandardMaterial color="#262a28" roughness={0.4} metalness={0.65} />
        </mesh>
        <mesh position={[0, -0.48, 0]}>
          <cylinderGeometry args={[0.14, 0.11, 0.14, 18]} />
          <meshStandardMaterial color="#262a28" roughness={0.42} metalness={0.7} />
        </mesh>
        <mesh position={[0, -0.62, 0.02]}>
          <cylinderGeometry args={[0.045, 0.04, 0.2, 14]} />
          <meshStandardMaterial color="#c4a04d" roughness={0.28} metalness={0.86} />
        </mesh>
      </group>
      <mesh position={[0.15, 1.05, -0.26]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, 0.12, 18]} />
        <meshStandardMaterial color="#b89140" roughness={0.32} metalness={0.82} />
      </mesh>
    </group>
  );
}

function TestTubeRack({ position, woodTex }) {
  const liquids = ['#c98a2c', '#5b8a62', '#9e4742', '#4c7c92', '#d4b44a'];
  return (
    <group position={position} rotation={[0, -0.14, 0]}>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.64, 0.08, 0.44]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[-0.76, 0.42, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, 0.36]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[0.76, 0.42, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, 0.36]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.74, 0]} castShadow>
        <boxGeometry args={[1.62, 0.06, 0.34]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      {liquids.map((col, idx) => {
        const x = -0.52 + idx * 0.26;
        return (
          <group key={col} position={[x, 0.08, 0]}>
            <mesh position={[0, 0.32 + (idx % 2) * 0.08, 0]}>
              <cylinderGeometry args={[0.062, 0.062, 0.56 + (idx % 2) * 0.14, 16]} />
              <meshStandardMaterial color={col} transparent opacity={0.82} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.58, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.075, 1.12, 16]} />
              <meshStandardMaterial color="#eef4f1" transparent opacity={0.34} roughness={0.08} metalness={0.1} />
            </mesh>
            <mesh position={[0, 1.14, 0]}>
              <cylinderGeometry args={[0.082, 0.07, 0.11, 14]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#4d3b2b' : '#ded4be'} roughness={0.88} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function GlasswareCluster({ position }) {
  return (
    <group position={position}>
      <group position={[-0.38, 0, 0.05]}>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.24, 0.42, 0.46, 24]} />
          <meshStandardMaterial color="#4e8c74" transparent opacity={0.78} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.46, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.46, 0.9, 24]} />
          <meshStandardMaterial color="#edf4f1" transparent opacity={0.3} roughness={0.08} />
        </mesh>
        <mesh position={[0, 1.04, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.12, 0.34, 18]} />
          <meshStandardMaterial color="#edf4f1" transparent opacity={0.32} roughness={0.08} />
        </mesh>
      </group>
      <group position={[0.42, 0, -0.1]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.26, 0.26, 0.42, 22]} />
          <meshStandardMaterial color="#c99330" transparent opacity={0.72} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 0.68, 22]} />
          <meshStandardMaterial color="#edf4f1" transparent opacity={0.28} roughness={0.08} />
        </mesh>
      </group>
    </group>
  );
}

function PetriDishStack({ position }) {
  const agars = ['#d9b87a', '#c96f62', '#dfc68c'];
  return (
    <group position={position}>
      {agars.map((col, i) => (
        <group key={i} position={[i * 0.04, 0.04 + i * 0.1, i * -0.02]}>
          <mesh>
            <cylinderGeometry args={[0.38, 0.38, 0.045, 24]} />
            <meshStandardMaterial color={col} roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.42, 0.42, 0.09, 24]} />
            <meshStandardMaterial color="#eff4f2" transparent opacity={0.34} roughness={0.1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ReagentBottles({ position }) {
  const bottles = [
    { x: -0.45, h: 0.92, r: 0.22, col: '#693b1a', cap: '#2b241d' },
    { x: 0.06, h: 0.78, r: 0.2, col: '#5c3114', cap: '#3b2e22' },
    { x: 0.56, h: 1.02, r: 0.24, col: '#2f4b5e', cap: '#d6cbb5' },
  ];
  return (
    <group position={position}>
      {bottles.map((b, i) => (
        <group key={i} position={[b.x, 0, (i % 2) * 0.14]}>
          <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[b.r, b.r, b.h, 20]} />
            <meshStandardMaterial color={b.col} transparent opacity={0.86} roughness={0.2} metalness={0.08} />
          </mesh>
          <mesh position={[0, b.h + 0.08, 0]}>
            <cylinderGeometry args={[b.r * 0.48, b.r * 0.58, 0.18, 16]} />
            <meshStandardMaterial color={b.col} roughness={0.22} />
          </mesh>
          <mesh position={[0, b.h + 0.2, 0]}>
            <cylinderGeometry args={[b.r * 0.52, b.r * 0.52, 0.12, 16]} />
            <meshStandardMaterial color={b.cap} roughness={0.78} />
          </mesh>
          <mesh position={[0, b.h * 0.48, b.r + 0.004]}>
            <planeGeometry args={[b.r * 1.15, b.h * 0.34]} />
            <meshBasicMaterial color="#efe3c6" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// Zone 5: Tall vintage walnut laboratory specimen / book cabinet on far right
function LabSpecimenCabinet({ position, woodTex, woodDarkTex }) {
  const miniBooks = ['#9a7026', '#4c624d', '#8b4335', '#395064', '#b07d1b'];
  return (
    <group position={position}>
      {/* Main tall cabinet carcass */}
      <mesh position={[0, 2.15, -0.35]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 4.9, 0.16]} />
        <meshStandardMaterial map={woodDarkTex} roughness={0.82} />
      </mesh>
      <mesh position={[-1.2, 2.15, 0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 4.9, 1.0]} />
        <meshStandardMaterial map={woodTex} roughness={0.74} />
      </mesh>
      <mesh position={[1.2, 2.15, 0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 4.9, 1.0]} />
        <meshStandardMaterial map={woodTex} roughness={0.74} />
      </mesh>
      {/* Top crown & bottom base */}
      <mesh position={[0, 4.66, 0.12]} castShadow>
        <boxGeometry args={[2.68, 0.16, 1.12]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[0, -0.22, 0.12]} castShadow>
        <boxGeometry args={[2.6, 0.24, 1.08]} />
        <meshStandardMaterial map={woodDarkTex} roughness={0.8} />
      </mesh>
      {/* Shelves */}
      {[1.1, 2.25, 3.4].map((sy, idx) => (
        <mesh key={idx} position={[0, sy, 0.08]} castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.1, 0.92]} />
          <meshStandardMaterial map={woodTex} roughness={0.76} />
        </mesh>
      ))}
      {/* Miniature archive books on top shelf */}
      {miniBooks.map((col, i) => (
        <mesh key={col} position={[-0.75 + i * 0.28, 3.85, 0.08]} castShadow>
          <boxGeometry args={[0.2, 0.78 + (i % 2) * 0.1, 0.62]} />
          <meshStandardMaterial color={col} roughness={0.82} />
        </mesh>
      ))}
      {/* Specimen jars on middle shelf */}
      <ReagentBottles position={[0, 2.3, 0.05]} />
      {/* Mini books on lower shelf */}
      {miniBooks.slice(0, 4).map((col, i) => (
        <mesh key={`b-${col}`} position={[0.15 + i * 0.25, 1.52, 0.08]} castShadow>
          <boxGeometry args={[0.18, 0.72 + (i % 2) * 0.08, 0.6]} />
          <meshStandardMaterial color={col} roughness={0.82} />
        </mesh>
      ))}
      {/* Subtle glass door center mullion */}
      <mesh position={[0, 2.15, 0.59]}>
        <boxGeometry args={[0.08, 4.7, 0.05]} />
        <meshStandardMaterial map={woodTex} roughness={0.72} />
      </mesh>
      <mesh position={[0, 2.15, 0.58]}>
        <planeGeometry args={[2.28, 4.6]} />
        <meshStandardMaterial color="#e8f0ec" transparent opacity={0.14} roughness={0.1} metalness={0.2} />
      </mesh>
    </group>
  );
}

// Zone 4: Open two-tone walnut + light-beechwood dowel expandable bookrack (matching reference photo #3!)
function OpenTwoToneBookrack({ walnutTex, beechTex }) {
  return (
    <group position={SHELF_POS} rotation={[0, SHELF_ROT_Y, 0]}>
      {/* Two light beechwood cylindrical dowel rails running horizontally along bottom */}
      <mesh position={[0, 0.08, -0.38]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.068, 0.068, 2.52, 20]} />
        <meshStandardMaterial map={beechTex} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.08, 0.38]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.068, 0.068, 2.52, 20]} />
        <meshStandardMaterial map={beechTex} roughness={0.62} />
      </mesh>
      {/* Subtle rear dowel brace for structural realism */}
      <mesh position={[0, 0.58, -0.56]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.048, 0.048, 2.48, 16]} />
        <meshStandardMaterial map={beechTex} roughness={0.65} />
      </mesh>

      {/* Left rounded-top dark walnut upright end-panel */}
      <group position={[-1.24, 0, 0]}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 1.24, 1.26]} />
          <meshStandardMaterial map={walnutTex} roughness={0.68} />
        </mesh>
        <mesh position={[0, 1.24, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 1.26, 16]} />
          <meshStandardMaterial map={walnutTex} roughness={0.68} />
        </mesh>
      </group>

      {/* Center shorter light-beechwood divider panel (between Book II & Book III) */}
      <group position={[-0.22, 0, 0]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.96, 1.22]} />
          <meshStandardMaterial map={beechTex} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.96, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 1.22, 14]} />
          <meshStandardMaterial map={beechTex} roughness={0.62} />
        </mesh>
      </group>

      {/* Right rounded-top dark walnut upright end-panel */}
      <group position={[1.24, 0, 0]}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 1.24, 1.26]} />
          <meshStandardMaterial map={walnutTex} roughness={0.68} />
        </mesh>
        <mesh position={[0, 1.24, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 1.26, 16]} />
          <meshStandardMaterial map={walnutTex} roughness={0.68} />
        </mesh>
      </group>
    </group>
  );
}

export default function DeskEnvironment({
  now,
  isNight,
  weather,
  deadline,
  onOpenDeadline,
  onCycleWeather,
  onHover,
  reducedMotion,
}) {
  const goboRef = useRef(null);

  const textures = useMemo(() => {
    return {
      desk: createSageDeskTexture(),
      wood: createWoodTexture('#6b4a30', '#48301c', 202),
      woodDark: createWoodTexture('#4e331f', '#352214', 209),
      beech: createWoodTexture('#d8b083', '#b88b5a', 241),
      tile: createLabTileTexture(),
      wall: createLabWallTexture(),
      gobo: createWindowGoboTexture(),
      poster: createSciPosterTexture(),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [textures]);

  useFrame(({ clock }) => {
    if (!goboRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    goboRef.current.position.x = Math.sin(t * 0.22) * 0.14;
    goboRef.current.rotation.z = Math.sin(t * 0.17) * 0.008;
  });

  const showSunGobo = !isNight && weather !== 'rain';

  return (
    <group>
      {/* Dynamic Day/Night Room Lighting */}
      <ambientLight
        intensity={isNight ? 0.34 : weather === 'rain' ? 0.56 : 0.64}
        color={isNight ? '#d9e0f0' : weather === 'rain' ? '#e6edf0' : '#fff7e8'}
      />
      <hemisphereLight
        args={
          isNight
            ? ['#3b4a69', '#2b2824', 0.42]
            : weather === 'rain'
            ? ['#cdd7dc', '#5b6761', 0.5]
            : ['#fff5e2', '#647267', 0.52]
        }
      />

      {/* Primary Window Sunlight (bright by day, dim cool moonlight by night) */}
      <directionalLight
        position={[-7.2, 11.4, -3.2]}
        intensity={isNight ? 0.28 : weather === 'rain' ? 0.85 : 1.95}
        color={isNight ? '#9db6e0' : weather === 'rain' ? '#dce6ec' : '#fff0d4'}
        castShadow={!isNight}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={9}
        shadow-camera-bottom={-8}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-bias={-0.0004}
        shadow-radius={3}
      />

      {/* Overhead Electric Laboratory Pendant Lamp (active at night!) */}
      {isNight && (
        <>
          <pointLight
            position={[0, 6.2, 0.5]}
            intensity={46}
            distance={22}
            decay={1.45}
            color="#ffdfa6"
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0006}
          />
          {/* Subtle overhead electric lamp glow fill for rear lab bench */}
          <pointLight
            position={[-2.2, 5.2, -5.8]}
            intensity={18}
            distance={18}
            decay={1.6}
            color="#ffe5b8"
          />
        </>
      )}

      {/* Soft cool fill from front-right */}
      <directionalLight
        position={[7, 6, 8]}
        intensity={isNight ? 0.16 : 0.34}
        color={isNight ? '#b5c3db' : '#e5eee7'}
      />

      {/* ================= ZONE 2: TILED LABORATORY WALKWAY ================= */}
      <mesh position={[0, -2.15, -3.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 20]} />
        <meshStandardMaterial map={textures.tile} roughness={0.82} metalness={0.04} />
      </mesh>

      {/* ================= ZONE 3 & 5: REAR LAB WALL & EXPERIMENT BENCH ================= */}
      <group>
        {/* Warm plaster rear lab wall */}
        <mesh position={[0, 3.2, -9.2]} receiveShadow>
          <planeGeometry args={[38, 11]} />
          <meshStandardMaterial map={textures.wall} roughness={0.94} />
        </mesh>

        {/* Lower walnut wainscoting panel */}
        <mesh position={[0, -0.65, -9.12]} receiveShadow>
          <boxGeometry args={[38, 3.0, 0.14]} />
          <meshStandardMaterial map={textures.woodDark} roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.88, -9.05]}>
          <boxGeometry args={[38, 0.12, 0.2]} />
          <meshStandardMaterial map={textures.wood} roughness={0.75} />
        </mesh>

        {/* ZONE 1: Real-time Kraft-Tab Wall Calendar with Deadline Countdown */}
        <WallCalendar
          position={[-7.85, 2.52, -9.02]}
          now={now}
          deadline={deadline}
          onOpenDeadline={onOpenDeadline}
          onHover={onHover}
          reducedMotion={reducedMotion}
        />

        {/* ZONE 3: Enlarged Mullioned Window with live outdoor weather & Day/Night sky */}
        <LabWindow
          position={[-2.55, 2.75, -9.08]}
          woodTex={textures.wood}
          isNight={isNight}
          weather={weather}
          onCycleWeather={onCycleWeather}
          onHover={onHover}
          reducedMotion={reducedMotion}
        />

        {/* Wall-mounted reagent shelf nicely right of window */}
        <group position={[2.85, 2.25, -8.55]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.9, 0.14, 0.85]} />
            <meshStandardMaterial map={textures.wood} roughness={0.74} />
          </mesh>
          <mesh position={[-1.1, -0.26, -0.18]}>
            <boxGeometry args={[0.12, 0.42, 0.46]} />
            <meshStandardMaterial map={textures.woodDark} roughness={0.8} />
          </mesh>
          <mesh position={[1.1, -0.26, -0.18]}>
            <boxGeometry args={[0.12, 0.42, 0.46]} />
            <meshStandardMaterial map={textures.woodDark} roughness={0.8} />
          </mesh>
          <ReagentBottles position={[-0.45, 0.07, 0.04]} />
          <PetriDishStack position={[0.78, 0.07, 0.05]} />
        </group>

        {/* ZONE 5: Framed Vintage Microbiology Wall Poster on right wall */}
        <group position={[5.95, 2.55, -9.04]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.22, 2.9, 0.08]} />
            <meshStandardMaterial map={textures.wood} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.048]}>
            <planeGeometry args={[2.0, 2.66]} />
            <meshBasicMaterial map={textures.poster} toneMapped={false} />
          </mesh>
        </group>

        {/* Rear laboratory experiment bench — ALL instruments shifted LEFT/CENTER-LEFT so bookrack never hides them! */}
        <group position={[-1.4, -0.35, -7.2]}>
          <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[14.0, 0.2, 2.3]} />
            <meshStandardMaterial color="#38403c" roughness={0.62} metalness={0.12} />
          </mesh>
          <mesh position={[0, -1.0, -0.08]} castShadow receiveShadow>
            <boxGeometry args={[13.4, 1.6, 2.04]} />
            <meshStandardMaterial map={textures.woodDark} roughness={0.82} />
          </mesh>
          {[-4.8, -2.4, 0, 2.4, 4.8].map((x) => (
            <mesh key={x} position={[x, -0.58, 0.96]}>
              <boxGeometry args={[0.42, 0.06, 0.06]} />
              <meshStandardMaterial color="#b99345" roughness={0.35} metalness={0.78} />
            </mesh>
          ))}

          {/* All apparatus neatly arranged left-to-center, 100% unobstructed */}
          <OpticalMicroscope position={[-4.55, 0, 0.12]} rotation={[0, 0.42, 0]} />
          <TestTubeRack position={[-2.15, 0, 0.02]} woodTex={textures.wood} />
          <GlasswareCluster position={[0.25, 0, 0.1]} />
          <PetriDishStack position={[1.85, 0, 0.25]} />
          <ReagentBottles position={[3.35, 0, -0.02]} />
        </group>

        {/* ZONE 5: Tall vintage glass-front lab specimen & book cabinet on far right */}
        <LabSpecimenCabinet
          position={[8.45, -0.35, -7.45]}
          woodTex={textures.wood}
          woodDarkTex={textures.woodDark}
        />
      </group>

      {/* ================= ZONE 1: FOREGROUND SAGE STUDY DESK ================= */}
      <group>
        <mesh position={[0, -0.14, 0.25]} castShadow receiveShadow>
          <boxGeometry args={[12.8, 0.28, 7.6]} />
          <meshStandardMaterial map={textures.wood} roughness={0.74} metalness={0.04} />
        </mesh>

        {[[-5.8, -1.2, -3.1], [5.8, -1.2, -3.1], [-5.8, -1.2, 3.6], [5.8, -1.2, 3.6]].map(([lx, ly, lz], i) => (
          <mesh key={i} position={[lx, ly, lz]} castShadow>
            <boxGeometry args={[0.32, 1.9, 0.32]} />
            <meshStandardMaterial map={textures.woodDark} roughness={0.8} />
          </mesh>
        ))}

        {/* Recessed matte sage-green study blotter mat */}
        <mesh position={[0, 0.005, 0.25]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12.0, 6.9]} />
          <meshStandardMaterial map={textures.desk} roughness={0.94} metalness={0.01} />
        </mesh>

        {/* Daytime sunlit window + botanical gobo shadow across sage desk */}
        <mesh
          ref={goboRef}
          visible={showSunGobo}
          position={[0.15, 0.012, 0.2]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[12.1, 6.95]} />
          <meshBasicMaterial
            map={textures.gobo}
            transparent
            opacity={0.4}
            depthWrite={false}
          />
        </mesh>

        {/* ZONE 4: Open two-tone walnut + light-beechwood dowel expandable bookrack */}
        <OpenTwoToneBookrack walnutTex={textures.wood} beechTex={textures.beech} />

        {/* ZONE 2: Real-time UKIO-style digital desk clock (replacing magnifying glass & pen) */}
        <DeskClock
          position={[-3.35, 0, -2.18]}
          rotation={[0, 0.34, 0]}
          isNight={isNight}
          onHover={onHover}
        />
      </group>
    </group>
  );
}
