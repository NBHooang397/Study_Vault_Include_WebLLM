// frontend/src/components/IntroOverlay.jsx
// Adaptive Day/Night Vintage Science Textbook title-plate intro overlay
import { useEffect, useRef } from 'react';
import gsap from 'gsap';

export default function IntroOverlay({ isNight, reducedMotion, onDone, onInteract }) {
  const overlayRef = useRef(null);
  const stackRef = useRef(null);
  const eyebrowRef = useRef(null);
  const titleRef = useRef(null);
  const ruleRef = useRef(null);
  const subtitleRef = useRef(null);
  const hintRef = useRef(null);
  const tlRef = useRef(null);
  const skippingRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    if (reducedMotion) {
      const id = setTimeout(() => {
        onDoneRef.current?.();
      }, 500);
      return () => clearTimeout(id);
    }

    const tl = gsap.timeline({
      onComplete: () => {
        onDoneRef.current?.();
      },
    });
    tlRef.current = tl;

    gsap.set(eyebrowRef.current, { opacity: 0.3, y: 8 });
    gsap.set(titleRef.current, { opacity: 0.35, y: 10 });
    gsap.set([subtitleRef.current, hintRef.current], { opacity: 0, y: 10 });
    gsap.set(ruleRef.current, { scaleX: 0.15, opacity: 0.9 });

    tl.to(eyebrowRef.current, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 0)
      .to(titleRef.current, { opacity: 1, y: 0, duration: 0.52, ease: 'power3.out' }, 0.04)
      .to(ruleRef.current, { scaleX: 1, duration: 0.55, ease: 'power3.out' }, 0.14)
      .to(subtitleRef.current, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.22)
      .to(hintRef.current, { opacity: 0.68, y: 0, duration: 0.45, ease: 'power2.out' }, 0.36)
      .addLabel('fade', 1.75)
      .set(overlay, { pointerEvents: 'none' }, 'fade')
      .to(
        stackRef.current,
        { y: -10, opacity: 0, duration: 0.65, ease: 'power2.inOut' },
        'fade'
      )
      .to(
        hintRef.current,
        { opacity: 0, duration: 0.35, ease: 'power2.out' },
        'fade'
      )
      .to(
        overlay,
        { opacity: 0, duration: 1.05, ease: 'power2.inOut' },
        'fade+=0.15'
      );

    return () => {
      tl.kill();
      tlRef.current = null;
    };
  }, [reducedMotion]);

  function handleClick() {
    onInteract?.();
    const tl = tlRef.current;
    if (!tl || skippingRef.current) return;
    if (tl.time() > 0.35 && tl.time() < 1.75) {
      skippingRef.current = true;
      tl.play('fade');
    }
  }

  return (
    <div
      ref={overlayRef}
      className={`intro-overlay ${isNight ? 'intro-overlay--night' : 'intro-overlay--day'}`}
      onClick={handleClick}
      role="presentation"
    >
      <div ref={stackRef} className="intro-overlay__stack">
        <span ref={eyebrowRef} className="intro-overlay__eyebrow">
          STUDY VAULT · PHÒNG THÍ NGHIỆM VI SINH
        </span>
        <h1 ref={titleRef} className="intro-overlay__title">
          Tài Liệu Học Tập
        </h1>
        <span ref={ruleRef} className="intro-overlay__rule" aria-hidden="true" />
        <p ref={subtitleRef} className="intro-overlay__subtitle">
          Bộ Môn Thú Y
        </p>
      </div>
      <span ref={hintRef} className="intro-overlay__skip">
        Bấm bất kỳ đâu để vào ngay
      </span>
    </div>
  );
}
