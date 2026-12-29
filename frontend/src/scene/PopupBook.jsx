// frontend/src/scene/PopupBook.jsx
// True physically-hinged 3D Vintage Pop-Up Book:
//   - 'inspect': Closed volume floats gently on right showing embossed hardcover & spine
//   - 'reading': Lands CLOSED on desk -> Front cover swings OPEN 180° around Z-axis spine hinge -> Spread 0
//   - Page flip: Strict 3-step (1. Fold ALL pop-ups completely flat -> 2. Curved 3D sheet flip -> 3. Unfold new diorama!)
//   - 'closing': Fold pop-ups flat -> Swing front cover SHUT 180° -> Lift closed book smoothly back onto shelf slot
import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import {
  ROMANS,
  cleanDeckTitle,
  createBookCoverTexture,
  createChapterPageTexture,
  createContentsPageTexture,
  createExternalPopupCardTexture,
  createFrameFallbackTexture,
  createGuidePageTexture,
  createPageEdgeTexture,
  createParchmentTexture,
  getBookPalette,
  loadImageAsCanvasTexture,
} from './textures.js';
import { getBookShelfWorldTransform } from './BookshelfBooks.jsx';

const PAGE_W = 2.96;
const PAGE_H = 3.92;
const COVER_W = 3.16;
const COVER_H = 4.12;
const COVER_T = 0.085;
const BOOK_DESK_OPEN_POS = [0, 0.06, 0.62];
const BOOK_DESK_CLOSED_X = -COVER_W / 2;
const BOOK_INSPECT_POS = [1.45, 2.05, 0.85];
const POPUP_STAND_X = -0.24;
const POPUP_FLAT_X = -Math.PI / 2;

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

function buildFlipGeometry() {
  const geo = new THREE.PlaneGeometry(PAGE_W, PAGE_H, 36, 10);
  geo.translate(PAGE_W / 2, 0, 0);
  geo.userData.basePos = new Float32Array(geo.attributes.position.array);
  return geo;
}

const SpecimenCutout = forwardRef(function SpecimenCutout(
  { photo, position, rotY, index, palette, onOpenPhoto, onHover, reducedMotion },
  foldRef
) {
  const { camera, gl } = useThree();
  const liftRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [tex, setTex] = useState(null);

  useEffect(() => {
    let active = true;
    let created = null;
    const loader = photo?.url
      ? loadImageAsCanvasTexture(photo.url, 480, 340, 'cover').catch(() =>
          createFrameFallbackTexture(photo?.title || 'Tiêu bản')
        )
      : Promise.resolve(createFrameFallbackTexture('Tiêu bản'));

    loader.then((loaded) => {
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
  }, [photo?.url, photo?.title]);

  useEffect(() => {
    if (!liftRef.current) return;
    const ty = hovered && photo?.deck_id ? 0.06 : 0;
    if (reducedMotion) {
      liftRef.current.position.y = ty;
      return;
    }
    gsap.to(liftRef.current.position, { y: ty, duration: 0.2, ease: 'power2.out', overwrite: true });
  }, [hovered, photo?.deck_id, reducedMotion]);

  if (!photo) return null;

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={0.86}>
      <group ref={foldRef}>
        <group
          ref={liftRef}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = 'pointer';
            onHover?.({
              kind: 'specimen',
              label: cleanDeckTitle(photo.title || `Tiêu bản ${index + 1}`),
              meta: `Bấm để mở đúng trang ${photo.page}`,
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
            const origin = projectToScreen(liftRef.current, camera, gl.domElement);
            onOpenPhoto?.(photo.deck_id, photo.page || 1, origin);
          }}
        >
          {/* Tiny papercraft base tab */}
          <mesh position={[0, 0.018, 0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[0.92, 0.2]} />
            <meshStandardMaterial color="#e8dcc0" roughness={0.95} side={THREE.DoubleSide} />
          </mesh>
          {/* Paper strut */}
          <mesh position={[0, 0.28, -0.18]} rotation={[-0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.42, 0.56, 0.025]} />
            <meshStandardMaterial color="#ded0b2" roughness={0.95} />
          </mesh>
          {/* Cream die-cut papercraft backing card */}
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.12, 0.8, 0.04]} />
            <meshStandardMaterial color="#f5ebd4" roughness={0.92} />
          </mesh>
          {/* Accent top rule */}
          <mesh position={[0, 0.815, 0.024]}>
            <boxGeometry args={[1.0, 0.022, 0.008]} />
            <meshStandardMaterial color={palette.cloth} roughness={0.8} />
          </mesh>
          {/* Specimen image */}
          <mesh position={[0, 0.44, 0.028]}>
            <planeGeometry args={[0.98, 0.66]} />
            {tex ? (
              <meshBasicMaterial key={tex.uuid} map={tex} toneMapped={false} />
            ) : (
              <meshBasicMaterial key="spec-empty" color="#ebe0c7" />
            )}
          </mesh>
        </group>
      </group>
    </group>
  );
});

export default function PopupBook({
  book,
  bookIndex,
  totalBooks,
  bookPhase, // 'inspect' | 'reading' | 'closing'
  spreadIndex,
  specimenPhotos = [],
  onSpreadChange,
  onOpenDeck,
  onOpenPhoto,
  onHover,
  onCloseComplete,
  reducedMotion,
}) {
  const { camera, gl } = useThree();
  const rootRef = useRef(null);
  const floatRef = useRef(null);
  const frontCoverPivotRef = useRef(null);
  const leftStackRef = useRef(null);
  const ribbonRef = useRef(null);
  const popupPivotRef = useRef(null);
  const mainSlideFoldRef = useRef(null);
  const spec1FoldRef = useRef(null);
  const spec2FoldRef = useRef(null);
  const popupLiftRef = useRef(null);
  const flipMeshRef = useRef(null);

  const flipState = useRef({ active: false, dir: 1, progress: 0 });
  const activeTlRef = useRef(null);
  const prevSpreadRef = useRef(spreadIndex);
  const prevBookIdRef = useRef(null);
  const prevPhaseRef = useRef(null);
  const isCoverOpenRef = useRef(false);
  const pendingSpreadRef = useRef(null);
  const spreadCacheRef = useRef(new Map());

  const [shownSpread, setShownSpread] = useState(spreadIndex);
  const [popupsShown, setPopupsShown] = useState(spreadIndex > 0);
  const [popupHovered, setPopupHovered] = useState(false);
  const [slideTex, setSlideTex] = useState(null);

  const palette = getBookPalette(bookIndex ?? 0);
  const roman = ROMANS[bookIndex ?? 0] || 'I';
  const decks = book?.decks || [];
  const totalSpreads = 1 + decks.length;

  const activeChapterIdx = shownSpread > 0 ? shownSpread - 1 : -1;
  const activeDeck = activeChapterIdx >= 0 ? decks[activeChapterIdx] || null : null;

  const flipGeo = useMemo(() => buildFlipGeometry(), []);
  const edgeTex = useMemo(() => createPageEdgeTexture(), []);
  const flipSheetTex = useMemo(() => createParchmentTexture('right', 55), []);

  useEffect(() => {
    return () => {
      flipGeo.dispose();
      edgeTex.dispose();
      flipSheetTex.dispose();
    };
  }, [flipGeo, edgeTex, flipSheetTex]);

  const coverTex = useMemo(() => {
    if (!book) return null;
    return createBookCoverTexture(book, palette, roman);
  }, [book, palette, roman]);

  function getOrCreateSpreadTextures(idx) {
    if (!book) return null;
    const key = `${book.id}:${idx}`;
    const cache = spreadCacheRef.current;
    if (cache.has(key)) return cache.get(key);
    const created =
      idx === 0
        ? {
            left: createGuidePageTexture(book, palette, roman),
            right: createContentsPageTexture(book, palette, roman),
          }
        : {
            left: createChapterPageTexture(book, decks[idx - 1], idx - 1, decks.length, palette, 'left'),
            right: createChapterPageTexture(book, decks[idx - 1], idx - 1, decks.length, palette, 'right'),
          };
    cache.set(key, created);
    return created;
  }

  const spreadTextures = useMemo(() => {
    if (!book) return null;
    return getOrCreateSpreadTextures(shownSpread);
  }, [book, decks, palette, roman, shownSpread]);

  useEffect(() => {
    return () => {
      if (coverTex) coverTex.dispose();
    };
  }, [coverTex]);

  useEffect(() => {
    const cache = spreadCacheRef.current;
    return () => {
      cache.forEach((pair) => {
        pair.left?.dispose();
        pair.right?.dispose();
      });
      cache.clear();
    };
  }, [book?.id]);

  // Load main slide image as crisp CanvasTexture
  useEffect(() => {
    if (!activeDeck || !book) {
      setSlideTex(null);
      return;
    }
    let active = true;
    let created = null;

    if (activeDeck.external) {
      created = createExternalPopupCardTexture(book, activeDeck, activeChapterIdx, palette);
      setSlideTex(created);
    } else {
      loadImageAsCanvasTexture(`/pages/${activeDeck.id}/1.webp`, 960, 540, 'contain')
        .catch(() => createExternalPopupCardTexture(book, activeDeck, activeChapterIdx, palette))
        .then((loaded) => {
          if (!active) {
            loaded.dispose();
            return;
          }
          created = loaded;
          setSlideTex(loaded);
        });
    }

    return () => {
      active = false;
      if (created) created.dispose();
    };
  }, [activeDeck, activeChapterIdx, book, palette]);

  function killActiveTl() {
    if (activeTlRef.current) {
      activeTlRef.current.kill();
      activeTlRef.current = null;
    }
    flipState.current.active = false;
    if (flipMeshRef.current) flipMeshRef.current.visible = false;
  }

  function setCoverVisualState(angle) {
    if (!frontCoverPivotRef.current) return;
    frontCoverPivotRef.current.rotation.z = angle;
    // Physically lower front cover hinge from top of right page stack (closed) down to desk level (open),
    // so the opened cover rests UNDER the left page block instead of covering it!
    const t = THREE.MathUtils.clamp(angle / Math.PI, 0, 1);
    const closedY = 0.22 + 0.038;
    const openY = -0.02;
    frontCoverPivotRef.current.position.y = THREE.MathUtils.lerp(closedY, openY, t);
    const isPastMid = angle >= Math.PI * 0.48;
    if (leftStackRef.current) leftStackRef.current.visible = isPastMid;
    if (ribbonRef.current) ribbonRef.current.visible = isPastMid;
    isCoverOpenRef.current = angle > Math.PI * 0.6;
  }

  function appendFoldPopups(tl) {
    const targets = [spec2FoldRef.current, spec1FoldRef.current, mainSlideFoldRef.current].filter(Boolean);
    if (!targets.length) return;
    targets.forEach((node, idx) => {
      tl.to(
        node.rotation,
        { x: POPUP_FLAT_X, duration: 0.24, ease: 'power2.inOut' },
        idx === 0 ? undefined : '-=0.14'
      );
      tl.to(
        node.scale,
        { y: 0.02, duration: 0.24, ease: 'power2.inOut' },
        '<'
      );
    });
    if (popupPivotRef.current) {
      tl.set(popupPivotRef.current, { visible: false });
    }
  }

  function appendUnfoldPopups(tl) {
    if (popupPivotRef.current) {
      tl.set(popupPivotRef.current, { visible: true });
    }
    if (mainSlideFoldRef.current) {
      tl.fromTo(
        mainSlideFoldRef.current.rotation,
        { x: POPUP_FLAT_X },
        { x: POPUP_STAND_X, duration: 0.52, ease: 'back.out(1.12)' }
      );
      tl.fromTo(
        mainSlideFoldRef.current.scale,
        { y: 0.02 },
        { y: 1, duration: 0.44, ease: 'power2.out' },
        '<'
      );
    }
    [spec1FoldRef.current, spec2FoldRef.current].filter(Boolean).forEach((node, i) => {
      tl.fromTo(
        node.rotation,
        { x: POPUP_FLAT_X },
        { x: -0.16, duration: 0.46, ease: 'back.out(1.16)' },
        i === 0 ? '-=0.28' : '-=0.34'
      );
      tl.fromTo(
        node.scale,
        { y: 0.02 },
        { y: 1, duration: 0.38, ease: 'power2.out' },
        '<'
      );
    });
  }

  function runPageFlip(fromSpread, targetSpread) {
    const dir = targetSpread > fromSpread ? 1 : -1;
    // Pre-warm destination spread textures BEFORE the sheet flips so there is zero mid-flip hitch
    getOrCreateSpreadTextures(targetSpread);

    const tl = gsap.timeline();

    // Step 1: Fold existing pop-up diorama completely flat FIRST
    if (fromSpread > 0 && popupPivotRef.current) {
      appendFoldPopups(tl);
    }

    // Step 2: Hide pop-ups strictly while curved 3D paper sheet flips across spine
    tl.call(() => {
      setPopupsShown(false);
      flipState.current.active = true;
      flipState.current.dir = dir;
      flipState.current.progress = 0;
      if (flipMeshRef.current) flipMeshRef.current.visible = true;
    }).to(flipState.current, {
      progress: 1,
      duration: 0.78,
      ease: 'sine.inOut',
      onUpdate: () => {
        if (flipState.current.progress >= 0.48) {
          setShownSpread((cur) => (cur === targetSpread ? cur : targetSpread));
        }
      },
      onComplete: () => {
        flipState.current.active = false;
        if (flipMeshRef.current) flipMeshRef.current.visible = false;
        setShownSpread(targetSpread);
      },
    });

    // Step 3: Unfold new chapter's pop-up diorama ONLY AFTER the page lands!
    if (targetSpread > 0) {
      tl.call(() => {
        setPopupsShown(true);
        requestAnimationFrame(() => {
          const unfoldTl = gsap.timeline();
          appendUnfoldPopups(unfoldTl);
        });
      });
    }

    activeTlRef.current = tl;
  }

  // Book Stage Choreography: 'inspect' | 'reading' | 'closing'
  useEffect(() => {
    if (!book || !rootRef.current || !frontCoverPivotRef.current) return;
    const isNewBook = prevBookIdRef.current !== book.id;
    const prevPhase = prevPhaseRef.current;
    prevBookIdRef.current = book.id;
    prevPhaseRef.current = bookPhase;

    const shelf = getBookShelfWorldTransform(bookIndex ?? 0, totalBooks || 5);
    killActiveTl();

    if (bookPhase === 'inspect') {
      pendingSpreadRef.current = null;
      setShownSpread(0);
      setPopupsShown(false);
      prevSpreadRef.current = 0;

      if (reducedMotion) {
        rootRef.current.position.set(BOOK_INSPECT_POS[0], BOOK_INSPECT_POS[1], BOOK_INSPECT_POS[2]);
        rootRef.current.rotation.set(0.88, -0.34, 0.14);
        setCoverVisualState(0);
        return;
      }

      // Start CLOSED at shelf position
      rootRef.current.position.set(shelf.position[0], shelf.position[1], shelf.position[2]);
      rootRef.current.rotation.set(-Math.PI / 2, shelf.rotY, 0);
      setCoverVisualState(0);

      const tl = gsap.timeline();
      tl.to(rootRef.current.position, {
        x: BOOK_INSPECT_POS[0],
        y: BOOK_INSPECT_POS[1],
        z: BOOK_INSPECT_POS[2],
        duration: 0.78,
        ease: 'power3.out',
      }).to(
        rootRef.current.rotation,
        { x: 0.9, y: -0.34, z: 0.14, duration: 0.78, ease: 'power3.out' },
        '<'
      );
      activeTlRef.current = tl;
      return;
    }

    if (bookPhase === 'reading') {
      if (reducedMotion) {
        rootRef.current.position.set(BOOK_DESK_OPEN_POS[0], BOOK_DESK_OPEN_POS[1], BOOK_DESK_OPEN_POS[2]);
        rootRef.current.rotation.set(0, 0, 0);
        setCoverVisualState(Math.PI);
        return;
      }

      const tl = gsap.timeline();

      // If coming directly from search citation (skipping inspect), start closed at shelf
      if (isNewBook && prevPhase !== 'inspect') {
        rootRef.current.position.set(shelf.position[0], shelf.position[1], shelf.position[2]);
        rootRef.current.rotation.set(-Math.PI / 2, shelf.rotY, 0);
        setCoverVisualState(0);
        setShownSpread(spreadIndex);
        prevSpreadRef.current = spreadIndex;
      }

      // Step 1: Lower book smoothly onto desk STILL CLOSED (centered at BOOK_DESK_CLOSED_X)
      tl.to(rootRef.current.position, {
        x: BOOK_DESK_CLOSED_X,
        y: BOOK_DESK_OPEN_POS[1],
        z: BOOK_DESK_OPEN_POS[2],
        duration: 0.62,
        ease: 'power3.inOut',
      }).to(
        rootRef.current.rotation,
        { x: 0, y: 0, z: 0, duration: 0.62, ease: 'power3.inOut' },
        '<'
      );

      // Step 2: Swing front cover OPEN 180° around Z-axis spine hinge while centering the open spread!
      const coverProxy = { angle: frontCoverPivotRef.current.rotation.z };
      tl.to(
        coverProxy,
        {
          angle: Math.PI,
          duration: 0.88,
          ease: 'power2.inOut',
          onUpdate: () => setCoverVisualState(coverProxy.angle),
        },
        '+=0.05'
      ).to(
        rootRef.current.position,
        { x: BOOK_DESK_OPEN_POS[0], duration: 0.88, ease: 'power2.inOut' },
        '<'
      );

      // If jumping directly to a chapter spread, unfold its pop-up diorama once open
      if (spreadIndex > 0) {
        setPopupsShown(false);
        tl.call(() => {
          setPopupsShown(true);
          requestAnimationFrame(() => {
            const unfoldTl = gsap.timeline();
            appendUnfoldPopups(unfoldTl);
          });
        });
      }

      // Guard: if user clicked "Bắt đầu Chương 1" mid-flight while cover was opening, run flip cleanly now
      tl.call(() => {
        if (pendingSpreadRef.current !== null && pendingSpreadRef.current !== prevSpreadRef.current) {
          const next = pendingSpreadRef.current;
          const from = prevSpreadRef.current;
          pendingSpreadRef.current = null;
          prevSpreadRef.current = next;
          runPageFlip(from, next);
        }
      });

      activeTlRef.current = tl;
      return;
    }

    if (bookPhase === 'closing') {
      pendingSpreadRef.current = null;
      if (reducedMotion) {
        onCloseComplete?.();
        return;
      }

      const tl = gsap.timeline({
        onComplete: () => {
          activeTlRef.current = null;
          onCloseComplete?.();
        },
      });

      // Step 1: Fold standing 3D pop-up diorama completely flat BEFORE closing the cover!
      if (shownSpread > 0 && isCoverOpenRef.current) {
        appendFoldPopups(tl);
      }

      // Step 2: Swing front cover SHUT 180° around spine (if open)
      const currentAngle = frontCoverPivotRef.current.rotation.z;
      if (currentAngle > 0.05) {
        const closeProxy = { angle: currentAngle };
        tl.to(closeProxy, {
          angle: 0,
          duration: 0.68,
          ease: 'power2.inOut',
          onUpdate: () => setCoverVisualState(closeProxy.angle),
        }).to(
          rootRef.current.position,
          { x: BOOK_DESK_CLOSED_X, duration: 0.68, ease: 'power2.inOut' },
          '<'
        );
      }

      // Step 3: Lift closed book gently along an arc back into its right-corner shelf slot!
      tl.to(rootRef.current.position, {
        y: 1.9,
        duration: 0.28,
        ease: 'power2.out',
      })
        .to(rootRef.current.position, {
          x: shelf.position[0],
          y: shelf.position[1],
          z: shelf.position[2],
          duration: 0.56,
          ease: 'power3.inOut',
        })
        .to(
          rootRef.current.rotation,
          { x: -Math.PI / 2, y: shelf.rotY, z: 0, duration: 0.58, ease: 'power3.inOut' },
          '<'
        );

      activeTlRef.current = tl;
    }
  }, [book, bookIndex, totalBooks, bookPhase, reducedMotion]);

  // Strict 3-Step Page-Flip Choreography:
  //   1. Fold ALL pop-ups completely flat -> 2. Curved 3D sheet flip -> 3. Unfold new chapter's diorama!
  useEffect(() => {
    if (!book || bookPhase !== 'reading') return;
    if (prevSpreadRef.current === spreadIndex) return;

    // Do not interrupt the cover-open tween if user clicks fast while cover is still swinging open
    if (!isCoverOpenRef.current && !reducedMotion) {
      pendingSpreadRef.current = spreadIndex;
      return;
    }

    const fromSpread = prevSpreadRef.current;
    prevSpreadRef.current = spreadIndex;
    pendingSpreadRef.current = null;

    killActiveTl();

    if (reducedMotion) {
      setShownSpread(spreadIndex);
      setPopupsShown(spreadIndex > 0);
      if (popupPivotRef.current) popupPivotRef.current.visible = spreadIndex > 0;
      if (mainSlideFoldRef.current) {
        mainSlideFoldRef.current.rotation.x = POPUP_STAND_X;
        mainSlideFoldRef.current.scale.y = 1;
      }
      [spec1FoldRef.current, spec2FoldRef.current].forEach((n) => {
        if (!n) return;
        n.rotation.x = -0.16;
        n.scale.y = 1;
      });
      return;
    }

    runPageFlip(fromSpread, spreadIndex);
  }, [book, bookPhase, spreadIndex, reducedMotion]);

  // Idle floating motion in 'inspect' mode + curved diagonal corner-lead paper arc during page flip
  useFrame(({ clock }) => {
    if (floatRef.current) {
      if (bookPhase === 'inspect' && !reducedMotion) {
        const t = clock.getElapsedTime();
        floatRef.current.position.y = Math.sin(t * 1.35) * 0.07;
        floatRef.current.rotation.y = Math.sin(t * 0.8) * 0.04;
      } else {
        floatRef.current.position.y = THREE.MathUtils.lerp(floatRef.current.position.y, 0, 0.16);
        floatRef.current.rotation.y = THREE.MathUtils.lerp(floatRef.current.rotation.y, 0, 0.16);
      }
    }

    const mesh = flipMeshRef.current;
    if (!mesh || !flipState.current.active) return;

    const p = flipState.current.progress;
    const dir = flipState.current.dir;
    const bell = Math.pow(Math.sin(p * Math.PI), 0.85);
    const thetaBase = dir === 1 ? p * Math.PI : (1 - p) * Math.PI;
    const curlAmp = bell * 0.54;

    const posAttr = mesh.geometry.attributes.position;
    const base = mesh.geometry.userData.basePos;
    const arr = posAttr.array;

    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i];
      const by = base[i + 1];
      const u = bx / PAGE_W;
      // Subtle diagonal corner-lead so the bottom-outer corner leads slightly ahead of the top edge
      const cornerLead = ((by / PAGE_H) + 0.5) * 0.08 * bell * (dir === 1 ? 1 : -1);
      const theta = THREE.MathUtils.clamp(thetaBase + cornerLead * u, 0, Math.PI);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const bend = Math.sin(u * Math.PI) * curlAmp;

      arr[i] = bx * cosT + bend * sinT;
      arr[i + 1] = by;
      arr[i + 2] = Math.max(0.03, bx * sinT * 0.94 + bend * cosT);
    }
    posAttr.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  });

  // Hover lift for main slide pop-up
  useEffect(() => {
    if (!popupLiftRef.current) return;
    const targetY = popupHovered ? 0.08 : 0;
    if (reducedMotion) {
      popupLiftRef.current.position.y = targetY;
      return;
    }
    gsap.to(popupLiftRef.current.position, { y: targetY, duration: 0.2, ease: 'power2.out', overwrite: true });
  }, [popupHovered, reducedMotion]);

  if (!book || !spreadTextures) return null;

  const ratio = totalSpreads > 1 ? shownSpread / (totalSpreads - 1) : 0;
  const leftThick = 0.08 + ratio * 0.14;
  const rightThick = 0.22 - ratio * 0.14;
  const isReading = bookPhase === 'reading';

  const popSpec1 = specimenPhotos[0] || null;
  const popSpec2 = specimenPhotos[1] || null;

  return (
    <group ref={rootRef}>
      <group ref={floatRef}>
        {/* Central spine backing strip running along Z-axis */}
        <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.24, COVER_T, COVER_H]} />
          <meshStandardMaterial color={palette.dark} roughness={0.78} metalness={0.05} />
        </mesh>

        {/* Navy woven bookmark ribbon (shown cleanly once book opens past 90°) */}
        <mesh
          ref={ribbonRef}
          visible={false}
          position={[0.04, 0.015, COVER_H / 2 + 0.32]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
        >
          <planeGeometry args={[0.15, 0.72]} />
          <meshStandardMaterial color="#1a3463" roughness={0.86} side={THREE.DoubleSide} />
        </mesh>

        {/* Back/Right cover board (static bottom resting on the desk) */}
        <mesh position={[COVER_W / 2 + 0.04, -0.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[COVER_W, COVER_T, COVER_H]} />
          <meshStandardMaterial color={palette.cloth} roughness={0.76} metalness={0.05} />
        </mesh>

        {/* Right cream page block */}
        <mesh position={[PAGE_W / 2 + 0.03, rightThick / 2 + 0.015, 0]} castShadow receiveShadow>
          <boxGeometry args={[PAGE_W, rightThick, PAGE_H]} />
          <meshStandardMaterial attach="material-0" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-1" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-2" map={spreadTextures.right} roughness={0.94} />
          <meshStandardMaterial attach="material-3" color="#e7dcc2" roughness={0.92} />
          <meshStandardMaterial attach="material-4" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-5" map={edgeTex} roughness={0.92} />
        </mesh>

        {/* Invisible click target on Contents right page */}
        {isReading && shownSpread === 0 && decks.length > 0 && (
          <mesh
            position={[PAGE_W / 2 + 0.03, rightThick + 0.028, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              onHover?.({
                kind: 'page',
                label: 'Mục lục · Bấm để mở Chương 1',
                meta: cleanDeckTitle(decks[0].title),
              });
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
              onHover?.(null);
            }}
            onClick={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
              onHover?.(null);
              onSpreadChange(1);
            }}
          >
            <planeGeometry args={[PAGE_W, PAGE_H]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}

        {/* Left cream page block (appears smoothly only after front cover swings past 90°!) */}
        <mesh
          ref={leftStackRef}
          visible={false}
          position={[-PAGE_W / 2 - 0.03, leftThick / 2 + 0.015, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[PAGE_W, leftThick, PAGE_H]} />
          <meshStandardMaterial attach="material-0" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-1" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-2" map={spreadTextures.left} roughness={0.94} />
          <meshStandardMaterial attach="material-3" color="#e7dcc2" roughness={0.92} />
          <meshStandardMaterial attach="material-4" map={edgeTex} roughness={0.92} />
          <meshStandardMaterial attach="material-5" map={edgeTex} roughness={0.92} />
        </mesh>

        {/* True Hinged FRONT COVER pivoting around Z-axis at the spine (x=0):
            Position y is controlled strictly by setCoverVisualState() so React re-renders never pop it back above leftStackRef! */}
        <group ref={frontCoverPivotRef}>
          <mesh position={[COVER_W / 2 + 0.04, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[COVER_W, COVER_T, COVER_H]} />
            {/* +x, -x, +y (embossed FRONT cover when closed!), -y (inner endpaper when open!), +z, -z */}
            <meshStandardMaterial attach="material-0" color={palette.cloth} roughness={0.76} />
            <meshStandardMaterial attach="material-1" color={palette.dark} roughness={0.78} />
            <meshStandardMaterial attach="material-2" map={coverTex} roughness={0.72} metalness={0.08} />
            <meshStandardMaterial attach="material-3" color="#e8dac0" roughness={0.92} />
            <meshStandardMaterial attach="material-4" color={palette.cloth} roughness={0.76} />
            <meshStandardMaterial attach="material-5" color={palette.cloth} roughness={0.76} />
          </mesh>
        </group>

        {/* Curved 3D paper sheet during page flip */}
        <mesh
          ref={flipMeshRef}
          visible={false}
          position={[0, Math.max(leftThick, rightThick) + 0.025, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={flipGeo}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={flipSheetTex}
            roughness={0.94}
            metalness={0}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Multi-Layer 3D Papercraft Pop-Up Diorama (strictly on RIGHT page, hidden during flip!) */}
        {activeDeck && (
          <group
            ref={popupPivotRef}
            visible={isReading && shownSpread > 0 && popupsShown}
            position={[1.52, rightThick + 0.025, -0.34]}
          >
            {/* Layer 1: Main 16:9 Slide Pop-Up Easel */}
            <group ref={mainSlideFoldRef} rotation={[POPUP_STAND_X, 0, 0]}>
              <group
                ref={popupLiftRef}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setPopupHovered(true);
                  document.body.style.cursor = 'pointer';
                  onHover?.({
                    kind: 'popup',
                    label: cleanDeckTitle(activeDeck.title),
                    meta: activeDeck.external
                      ? 'Bấm để mở tài liệu trên Google Drive ↗'
                      : `Bấm để mở ${activeDeck.pages} slide, Tóm tắt & Hỏi đáp`,
                  });
                }}
                onPointerOut={(e) => {
                  e.stopPropagation();
                  setPopupHovered(false);
                  document.body.style.cursor = 'auto';
                  onHover?.(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'auto';
                  onHover?.(null);
                  const origin = projectToScreen(popupLiftRef.current, camera, gl.domElement);
                  onOpenDeck(activeDeck, 1, origin);
                }}
              >
                <mesh position={[0, 0.02, 0.14]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                  <planeGeometry args={[2.1, 0.32]} />
                  <meshStandardMaterial color="#e8dcc0" roughness={0.95} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[-1.12, 0.5, -0.22]} rotation={[0, 0.34, 0.03]} castShadow>
                  <boxGeometry args={[0.54, 0.9, 0.026]} />
                  <meshStandardMaterial color="#ede1c6" roughness={0.94} />
                </mesh>
                <mesh position={[1.12, 0.5, -0.22]} rotation={[0, -0.34, -0.03]} castShadow>
                  <boxGeometry args={[0.54, 0.9, 0.026]} />
                  <meshStandardMaterial color="#ede1c6" roughness={0.94} />
                </mesh>
                <mesh position={[0, 0.56, -0.36]} rotation={[-0.48, 0, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.12, 1.2, 0.035]} />
                  <meshStandardMaterial color="#ded0b2" roughness={0.95} />
                </mesh>
                <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
                  <boxGeometry args={[2.58, 1.56, 0.055]} />
                  <meshStandardMaterial color="#f5ebd4" roughness={0.92} />
                </mesh>
                <mesh position={[0, 1.615, 0.03]}>
                  <boxGeometry args={[2.42, 0.036, 0.012]} />
                  <meshStandardMaterial color={palette.cloth} roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.86, 0.036]}>
                  <planeGeometry args={[2.4, 1.35]} />
                  {slideTex ? (
                    <meshBasicMaterial key={slideTex.uuid} map={slideTex} toneMapped={false} />
                  ) : (
                    <meshBasicMaterial key="slide-empty" color="#ebe0c7" />
                  )}
                </mesh>
              </group>
            </group>

            {/* Layer 2: Two foreground specimen photo pop-up cutouts flanking below the slide */}
            {popSpec1 && (
              <SpecimenCutout
                ref={spec1FoldRef}
                photo={popSpec1}
                position={[-0.78, 0.02, 1.26]}
                rotY={0.18}
                index={0}
                palette={palette}
                onOpenPhoto={onOpenPhoto}
                onHover={onHover}
                reducedMotion={reducedMotion}
              />
            )}
            {popSpec2 && (
              <SpecimenCutout
                ref={spec2FoldRef}
                photo={popSpec2}
                position={[0.78, 0.02, 1.26]}
                rotY={-0.18}
                index={1}
                palette={palette}
                onOpenPhoto={onOpenPhoto}
                onHover={onHover}
                reducedMotion={reducedMotion}
              />
            )}
          </group>
        )}
      </group>
    </group>
  );
}
