import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button.tsx';
import { Icon } from '../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../ui/motion.ts';
import styles from './ExportMenu.module.css';

export type ExportKind = 'json' | 'svg' | 'svg-dark' | 'text' | 'copy';

export const EXPORTS: { id: ExportKind; label: string; hint: string }[] = [
  { id: 'svg', label: 'Diagram, light', hint: 'SVG image' },
  { id: 'svg-dark', label: 'Diagram, dark', hint: 'SVG image' },
  { id: 'text', label: 'Generated text', hint: ".txt, i'rab and tarkib" },
  { id: 'copy', label: 'Copy text', hint: 'to the clipboard' },
  { id: 'json', label: 'Analysis', hint: 'spec JSON' },
];

/** Export ▾ in the card header: diagram (light or dark), generated text (file or clipboard), analysis JSON. Focus
 * goes to the first item when it opens; ↑ ↓ move; Esc or Tab close it and focus goes back to the
 * button; with focus inside, no editor shortcut fires (role="menu"). */
export function ExportMenu({
  onExport,
  className,
}: {
  onExport: (kind: ExportKind) => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const menu = usePresence(open, reduced ? 0 : DUR.fast);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 2000);
    return () => window.clearTimeout(t);
  }, [note]);

  const run = (kind: ExportKind) => {
    setOpen(false);
    button.current?.focus();
    onExport(kind).then(
      () => setNote(kind === 'copy' ? 'Copied' : null),
      (e: Error) => setNote(`Export failed: ${e.message}`),
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape and arrow keys for the menu.
    <div
      ref={root}
      className={className ? `${styles.root} ${className}` : styles.root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          e.preventDefault();
          setOpen(false);
          button.current?.focus();
        }
        // A menu is left with Tab: it closes and focus goes back to its button.
        if (e.key === 'Tab' && open && e.target !== button.current) {
          e.preventDefault();
          setOpen(false);
          button.current?.focus();
        }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
          e.preventDefault();
          const items = [
            ...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
          ];
          const i = items.indexOf(document.activeElement as HTMLButtonElement);
          const n = items.length;
          items[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus();
        }
      }}
    >
      <Button
        ref={button}
        variant="secondary"
        aria-haspopup="menu"
        aria-expanded={open}
        icon={<Icon name="download" size={16} strokeWidth={2} />}
        onClick={() => setOpen((o) => !o)}
      >
        {note ?? 'Export'}
        <Icon name="chevronDown" size={14} strokeWidth={2} />
      </Button>
      {menu.mounted && (
        <div
          role="menu"
          aria-label="Export"
          data-motion="pop"
          data-state={menu.state}
          inert={menu.state === 'exit'}
          className={styles.menu}
        >
          {EXPORTS.map((it) => (
            <button
              key={it.id}
              type="button"
              role="menuitem"
              className={`${styles.item} m-state`}
              onClick={() => run(it.id)}
            >
              <span className={styles.label}>{it.label}</span>
              <span className={styles.hint}>{it.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
