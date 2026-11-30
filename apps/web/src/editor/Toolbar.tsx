import type { WordType } from '@tarkeeb/core';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ContentsPanel } from '../library/ContentsPanel.tsx';
import { Button, buttonClass } from '../ui/Button.tsx';
import { usePhone } from '../ui/breakpoints.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../ui/motion.ts';
import { isPlainClick, useGoTo } from './goTo.ts';
import { ariaKeys, type KeyId, keyDef } from './keymap.ts';
import { MoreMenu, type MoreMenuProps } from './MoreMenu.tsx';
import styles from './Toolbar.module.css';
import { dismissMenus } from './vimRuntime.ts';

export type Tool = 'select' | 'split' | 'group' | 'relate' | 'implicit' | 'erase';

/**
 * The toolbar's tools are one-shot verbs (A · Vim): they act on the cursor or the selection at
 * once, or wait for one click, then spring back to Select. Their keys come from the keymap.
 */
export const TOOLS: { id: Tool; label: string; keys: KeyId[]; icon: IconName }[] = [
  { id: 'select', label: 'Select', keys: ['escape'], icon: 'select' },
  { id: 'split', label: 'Split', keys: ['split'], icon: 'split' },
  { id: 'group', label: 'Group', keys: ['visual', 'group'], icon: 'group' },
  { id: 'relate', label: 'Relate', keys: ['relate'], icon: 'relate' },
  { id: 'implicit', label: 'Implicit', keys: ['implied'], icon: 'implicit' },
  { id: 'erase', label: 'Erase', keys: ['erase'], icon: 'erase' },
];

const toolKeys = (t: (typeof TOOLS)[number]) => t.keys.map((k) => keyDef(k).keys[0]).join(' … ');

const WORD_TYPES: { id: WordType; ar: string }[] = [
  { id: 'ism', ar: 'اسم' },
  { id: 'fiil', ar: 'فعل' },
  { id: 'harf', ar: 'حرف' },
];

export interface ToolbarProps {
  /** A one-shot tool waiting for its click (Select otherwise). */
  tool: Tool;
  /** A relate source is marked (keyboard `a` or the Relate tool): Relate shows pressed. */
  relating?: boolean;
  onTool: (t: Tool) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Where the sentence is: "Qisas 1.4" over "Sentence 2 of 17". */
  place: { label: string; line: string };
  /** The book in the editor, for the Contents panel; null in previews (no panel). */
  book: { slug: string; position: number } | null;
  prevHref: string | null;
  nextHref: string | null;
  complete: boolean;
  /** Labelling tools act on the selected part; null when nothing is selected. */
  selectedType: WordType | undefined | null;
  onType: (t: WordType) => void;
  roleOpen: boolean;
  onRole: () => void;
  notesOpen: boolean;
  notesEnabled: boolean;
  onNotes: () => void;
  inspectorOpen: boolean;
  inspectorEnabled: boolean;
  onInspector: () => void;
  /** The ṣarf pass is running (docs/HANDOFF-sarf.md §2a): Word forms shows pressed. */
  formsOn: boolean;
  onForms: () => void;
}

export function Toolbar(p: ToolbarProps) {
  const hasSelection = p.selectedType !== null;
  return (
    <header className={styles.bar}>
      <div role="toolbar" aria-label="Analysis tools" className={`${styles.group} ${styles.tools}`}>
        {TOOLS.map((t) => (
          <Button
            key={t.id}
            variant="tool"
            aria-pressed={p.tool === t.id || (t.id === 'relate' && !!p.relating)}
            aria-keyshortcuts={t.keys.length === 1 ? ariaKeys(t.keys[0] as KeyId) : undefined}
            title={`${t.label} (${toolKeys(t)})`}
            icon={<Icon name={t.icon} />}
            onClick={() => p.onTool(t.id)}
          >
            {t.label}
          </Button>
        ))}
        <span aria-hidden="true" className={styles.divider} />
        <Button
          variant="tool"
          iconOnly
          aria-label="Undo"
          aria-keyshortcuts={ariaKeys('undo')}
          disabled={!p.canUndo}
          icon={<Icon name="undo" />}
          onClick={p.onUndo}
        />
        <Button
          variant="tool"
          iconOnly
          aria-label="Redo"
          aria-keyshortcuts={ariaKeys('redo')}
          disabled={!p.canRedo}
          icon={<Icon name="redo" />}
          onClick={p.onRedo}
        />
      </div>

      <nav aria-label="Sentences" className={styles.nav}>
        <NavLink href={p.prevHref} label="Previous sentence" icon="prev" primary={false} />
        <Place place={p.place} book={p.book} />
        <NavLink href={p.nextHref} label="Next sentence" icon="next" primary={p.complete} />
      </nav>

      <div
        role="toolbar"
        aria-label="Label the selected word"
        className={`${styles.group} ${styles.labelling}`}
      >
        <fieldset className={styles.segmented}>
          <legend className="visually-hidden">Word type</legend>
          {WORD_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              lang="ar"
              className={`${styles.segment} m-state m-press`}
              aria-pressed={p.selectedType === t.id}
              disabled={!hasSelection}
              onClick={() => p.onType(t.id)}
            >
              {t.ar}
            </button>
          ))}
        </fieldset>
        <Button
          variant="toolbar"
          className={styles.role}
          aria-expanded={p.roleOpen}
          disabled={!hasSelection}
          onClick={p.onRole}
        >
          Role
          <Icon name="chevronDown" size={16} strokeWidth={2} />
        </Button>
        {/* Notes and Inspector are icon buttons (named for assistive tech) so the bar keeps one row. */}
        <Button
          variant="toolbar"
          iconOnly
          aria-label="Notes"
          aria-keyshortcuts={ariaKeys('notes')}
          aria-pressed={p.notesOpen}
          disabled={!p.notesEnabled}
          title={
            hasSelection && !p.notesEnabled
              ? 'Give the part a type first'
              : 'Notes for the vocab banks (M)'
          }
          icon={<Icon name="notes" />}
          onClick={p.onNotes}
        />
        <Button
          variant="toolbar"
          iconOnly
          aria-label="Inspector"
          aria-pressed={p.inspectorOpen}
          disabled={!p.inspectorEnabled}
          title="Inspector (I): class, attributes, position, relations, advisories, alternatives"
          aria-keyshortcuts={ariaKeys('inspector')}
          icon={<Icon name="inspector" />}
          onClick={p.onInspector}
        />
        <Button
          variant="toolbar"
          iconOnly
          aria-label="Word forms"
          aria-pressed={p.formsOn}
          aria-keyshortcuts={ariaKeys('sarf')}
          title="Word forms (T): each word’s form, word by word"
          icon={<Icon name="forms" />}
          onClick={p.onForms}
        />
        <Link
          to="/vocab/isms"
          title="Vocab banks"
          className={buttonClass('toolbar', false, styles.vocab)}
        >
          <Icon name="vocab" />
          <span className={styles.vocabText}>Vocab</span>
        </Link>
      </div>
    </header>
  );
}

export interface AppBarProps
  extends Pick<ToolbarProps, 'place' | 'book' | 'prevHref' | 'nextHref' | 'complete'> {
  more: MoreMenuProps;
}

/**
 * The phone's app bar (docs/HANDOFF-mobile.md §3a): ‹ · the place, which opens Contents · › · ⋯.
 * Next is outlined, and filled ink with a ring once the sentence is complete (the view's one filled
 * button). The tools are in the action bar; the rest is in ⋯.
 */
export function AppBar(p: AppBarProps) {
  return (
    <header className={styles.appBar}>
      <nav aria-label="Sentences" className={styles.appNav}>
        <NavLink href={p.prevHref} label="Previous sentence" icon="prev" primary={false} quiet />
        <Place place={p.place} book={p.book} />
        <NavLink href={p.nextHref} label="Next sentence" icon="next" primary={p.complete} />
      </nav>
      <MoreMenu {...p.more} />
    </header>
  );
}

/** The book and sentence, centred in the bar; with a book it opens the Contents panel (on a
 * phone, a full-height sheet that leaves as a sheet does). */
function Place({ place, book }: Pick<ToolbarProps, 'place' | 'book'>) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const phone = usePhone();
  const panel = usePresence(open, reduced ? 0 : phone ? DUR.brisk : DUR.fast);
  const button = useRef<HTMLButtonElement>(null);
  const lines = (
    <>
      <span data-leave="" className={styles.bookTitle}>
        {place.label}
      </span>{' '}
      <span data-leave="" className={styles.position}>
        {place.line}
        {book && (
          <Icon
            name="chevronDown"
            size={14}
            strokeWidth={2.25}
            className={styles.chevron}
            style={{ transform: `rotate(${open ? 180 : 0}deg)` }}
          />
        )}
      </span>
    </>
  );
  if (!book) return <div className={styles.navTitle}>{lines}</div>;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`${styles.navTitle} ${styles.navButton} m-state`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Contents: ${place.label}, ${place.line}`}
        onClick={() => {
          // One sheet at a time on a phone: a menu up over the diagram goes first.
          if (!open && phone) dismissMenus();
          setOpen((o) => !o);
        }}
      >
        {lines}
      </button>
      {panel.mounted && (
        <ContentsPanel
          anchor={button.current}
          slug={book.slug}
          position={book.position}
          state={panel.state}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

function NavLink({
  href,
  label,
  icon,
  primary,
  quiet = false,
}: {
  href: string | null;
  label: string;
  icon: IconName;
  primary: boolean;
  /** No outline (the phone's ‹). */
  quiet?: boolean;
}) {
  const go = useGoTo();
  const glyph = <Icon name={icon} size={20} strokeWidth={2} />;
  const plain = quiet ? 'ghost' : 'toolbar';
  const variant = primary ? 'primary' : plain;
  if (!href) return <Button variant={plain} iconOnly aria-label={label} disabled icon={glyph} />;
  return (
    <Link
      to={href}
      aria-label={label}
      aria-keyshortcuts={icon === 'next' ? ariaKeys('nextSentence') : ariaKeys('prevSentence')}
      title={`${label} (${icon === 'next' ? ']' : '['})`}
      data-next-sentence={icon === 'next' ? '' : undefined}
      className={buttonClass(variant, true, primary ? styles.ringed : undefined)}
      onClick={(e) => {
        // The old sentence fades out first (Book flow motion, "Go to a sentence").
        if (!isPlainClick(e)) return;
        e.preventDefault();
        go(href);
      }}
    >
      {glyph}
    </Link>
  );
}
