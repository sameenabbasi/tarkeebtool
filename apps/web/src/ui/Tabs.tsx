import { type ReactNode, useCallback, useState } from 'react';
import { Link } from 'react-router';
import { rovingKey } from './roving.ts';
import styles from './Tabs.module.css';

export interface TabItem {
  id: string;
  label: ReactNode;
  /** Arabic name shown before the English label. */
  labelAr?: string;
  count?: number;
  /** Render as a link (route tabs). */
  href?: string;
  /** Router state carried by a route tab's link. */
  state?: unknown;
}

type Box = { x: number; y: number; w: number };
/** Where the pill was last drawn, per tab list, so a route tab change (which remounts the page)
 * can still slide the pill from the old tab to the new one (§5d row 29). */
const lastPill = new Map<string, Box>();

/** Pill tabs with one paper pill that moves to the chosen tab. Route tabs pass `href`; in-page
 * tabs pass `onChange`. The list is one Tab stop (roving tabindex): ← → (h l), Home and End move
 * focus along it, Enter or Space picks. */
export function Tabs({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: TabItem[];
  value: string;
  onChange?: (id: string) => void;
  label: string;
  className?: string;
}) {
  const [pill, setPill] = useState<(Box & { moving: boolean }) | null>(null);
  // The tab holding the Tab stop: the chosen one, or the one arrowed to since it was chosen.
  const [arrowed, setArrowed] = useState<{ id: string; from: string } | null>(null);
  const focusId = arrowed?.from === value ? arrowed.id : null;
  const setFocusId = (id?: string) => setArrowed(id ? { id, from: value } : null);
  const stop = items.some((t) => t.id === focusId) ? focusId : value;

  const observeList = useCallback(
    (root: HTMLDivElement) => {
      const measure = (from?: Box) => {
        const el = root.querySelector<HTMLElement>(`[data-tab="${CSS.escape(value)}"]`);
        // No tab is chosen (a construction's or a term's own view): no pill, not a stale one.
        if (!el) {
          setPill(null);
          return;
        }
        const to = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth };
        lastPill.set(label, to);
        if (!from || (from.x === to.x && from.y === to.y && from.w === to.w)) {
          setPill((p) => ({ ...to, moving: p !== null }));
          return;
        }
        // Start where it was, then slide.
        setPill({ ...from, moving: false });
        requestAnimationFrame(() => setPill({ ...to, moving: true }));
      };
      measure(lastPill.get(label));
      const ro = new ResizeObserver(() => measure());
      ro.observe(root);
      return () => ro.disconnect();
    },
    [value, label],
  );

  return (
    <div
      ref={observeList}
      role="tablist"
      aria-label={label}
      className={[styles.tabs, className].filter(Boolean).join(' ')}
      onKeyDown={(e) => {
        const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
        const to = rovingKey(e, tabs, { horizontal: true });
        if (to) setFocusId(to.dataset.tab);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusId();
      }}
    >
      {pill && (
        <span
          aria-hidden="true"
          className={`${styles.pill} ${pill.moving ? 'm-pill' : ''}`}
          style={{ transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w }}
        />
      )}
      {items.map((t) => {
        const body = (
          <>
            {t.labelAr && (
              <span lang="ar" className={styles.labelAr}>
                {t.labelAr}
              </span>
            )}
            {t.label}
            {t.count !== undefined && <span className={`${styles.badge} m-state`}>{t.count}</span>}
          </>
        );
        const common = {
          role: 'tab',
          'data-tab': t.id,
          'aria-selected': t.id === value,
          tabIndex: t.id === stop ? 0 : -1,
          className: `${styles.tab} m-state m-press`,
        } as const;
        return t.href ? (
          <Link key={t.id} to={t.href} state={t.state} {...common}>
            {body}
          </Link>
        ) : (
          <button key={t.id} type="button" {...common} onClick={() => onChange?.(t.id)}>
            {body}
          </button>
        );
      })}
    </div>
  );
}
