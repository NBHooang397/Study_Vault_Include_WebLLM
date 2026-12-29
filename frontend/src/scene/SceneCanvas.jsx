// frontend/src/scene/SceneCanvas.jsx
import { Component, Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import BookshelfBooks from './BookshelfBooks.jsx';
import DeskEnvironment from './DeskEnvironment.jsx';
import DeskPhotoFrames from './DeskPhotoFrames.jsx';
import PopupBook from './PopupBook.jsx';

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="scene-fallback">
          <p className="scene-fallback__title">Không khởi tạo được cảnh WebGL 3D trên thiết bị này.</p>
          <button type="button" className="btn btn--primary" onClick={this.props.onSwitch2D}>
            Chuyển sang chế độ Thư viện 2D
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function CameraRig({ bookPhase, zoomed, modalOpen, introDone, reducedMotion }) {
  const { camera, pointer } = useThree();
  const basePos = useRef(new THREE.Vector3(0, introDone || reducedMotion ? 7.6 : 8.2, introDone || reducedMotion ? 10.6 : 12.1));
  const lookTarget = useRef(new THREE.Vector3(0.1, 0.25, -2.2));
  const curLook = useRef(new THREE.Vector3(0.1, 0.25, -2.2));

  useEffect(() => {
    let nextPos;
    let nextLook;

    if (!introDone && !reducedMotion && bookPhase === 'shelf') {
      nextPos = { x: 0, y: 8.2, z: 12.1 };
      nextLook = { x: 0.1, y: 0.35, z: -2.5 };
    } else if (bookPhase === 'inspect') {
      // Frame the floating book cleanly inside the right half with generous viewport margins
      nextPos = { x: 0.05, y: 4.85, z: 9.1 };
      nextLook = { x: 0.05, y: 1.65, z: 0.25 };
    } else if (bookPhase === 'reading' && zoomed) {
      // Close-up reading zoom so parchment summary text & multi-layer pop-ups are razor sharp
      nextPos = { x: 0, y: 5.05, z: 4.55 };
      nextLook = { x: 0, y: 0.35, z: 0.45 };
    } else if (bookPhase === 'reading') {
      // Standard Every Reaction tilted top-down perspective
      nextPos = { x: 0, y: 7.35, z: 7.15 };
      nextLook = { x: 0, y: 0.32, z: 0.22 };
    } else {
      // Full Vintage Microbiology Lab overview (study desk + right-corner rack + walkway + rear lab bench!)
      nextPos = { x: 0, y: 7.6, z: 10.6 };
      nextLook = { x: 0.1, y: 0.25, z: -2.2 };
    }

    if (reducedMotion) {
      basePos.current.set(nextPos.x, nextPos.y, nextPos.z);
      lookTarget.current.set(nextLook.x, nextLook.y, nextLook.z);
      camera.position.copy(basePos.current);
      curLook.current.copy(lookTarget.current);
      camera.lookAt(curLook.current);
      return;
    }

    const dur = introDone && bookPhase === 'shelf' ? 1.45 : 0.88;
    const ease = introDone && bookPhase === 'shelf' ? 'power3.out' : 'power3.inOut';
    gsap.to(basePos.current, { ...nextPos, duration: dur, ease, overwrite: true });
    gsap.to(lookTarget.current, { ...nextLook, duration: dur, ease, overwrite: true });
  }, [bookPhase, zoomed, introDone, camera, reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const swayScale = zoomed ? 0.12 : 1;
    const swayX = modalOpen || reducedMotion ? 0 : pointer.x * 0.24 * swayScale;
    const swayY = modalOpen || reducedMotion ? 0 : pointer.y * 0.14 * swayScale;

    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 5.2);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, basePos.current.x + swayX, k);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, basePos.current.y + swayY, k);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, basePos.current.z, k);
    curLook.current.lerp(lookTarget.current, k);
    camera.lookAt(curLook.current);
  });

  return null;
}

export default function SceneCanvas({
  books,
  manifest,
  activeBookId,
  bookPhase,
  zoomed,
  spreadIndex,
  specimenPhotos,
  modalOpen,
  introDone = true,
  reducedMotion,
  now,
  isNight,
  weather,
  deadline,
  onOpenDeadline,
  onCycleWeather,
  onSelectBook,
  onSpreadChange,
  onOpenDeck,
  onOpenPhoto,
  onHover,
  onCloseComplete,
  onSwitch2D,
}) {
  const activeBookIndex = books.findIndex((b) => b.id === activeBookId);
  const activeBook = activeBookIndex >= 0 ? books[activeBookIndex] : null;
  const activeDeck =
    activeBook && bookPhase === 'reading' && spreadIndex > 0
      ? activeBook.decks[spreadIndex - 1] || null
      : null;

  return (
    <SceneErrorBoundary onSwitch2D={onSwitch2D}>
      <div className="scene-viewport" aria-label="Phòng thí nghiệm và bàn đọc sách 3D tương tác">
        <Suspense
          fallback={
            <div className="scene-fallback">
              <p className="scene-fallback__title">Đang bày phòng thí nghiệm và bàn đọc sách…</p>
            </div>
          }
        >
          <Canvas
            shadows="percentage"
            dpr={[1, 2]}
            camera={{ position: [0, 7.6, 10.6], fov: 37, near: 0.1, far: 70 }}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.03,
            }}
          >
            <color attach="background" args={[isNight ? '#282c36' : '#cfc9b8']} />
            <fog attach="fog" args={[isNight ? '#282c36' : '#cfc9b8', 22, 42]} />

            <CameraRig
              bookPhase={bookPhase}
              zoomed={zoomed}
              modalOpen={modalOpen}
              introDone={introDone}
              reducedMotion={reducedMotion}
            />

            <DeskEnvironment
              now={now}
              isNight={isNight}
              weather={weather}
              deadline={deadline}
              onOpenDeadline={onOpenDeadline}
              onCycleWeather={onCycleWeather}
              onHover={onHover}
              reducedMotion={reducedMotion}
            />

            <BookshelfBooks
              books={books}
              activeBookId={activeBookId}
              onSelectBook={onSelectBook}
              onHover={onHover}
              reducedMotion={reducedMotion}
            />

            <DeskPhotoFrames
              manifest={manifest}
              openBook={bookPhase === 'reading' ? activeBook : null}
              activeDeck={activeDeck}
              onOpenPhoto={onOpenPhoto}
              onHover={onHover}
              reducedMotion={reducedMotion}
            />

            {activeBook && (
              <PopupBook
                book={activeBook}
                bookIndex={activeBookIndex >= 0 ? activeBookIndex : 0}
                totalBooks={Math.min(books.length, 5)}
                bookPhase={
                  bookPhase === 'reading'
                    ? 'reading'
                    : bookPhase === 'closing'
                    ? 'closing'
                    : 'inspect'
                }
                spreadIndex={spreadIndex}
                specimenPhotos={specimenPhotos}
                onSpreadChange={onSpreadChange}
                onOpenDeck={onOpenDeck}
                onOpenPhoto={onOpenPhoto}
                onHover={onHover}
                onCloseComplete={onCloseComplete}
                reducedMotion={reducedMotion}
              />
            )}
          </Canvas>
        </Suspense>
      </div>
    </SceneErrorBoundary>
  );
}
