import { useLayoutEffect, useRef, useState } from 'react';

/** Track an element's content width so SVGs render at real pixel size. */
// Small fallback: if measurement is late, a chart is briefly narrow rather than overflowing.
export default function useElementWidth(fallback = 300) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    // ResizeObserver reports the initial size as soon as observation starts.
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
