import { useCallback, useEffect, useRef, useState } from 'react';

const AUTO_SCROLL_PX_PER_SEC = 32;
const RESUME_DELAY_MS = 400;
const DRAG_THRESHOLD_PX = 5;

export function CategoryMarquee({
  categories,
  activeCategory,
  countsByCategory,
  totalCount,
  onSelect,
}: {
  categories: string[];
  activeCategory: string;
  countsByCategory: Map<string, number>;
  totalCount: number;
  onSelect: (category: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const firstGroupRef = useRef<HTMLDivElement | null>(null);

  const [isOverflowing, setIsOverflowing] = useState(false);

  // Refs avoid re-rendering on every animation frame
  const isPausedRef = useRef(false);
  const isTouchingRef = useRef(false);
  const expectedScrollLeftRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);
  const virtualScrollRef = useRef(0);
  const strideRef = useRef(0);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const hasDraggedRef = useRef(false);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const pauseNow = useCallback(() => {
    clearResumeTimer();
    isPausedRef.current = true;
  }, [clearResumeTimer]);

  const scheduleResume = useCallback(
    (delayMs = RESUME_DELAY_MS) => {
      clearResumeTimer();
      resumeTimerRef.current = window.setTimeout(() => {
        if (isDraggingRef.current || isTouchingRef.current) return;
        const el = containerRef.current;
        if (el) {
          virtualScrollRef.current = el.scrollLeft;
          expectedScrollLeftRef.current = el.scrollLeft;
        }
        isPausedRef.current = false;
      }, delayMs);
    },
    [clearResumeTimer],
  );

  // Measure whether a single set of pills overflows the container
  useEffect(() => {
    const container = containerRef.current;
    const firstGroup = firstGroupRef.current;
    if (!container || !firstGroup) return;

    const measure = () => {
      // Remove trailing padding when comparing against container width for tight fit check
      const stride = firstGroup.offsetWidth;
      strideRef.current = stride;
      const overflowing = stride - 8 > container.clientWidth + 1;
      setIsOverflowing(overflowing);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(firstGroup);

    return () => ro.disconnect();
  }, [categories, totalCount]);

  // Smooth rAF auto-scroll loop driving native scrollLeft
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isOverflowing) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    virtualScrollRef.current = container.scrollLeft;
    expectedScrollLeftRef.current = container.scrollLeft;

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (
        !isPausedRef.current &&
        !isDraggingRef.current &&
        !isTouchingRef.current &&
        strideRef.current > 0
      ) {
        virtualScrollRef.current += AUTO_SCROLL_PX_PER_SEC * dt;
        if (virtualScrollRef.current >= strideRef.current) {
          virtualScrollRef.current -= strideRef.current;
        }
        expectedScrollLeftRef.current = virtualScrollRef.current;
        container.scrollLeft = virtualScrollRef.current;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      clearResumeTimer();
    };
  }, [isOverflowing, clearResumeTimer]);

  // Keep native scroll (touch / momentum / trackpad / wheel) wrapped seamlessly
  // and guarantee auto-scroll resumes after user stops scrolling.
  function handleScroll() {
    const container = containerRef.current;
    const stride = strideRef.current;
    if (!container || !isOverflowing || stride <= 0) return;

    // Ignore scroll events produced directly by our own rAF auto-scroll write
    if (
      !isPausedRef.current &&
      !isDraggingRef.current &&
      !isTouchingRef.current &&
      Math.abs(container.scrollLeft - expectedScrollLeftRef.current) <= 2
    ) {
      return;
    }

    if (container.scrollLeft >= stride) {
      const wrapped = container.scrollLeft - stride;
      expectedScrollLeftRef.current = wrapped;
      container.scrollLeft = wrapped;
    } else {
      expectedScrollLeftRef.current = container.scrollLeft;
    }
    virtualScrollRef.current = container.scrollLeft;

    // Any genuine user scroll pauses immediately and schedules resume once idle
    // (covers touchcancel, momentum scrolling, and desktop wheel/trackpad).
    pauseNow();
    if (!isDraggingRef.current && !isTouchingRef.current) {
      scheduleResume();
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !isOverflowing) return;
    const container = containerRef.current;
    if (!container) return;

    pauseNow();
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollRef.current = container.scrollLeft;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > DRAG_THRESHOLD_PX) {
      hasDraggedRef.current = true;
    }
    if (!hasDraggedRef.current) return;

    let next = dragStartScrollRef.current - dx;
    const stride = strideRef.current;
    if (stride > 0) {
      if (next < 0) {
        next += stride;
        dragStartScrollRef.current += stride;
      } else if (next >= stride) {
        next -= stride;
        dragStartScrollRef.current -= stride;
      }
    }
    expectedScrollLeftRef.current = next;
    container.scrollLeft = next;
    virtualScrollRef.current = next;
  }

  function endMouseDrag() {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    scheduleResume();
    // Clear drag flag after click event tick so real clicks work normally
    window.setTimeout(() => {
      hasDraggedRef.current = false;
    }, 0);
  }

  function handleTouchStart() {
    if (!isOverflowing) return;
    isTouchingRef.current = true;
    pauseNow();
  }

  function handleTouchEndOrCancel() {
    if (!isOverflowing) return;
    isTouchingRef.current = false;
    scheduleResume();
  }

  function handleWheel() {
    if (!isOverflowing) return;
    pauseNow();
    scheduleResume();
  }

  function handlePillClick(category: string) {
    if (hasDraggedRef.current) return;
    onSelect(category);
  }

  const renderPills = (isDuplicate: boolean) => (
    <>
      {categories.map((cat) => {
        const active = activeCategory === cat;
        return (
          <button
            key={`${isDuplicate ? 'dup-' : ''}${cat}`}
            type="button"
            tabIndex={isDuplicate ? -1 : undefined}
            onClick={() => handlePillClick(cat)}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition select-none ${
              active
                ? 'bg-[#6b3fa0] text-white shadow-sm'
                : 'border border-[#dfd6ec] bg-white text-[#524861] hover:border-[#b99ae0] hover:bg-[#f7f2fc]'
            }`}
          >
            <span>{cat}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                active ? 'bg-white/20 text-white' : 'bg-[#f1ebf8] text-[#6b3fa0]'
              }`}
            >
              {countsByCategory.get(cat) ?? 0}
            </span>
          </button>
        );
      })}
      <button
        key={`${isDuplicate ? 'dup-' : ''}All`}
        type="button"
        tabIndex={isDuplicate ? -1 : undefined}
        onClick={() => handlePillClick('All')}
        className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition select-none ${
          activeCategory === 'All'
            ? 'bg-[#1a1621] text-white shadow-sm'
            : 'border border-[#dfd6ec] bg-white text-[#524861] hover:border-[#b99ae0] hover:bg-[#f7f2fc]'
        }`}
      >
        <span>All</span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
            activeCategory === 'All' ? 'bg-white/20 text-white' : 'bg-[#f1ebf8] text-[#6b3fa0]'
          }`}
        >
          {totalCount}
        </span>
      </button>
    </>
  );

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && isOverflowing) pauseNow();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          if (isDraggingRef.current) endMouseDrag();
          else if (isOverflowing) scheduleResume();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endMouseDrag}
      onPointerCancel={endMouseDrag}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEndOrCancel}
      onTouchCancel={handleTouchEndOrCancel}
      onWheel={handleWheel}
      onFocus={(e) => {
        // Only pause for keyboard navigation, not mouse clicks or touch taps
        if (isOverflowing && (e.target as HTMLElement)?.matches?.(':focus-visible')) {
          pauseNow();
        }
      }}
      onBlur={() => {
        if (isOverflowing) scheduleResume();
      }}
      className={`no-scrollbar mb-6 flex overflow-x-auto py-1 ${
        isOverflowing ? 'mask-fade-x cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div ref={firstGroupRef} className="flex shrink-0 items-center gap-2 pr-2">
        {renderPills(false)}
      </div>
      {isOverflowing && (
        <div aria-hidden="true" className="flex shrink-0 items-center gap-2 pr-2">
          {renderPills(true)}
        </div>
      )}
    </div>
  );
}
