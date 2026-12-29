// frontend/src/scene/BookshelfBooks.jsx
// 5 slim, realistically proportioned vintage textbooks in the back-right desk bookrack
import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ROMANS,
  cleanBookTitle,
  createBookCoverTexture,
  createBookSpineTexture,
  createPageEdgeTexture,
  getBookPalette,
} from './textures.js';
import { SHELF_POS, SHELF_ROT_Y, SHELF_Y } from './DeskEnvironment.jsx';

export function getBookShelfLocalOffset(index, total = 5) {
  // Exact slots flanking the center beechwood divider at x = -0.22 inside the open two-tone bookrack
  const slots = [-0.88, -0.51, 0.09, 0.49, 0.90];
  if (total === 5) return [slots[index], 0, 0.02];
  const spacing = 0.42;
  const startX = -((total - 1) * spacing) / 2;
  return [startX + index * spacing, 0, 0.02];
}

export function getBookShelfWorldTransform(index, total = 5) {
  const [lx, , lz] = getBookShelfLocalOffset(index, total);
  const cos = Math.cos(SHELF_ROT_Y);
  const sin = Math.sin(SHELF_ROT_Y);
  const wx = SHELF_POS[0] + lx * cos + lz * sin;
  const wz = SHELF_POS[2] - lx * sin + lz * cos;
  return {
    position: [wx, SHELF_Y + 0.94, wz],
    rotY: SHELF_ROT_Y,
  };
}

function ShelfBook({ book, index, total, isActive, onSelect, onHover, reducedMotion }) {
  const groupRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  const palette = getBookPalette(index);
  const roman = ROMANS[index] || String(index + 1);
  const [lx, , lz] = getBookShelfLocalOffset(index, total);

  // Realistic slim textbook proportions (height ~1.78, depth ~1.22, thickness ~0.30..0.35!)
  const bookW = 0.29 + (index % 3 === 0 ? 0.04 : index === 2 ? 0.06 : 0.01);
  const bookH = 1.74 + (index === 2 ? 0.1 : index % 2 === 1 ? -0.04 : 0.02);
  const bookD = 1.24;

  const textures = useMemo(() => {
    return {
      front: createBookCoverTexture(book, palette, roman),
      spine: createBookSpineTexture(book, palette, roman),
      edges: createPageEdgeTexture(),
    };
  }, [book, palette, roman]);

  useEffect(() => {
    return () => {
      textures.front.dispose();
      textures.spine.dispose();
      textures.edges.dispose();
    };
  }, [textures]);

  useEffect(() => {
    if (!groupRef.current) return;
    const targetZ = hovered && !isActive ? lz + 0.34 : lz;
    const targetY = hovered && !isActive ? SHELF_Y + bookH / 2 + 0.06 : SHELF_Y + bookH / 2;
    const targetRotX = hovered && !isActive ? -0.08 : 0;

    if (reducedMotion) {
      groupRef.current.position.set(lx, targetY, targetZ);
      groupRef.current.rotation.x = targetRotX;
      return;
    }

    gsap.to(groupRef.current.position, {
      y: targetY,
      z: targetZ,
      duration: 0.26,
      ease: 'power2.out',
      overwrite: true,
    });
    gsap.to(groupRef.current.rotation, {
      x: targetRotX,
      duration: 0.26,
      ease: 'power2.out',
      overwrite: true,
    });
  }, [hovered, isActive, lx, lz, bookH, reducedMotion]);

  // Reset hover pull immediately whenever book returns from desk so it sits flush with siblings
  useEffect(() => {
    if (!isActive) {
      setHovered(false);
    }
  }, [isActive]);

  if (isActive) {
    return null;
  }

  return (
    <group
      ref={groupRef}
      position={[lx, SHELF_Y + bookH / 2, lz]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        onHover?.({
          kind: 'book',
          label: `Tập ${roman} · ${cleanBookTitle(book.title)}`,
          meta: `${book.decks?.length || 0} chương · Bấm để xem tổng quan`,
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
        document.body.style.cursor = 'auto';
        onHover?.(null);
        onSelect(book, index);
      }}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[bookW, bookH, bookD]} />
        {/* Order: +x, -x, +y, -y, +z (slim spine forward), -z */}
        <meshStandardMaterial attach="material-0" map={textures.front} roughness={0.78} metalness={0.05} />
        <meshStandardMaterial attach="material-1" color={palette.cloth} roughness={0.82} metalness={0.04} />
        <meshStandardMaterial attach="material-2" map={textures.edges} roughness={0.92} metalness={0.01} />
        <meshStandardMaterial attach="material-3" map={textures.edges} roughness={0.92} metalness={0.01} />
        <meshStandardMaterial attach="material-4" map={textures.spine} roughness={0.7} metalness={0.08} />
        <meshStandardMaterial attach="material-5" color={palette.dark} roughness={0.82} metalness={0.04} />
      </mesh>
    </group>
  );
}

export default function BookshelfBooks({ books, activeBookId, onSelectBook, onHover, reducedMotion }) {
  const shelfBooks = useMemo(() => (books || []).slice(0, 5), [books]);

  return (
    <group position={SHELF_POS} rotation={[0, SHELF_ROT_Y, 0]}>
      {shelfBooks.map((book, idx) => (
        <ShelfBook
          key={book.id}
          book={book}
          index={idx}
          total={shelfBooks.length}
          isActive={activeBookId === book.id}
          onSelect={onSelectBook}
          onHover={onHover}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
