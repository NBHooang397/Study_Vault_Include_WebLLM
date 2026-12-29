// frontend/src/scene/DeskPhotoFrames.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import gsap from 'gsap';

function projectToScreen(obj, camera, domElement) {
  if (!obj || !camera || !domElement) return null;
  const rect = domElement.getBoundingClientRect();
  const v = new THREE.Vector3();
  obj.getWorldPosition(v);
  v.project(camera);
  return {
    x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
  };
}
import {
  cleanDeckTitle,
  createFrameFallbackTexture,
  createWoodTexture,
  loadImageAsCanvasTexture,
} from './textures.js';

const FRAME_SLOTS = [
  { pos: [-4.45, 0, -0.35], rotY: 0.36, label: 'Tiêu bản trái trên' },
  { pos: [-4.58, 0, 1.48], rotY: 0.24, label: 'Tiêu bản trái dưới' },
  { pos: [4.42, 0, 1.38], rotY: -0.32, label: 'Tiêu bản phải' },
];

function usePhotoTexture(url, fallbackLabel) {
  const [tex, setTex] = useState(null);

  useEffect(() => {
    let active = true;
    let created = null;

    const load = url
      ? loadImageAsCanvasTexture(url, 640, 440, 'cover').catch(() =>
          createFrameFallbackTexture(fallbackLabel)
        )
      : Promise.resolve(createFrameFallbackTexture(fallbackLabel));

    load.then((loaded) => {
      if (!active) {
        loaded.dispose();
        return;
      }
      created = loaded;
      setTex(loaded);
    });

    return () => {
      active = false;
      if (created) created.dispose();
    };
  }, [url, fallbackLabel]);

  return tex;
}

function PhotoFrame({ slot, photo, index, woodTex, onOpenPhoto, onHover, reducedMotion }) {
  const { camera, gl } = useThree();
  const rootRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  const photoTex = usePhotoTexture(photo?.url, photo?.title || slot.label);

  useEffect(() => {
    if (!rootRef.current) return;
    if (reducedMotion) {
      rootRef.current.scale.set(1, 1, 1);
      return;
    }
    gsap.fromTo(
      rootRef.current.scale,
      { x: 0.94, y: 0.94, z: 0.94 },
      { x: 1, y: 1, z: 1, duration: 0.36, delay: index * 0.06, ease: 'power2.out', overwrite: true }
    );
  }, [photo?.url, index, reducedMotion]);

  useEffect(() => {
    if (!rootRef.current) return;
    const targetY = hovered && photo?.deck_id ? 0.08 : 0;
    if (reducedMotion) {
      rootRef.current.position.y = targetY;
      return;
    }
    gsap.to(rootRef.current.position, {
      y: targetY,
      duration: 0.22,
      ease: 'power2.out',
      overwrite: true,
    });
  }, [hovered, photo?.deck_id, reducedMotion]);

  const frameW = 1.62;
  const frameH = 1.18;
  const rail = 0.095;
  const depth = 0.085;

  return (
    <group
      ref={rootRef}
      position={[slot.pos[0], 0, slot.pos[2]]}
      rotation={[0, slot.rotY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!photo?.deck_id) return;
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHover?.({
          kind: 'frame',
          label: cleanDeckTitle(photo.title || 'Slide tiêu bản'),
          meta: `Bấm để mở trang ${photo.page}`,
        });
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHover?.(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!photo?.deck_id) return;
        document.body.style.cursor = 'auto';
        onHover?.(null);
        const origin = projectToScreen(rootRef.current, camera, gl.domElement);
        onOpenPhoto(photo.deck_id, photo.page || 1, origin);
      }}
    >
      {/* Flat tabletop frame tilted slightly toward the top-down camera on a wooden prop */}
      <group position={[0, 0.56, 0]} rotation={[-0.44, 0, 0]}>
        {/* Outer walnut rails */}
        <mesh position={[0, frameH / 2 - rail / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameW, rail, depth]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.05} />
        </mesh>
        <mesh position={[0, -frameH / 2 + rail / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameW, rail, depth]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.05} />
        </mesh>
        <mesh position={[-frameW / 2 + rail / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[rail, frameH - rail * 2, depth]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.05} />
        </mesh>
        <mesh position={[frameW / 2 - rail / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[rail, frameH - rail * 2, depth]} />
          <meshStandardMaterial map={woodTex} roughness={0.68} metalness={0.05} />
        </mesh>

        {/* Backing board */}
        <mesh position={[0, 0, -depth / 2 + 0.015]} castShadow>
          <boxGeometry args={[frameW - 0.04, frameH - 0.04, 0.03]} />
          <meshStandardMaterial color="#3c2a1b" roughness={0.9} metalness={0.02} />
        </mesh>

        {/* Thin aged brass inner fillet */}
        <mesh position={[0, 0, 0.012]}>
          <boxGeometry args={[frameW - rail * 2 + 0.02, frameH - rail * 2 + 0.02, 0.02]} />
          <meshStandardMaterial color="#b99345" roughness={0.36} metalness={0.75} />
        </mesh>

        {/* Warm cream passe-partout mat board */}
        <mesh position={[0, 0, 0.026]} receiveShadow>
          <planeGeometry args={[frameW - rail * 2 - 0.02, frameH - rail * 2 - 0.02]} />
          <meshStandardMaterial color="#f6efe0" roughness={0.94} metalness={0} />
        </mesh>

        {/* Extracted PPTX slide specimen photo (key forces shader rebind with USE_MAP) */}
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[frameW - rail * 2 - 0.22, frameH - rail * 2 - 0.18]} />
          {photoTex ? (
            <meshBasicMaterial key={photoTex.uuid} map={photoTex} toneMapped={false} />
          ) : (
            <meshBasicMaterial key="photo-empty" color="#e6dac0" />
          )}
        </mesh>
      </group>

      {/* Small rear easel foot resting on desk */}
      <mesh position={[0, 0.22, -0.34]} rotation={[0.42, 0, 0]} castShadow>
        <boxGeometry args={[0.16, 0.56, 0.04]} />
        <meshStandardMaterial color="#4a311e" roughness={0.82} metalness={0.04} />
      </mesh>
    </group>
  );
}

export default function DeskPhotoFrames({
  manifest,
  openBook,
  activeDeck,
  onOpenPhoto,
  onHover,
  reducedMotion,
}) {
  const woodTex = useMemo(() => createWoodTexture('#5e3f27', '#3f2818', 255), []);

  useEffect(() => {
    return () => woodTex.dispose();
  }, [woodTex]);

  const photos = useMemo(() => {
    const byDeck = manifest?.byDeck || {};
    const byBook = manifest?.byBook || {};
    const featured = manifest?.featured || [];

    const pool = [];
    const seenUrls = new Set();
    const pushUnique = (item) => {
      if (!item || !item.url || seenUrls.has(item.url)) return;
      seenUrls.add(item.url);
      pool.push(item);
    };

    // 1. Prefer extracted PPTX images from the currently open chapter deck
    if (activeDeck && !activeDeck.external) {
      (byDeck[activeDeck.id] || []).forEach(pushUnique);
      // Fall back to real slide .webp pages if the chapter has fewer than 3 embedded photos
      if (pool.length < 3 && activeDeck.pages > 0) {
        const candidates = [1, Math.ceil(activeDeck.pages / 2), activeDeck.pages];
        for (const p of candidates) {
          pushUnique({
            url: `/pages/${activeDeck.id}/${p}.webp`,
            deck_id: activeDeck.id,
            page: p,
            title: `${cleanDeckTitle(activeDeck.title)} · Trang ${p}`,
          });
        }
      }
    }

    // 2. Next prefer photos from the open book
    if (openBook && byBook[openBook.id]) {
      byBook[openBook.id].forEach(pushUnique);
    }

    // 3. Finally fill remaining frames with featured microbiology specimens
    featured.forEach(pushUnique);

    return FRAME_SLOTS.map((_, idx) => pool[idx] || null);
  }, [manifest, openBook, activeDeck]);

  return (
    <group>
      {FRAME_SLOTS.map((slot, idx) => (
        <PhotoFrame
          key={slot.label}
          slot={slot}
          photo={photos[idx]}
          index={idx}
          woodTex={woodTex}
          onOpenPhoto={onOpenPhoto}
          onHover={onHover}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
