import { useId, useRef, useState } from 'react';
import { GLOSSARY } from '../../lib/glossary';
import './onboarding.css';

const MARGIN = 8;
const MAX_WIDTH = 280;

/** Dotted-underline jargon with an accessible hover/focus explanation. */
export default function Term({ name, children }) {
  const id = useId();
  const ref = useRef(null);
  const [place, setPlace] = useState(null);
  const entry = GLOSSARY[name];
  if (!entry) return children;

  // Centre the tip over the term, then clamp it inside the viewport so it
  // never runs off-screen on narrow layouts.
  const show = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    // clientWidth is the layout viewport (no scrollbar, unaffected by pinch-zoom).
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    const width = Math.min(MAX_WIDTH, viewport - MARGIN * 2);
    const centered = rect.left + rect.width / 2 - width / 2;
    const left = Math.max(MARGIN, Math.min(centered, viewport - MARGIN - width));
    setPlace({ left: left - rect.left, width });
  };

  return (
    <span
      className="term"
      tabIndex={0}
      aria-describedby={id}
      ref={ref}
      onMouseEnter={show}
      onFocus={show}
    >
      {children || entry.term}
      <span
        className="term-tip"
        role="tooltip"
        id={id}
        style={place ? { left: place.left, width: place.width, transform: 'none' } : undefined}
      >
        <strong>{entry.term}</strong>
        {entry.text}
      </span>
    </span>
  );
}
