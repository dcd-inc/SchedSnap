import { useLayoutEffect, useRef, useState } from 'react';
import './segmentedTabs.css';

export default function SegmentedTabs({ label, value, options, onChange, className = '', labelClassName = '', countClassName = '' }) {
  const containerRef = useRef(null);
  const buttonRefs = useRef(new Map());
  const [thumb, setThumb] = useState(null);
  const [ready, setReady] = useState(false);

  const countsKey = options.map(opt => `${opt.id}:${opt.count ?? ''}`).join('|');

  useLayoutEffect(() => {
    function measure() {
      const active = buttonRefs.current.get(value);
      if (!active) return;
      setThumb({ left: active.offsetLeft, width: active.offsetWidth });
    }
    measure();
    const frame = requestAnimationFrame(() => setReady(true));
    const node = containerRef.current;
    const observer = typeof ResizeObserver !== 'undefined' && node ? new ResizeObserver(measure) : null;
    if (observer && node) observer.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [value, countsKey]);

  return (
    <div ref={containerRef} className={`segmented-tabs ${className}`.trim()} role="group" aria-label={label}>
      {thumb && (
        <span
          className={`segmented-thumb ${ready ? 'is-animated' : ''}`.trim()}
          aria-hidden="true"
          style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }}
        />
      )}
      {options.map(option => (
        <button
          key={option.id}
          ref={node => {
            if (node) buttonRefs.current.set(option.id, node);
            else buttonRefs.current.delete(option.id);
          }}
          type="button"
          aria-label={option.label}
          title={option.label}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          <span className={labelClassName || undefined}>{option.label}</span>
          {option.count != null
            ? <span className={countClassName || 'segmented-count'}>{option.count}</span>
            : 'count' in option && option.count === undefined
              ? <span className="segmented-count-skeleton wallpaper-skeleton" aria-hidden="true" />
              : null}
        </button>
      ))}
    </div>
  );
}
