import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DUR, prefersReducedMotion } from './motion.ts';

/**
 * Crossfades content when `text` changes (§5d row 13: out 100 · exit, in 200 · enter): the old
 * content stays on top, absolutely placed, and fades out while the new one fades in under it.
 * The parent needs the `m-xfade` class. The first render does not animate.
 */
export function Crossfade({ text, children }: { text: string; children: ReactNode }) {
  const prev = useRef<{ text: string; node: ReactNode }>({ text, node: children });
  const [old, setOld] = useState<ReactNode>(null);
  const [gen, setGen] = useState(0);
  // Only a change of text crossfades; children are refreshed by the effect below.
  // biome-ignore lint/correctness/useExhaustiveDependencies: children must not retrigger it.
  useLayoutEffect(() => {
    if (prev.current.text === text) return;
    const before = prev.current.node;
    prev.current = { text, node: children };
    if (prefersReducedMotion()) return;
    setOld(before);
    setGen((g) => g + 1);
    const t = window.setTimeout(() => setOld(null), DUR.fast);
    return () => window.clearTimeout(t);
  }, [text]);
  useEffect(() => {
    // The layout effect has already synchronised the text for this commit.
    prev.current.node = children;
  });
  return (
    <>
      {old !== null && (
        <span data-xfade-old="" aria-hidden="true">
          {old}
        </span>
      )}
      <span key={gen} {...(gen > 0 ? { 'data-xfade-new': '' } : {})} className="m-xfade-body">
        {children}
      </span>
    </>
  );
}
