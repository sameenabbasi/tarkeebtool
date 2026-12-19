import { type ComponentProps, type ReactNode, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router';
import studio from '../styles/instruments.module.css';
import { useRail } from '../ui/breakpoints.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../ui/motion.ts';
import { Sheet, SheetHead } from '../ui/Sheet.tsx';
import { SettingsPanel } from './CornerControls.tsx';
import { EXPORTS, type ExportKind } from './ExportMenu.tsx';
import { InfoModal } from './InfoModal.tsx';
import styles from './MoreMenu.module.css';
import { dismissMenus } from './vimRuntime.ts';

export interface MoreMenuProps {
  notes: { open: boolean; enabled: boolean; why: string; onToggle: () => void };
  inspector: { open: boolean; enabled: boolean; advisories: number; onToggle: () => void };
  relations: { count: number; shown: boolean; onToggle: () => void };
  /** The analysis's named readings (none: no row) and the one shown (null: custom choices). */
  readings: { list: { id: string; label: string }[]; current: string | null };
  onReading: (id: string | null) => void;
  onExport: (kind: ExportKind) => Promise<void>;
  /** A message for the learner ("Copied the text."): the editor shows it as a toast (§3a). */
  onMessage: (text: string) => void;
  /** Word forms: the ṣarf pass, in the label sheet (docs/HANDOFF-sarf.md §2a). */
  onForms: () => void;
}

type Page = 'main' | 'readings' | 'export' | 'settings';
const TITLES: Record<Exclude<Page, 'main'>, string> = {
  readings: 'Reading',
  export: 'Export',
  settings: 'Settings',
};

/**
 * ⋯ in the phone's app bar (docs/HANDOFF-mobile.md §2b.2, frame K): everything that left the bar
 * and the corner. Notes, Inspector, Relations, the reading, Export, Vocab bank, Library, How it
 * works and Settings. A modal sheet with a scrim (§4a); on its side, docked beside the rail.
 * Reading, Export and Settings open as a page of the sheet, with Back.
 */
export function MoreMenu(p: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<Page>('main');
  const [info, setInfo] = useState(false);
  const reduced = useReducedMotion();
  const rail = useRail();
  const menu = usePresence(open, reduced ? 0 : DUR.brisk);
  const infoP = usePresence(info, reduced ? 0 : DUR.normal);
  const button = useRef<HTMLButtonElement>(null);
  // The row a page was opened from: Back puts focus on it again.
  const from = useRef<Page | null>(null);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const go = (to: Page) => {
    from.current = to === 'main' ? page : null;
    setPage(to);
  };

  // Each page mounts afresh (keyed) and puts focus on its first control (Back on a sub-page); the
  // main list, back from a page, on the row that opened it.
  const focusIn = useCallback((root: HTMLDivElement | null) => {
    if (!root) return;
    const back = from.current && root.querySelector<HTMLElement>(`[data-row="${from.current}"]`);
    const first = root.querySelector<HTMLElement>('button:not([disabled]), [href]');
    (back || first)?.focus({ preventScroll: true });
  }, []);

  const n = p.relations.count;
  const current = p.readings.list.find((r) => r.id === p.readings.current);
  const act = (run: () => void) => () => {
    run();
    close();
  };

  const main = (
    <div className={styles.list}>
      <Row
        row="notes"
        icon="notes"
        label="Notes"
        detail={p.notes.enabled ? 'the word under the cursor' : p.notes.why}
        aria-pressed={p.notes.open}
        disabled={!p.notes.enabled}
        onClick={act(p.notes.onToggle)}
      />
      <Row
        row="inspector"
        icon="inspector"
        label="Inspector"
        detail={
          p.inspector.enabled
            ? `class, facets, readings${p.inspector.advisories ? ` · ${p.inspector.advisories} ${p.inspector.advisories === 1 ? 'note' : 'notes'} on fit` : ''}`
            : 'Tap a word or a group first'
        }
        aria-pressed={p.inspector.open}
        disabled={!p.inspector.enabled}
        onClick={act(p.inspector.onToggle)}
      />
      <Row
        row="forms"
        icon="forms"
        label="Word forms"
        detail="each word’s form, word by word"
        onClick={act(p.onForms)}
      />
      <Row
        row="relations"
        icon="relate"
        label="Relations"
        detail={n === 0 ? 'none yet' : `arcs ${p.relations.shown ? 'on' : 'off'} · ${n}`}
        aria-pressed={n > 0 ? p.relations.shown : undefined}
        disabled={n === 0}
        onClick={act(p.relations.onToggle)}
      />
      {p.readings.list.length > 0 && (
        <Row
          row="readings"
          icon="alternatives"
          label="Reading"
          detail={current?.label ?? 'Custom choices'}
          more
          onClick={() => go('readings')}
        />
      )}
      <Row
        row="export"
        icon="download"
        label="Export"
        detail="diagram, text, spec JSON"
        more
        onClick={() => go('export')}
      />
      <RowLink row="vocab" icon="vocab" label="Vocab bank" to="/vocab/isms" />
      <RowLink row="library" icon="library" label="Library" to="/" />
      <Row
        row="info"
        icon="info"
        label="How it works"
        detail="steps, keys, colour key"
        onClick={() => {
          setOpen(false);
          setInfo(true);
        }}
      />
      <Row
        row="settings"
        icon="settings"
        label="Settings"
        detail="generated text, suggestions, account"
        more
        onClick={() => go('settings')}
      />
    </div>
  );

  const sub = page !== 'main' && (
    <>
      {page === 'readings' && (
        <div role="radiogroup" aria-label="Reading" className={styles.list}>
          {[...p.readings.list, { id: '', label: 'Custom choices' }].map((r) => (
            // biome-ignore lint/a11y/useSemanticElements: a tap applies the reading and closes the menu; a native radio would apply on every arrow key.
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={(p.readings.current ?? '') === r.id}
              className={`${styles.row} m-state m-press`}
              onClick={act(() => p.onReading(r.id || null))}
            >
              <span className={styles.check} aria-hidden="true">
                {(p.readings.current ?? '') === r.id && <Icon name="check" size={20} />}
              </span>
              <span className={styles.label}>{r.label}</span>
            </button>
          ))}
        </div>
      )}
      {page === 'export' && (
        <div className={styles.list}>
          {EXPORTS.map((x) => (
            <Row
              key={x.id}
              row={`export-${x.id}`}
              label={x.label}
              detail={x.hint}
              onClick={act(() => {
                // A toast says it (role="status" reads it out too): ⋯ has closed by then.
                p.onExport(x.id).then(
                  () => x.id === 'copy' && p.onMessage('Copied the text.'),
                  (e: Error) => p.onMessage(`Export failed: ${e.message}`),
                );
              })}
            />
          ))}
        </div>
      )}
      {page === 'settings' && (
        <div className={styles.settings}>
          <SettingsPanel caption={false} />
        </div>
      )}
    </>
  );

  return (
    <span className={styles.anchor}>
      <button
        ref={button}
        type="button"
        aria-label="More"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`${styles.trigger} m-state m-press`}
        onClick={() => {
          if (!open) {
            // One sheet at a time: a menu up over the diagram goes first.
            dismissMenus();
            from.current = null;
            setPage('main');
          }
          setOpen(!open);
        }}
      >
        <Icon name="more" size={24} />
      </button>
      {menu.mounted && (
        <Sheet
          modal
          side={rail}
          state={menu.state}
          className={studio.instruments}
          label={page === 'main' ? 'More' : TITLES[page]}
          onDismiss={close}
        >
          <SheetHead
            kicker={page === 'main' ? 'More' : TITLES[page]}
            onBack={page === 'main' ? undefined : () => go('main')}
            backLabel="Back to the menu"
            onClose={close}
          />
          <div ref={focusIn} key={page} className={styles.body}>
            {page === 'main' ? main : sub}
          </div>
        </Sheet>
      )}
      {infoP.mounted && (
        <InfoModal
          state={infoP.state}
          onClose={() => {
            setInfo(false);
            button.current?.focus();
          }}
        />
      )}
    </span>
  );
}

type RowProps = {
  row: string;
  icon?: IconName;
  label: string;
  detail?: ReactNode;
  /** Opens a page of the menu. */
  more?: boolean;
};

function RowText({ icon, label, detail, more, on }: Omit<RowProps, 'row'> & { on?: boolean }) {
  return (
    <>
      {icon ? <Icon name={icon} size={20} className={styles.icon} /> : null}
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
      {on && <Icon name="check" size={20} strokeWidth={2.25} className={styles.on} />}
      {more && <Icon name="next" size={20} className={styles.chevron} />}
    </>
  );
}

function Row({
  row,
  icon,
  label,
  detail,
  more,
  ...rest
}: RowProps & Omit<ComponentProps<'button'>, 'children'>) {
  return (
    <button type="button" data-row={row} className={`${styles.row} m-state m-press`} {...rest}>
      <RowText
        icon={icon}
        label={label}
        detail={detail}
        more={more}
        on={rest['aria-pressed'] === true}
      />
    </button>
  );
}

function RowLink({ row, icon, label, to }: RowProps & { to: string }) {
  return (
    <Link to={to} data-row={row} className={`${styles.row} m-state m-press`}>
      <RowText icon={icon} label={label} />
    </Link>
  );
}
