import { G, type Where } from '@tarkeeb/core';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ContentsPanel } from '../library/ContentsPanel.tsx';
import { Button, buttonClass } from '../ui/Button.tsx';
import { usePhone } from '../ui/breakpoints.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../ui/motion.ts';
import { Popover } from '../ui/Popover.tsx';
import { SettingsPanel } from './CornerControls.tsx';
import { isPlainClick, useGoTo } from './goTo.ts';
import { InfoModal } from './InfoModal.tsx';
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
  place: Pick<Where, 'label' | 'line' | 'index' | 'size'>;
  /** The book in the editor, for the Contents panel; null in previews (no panel). */
  book: { slug: string; position: number } | null;
  prevHref: string | null;
  nextHref: string | null;
  complete: boolean;
  /** The word-specific actions belong to the cursor, not the whole sentence. */
  hasSelectedWord: boolean;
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

const FIRST_TOOLS = TOOLS.filter((t) => t.id === 'split' || t.id === 'group');
const MORE_TOOLS = TOOLS.filter((t) => ['relate', 'implicit', 'erase'].includes(t.id));
const EMPTY_ANCHOR = { offsetWidth: 0, offsetHeight: 0 };

export function Toolbar(p: ToolbarProps) {
  const [open, setOpen] = useState<'actions' | 'settings' | 'info' | null>(null);
  const reduced = useReducedMotion();
  const actions = usePresence(open === 'actions', reduced ? 0 : DUR.fast);
  const settings = usePresence(open === 'settings', reduced ? 0 : DUR.fast);
  const info = usePresence(open === 'info', reduced ? 0 : DUR.normal);
  const more = useRef<HTMLButtonElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const close = (button: HTMLButtonElement | null) => {
    setOpen(null);
    button?.focus({ preventScroll: true });
  };
  const toggle = (panel: 'actions' | 'settings', button: HTMLButtonElement) => {
    if (open !== panel && !p.formsOn) dismissMenus(false);
    button.focus({ preventScroll: true });
    setOpen(open === panel ? null : panel);
  };
  const choose = (action: () => void) => () => {
    close(more.current);
    action();
  };
  const pressed = (tool: Tool) => p.tool === tool || (tool === 'relate' && !!p.relating);
  const moreActive = MORE_TOOLS.some((t) => pressed(t.id)) || p.formsOn;
  const { offsetWidth: moreWidth, offsetHeight: moreHeight } = more.current ?? EMPTY_ANCHOR;
  const { offsetWidth: gearWidth, offsetHeight: gearHeight } = gear.current ?? EMPTY_ANCHOR;
  const panelWidth = G.settingsPopover.width;

  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <nav aria-label="Sentences" className={styles.nav}>
          <NavLink href={p.prevHref} label="Previous sentence" icon="prev" primary={false} />
          <Place place={p.place} book={p.book} shortCount />
          <NavLink href={p.nextHref} label="Next sentence" icon="next" primary={p.complete} />
        </nav>

        <div role="toolbar" aria-label="Analysis tools" className={styles.tools}>
          {FIRST_TOOLS.map((t) => (
            <Button
              key={t.id}
              className={styles.directTool}
              aria-pressed={pressed(t.id)}
              aria-keyshortcuts={t.keys.length === 1 ? ariaKeys(t.keys[0] as KeyId) : undefined}
              title={`${t.label} (${toolKeys(t)})`}
              icon={<Icon name={t.icon} />}
              onClick={() => p.onTool(t.id)}
            >
              {t.label}
            </Button>
          ))}
          <Button
            variant="tool"
            iconOnly
            aria-label="Undo"
            aria-keyshortcuts={ariaKeys('undo')}
            title="Undo"
            disabled={!p.canUndo}
            icon={<Icon name="undo" />}
            onClick={p.onUndo}
          />
          <Button
            variant="tool"
            iconOnly
            aria-label="Redo"
            aria-keyshortcuts={ariaKeys('redo')}
            title="Redo"
            disabled={!p.canRedo}
            icon={<Icon name="redo" />}
            onClick={p.onRedo}
          />
          <div className={styles.anchor}>
            <Button
              ref={more}
              className={styles.more}
              aria-label="More actions"
              aria-haspopup="dialog"
              aria-expanded={open === 'actions'}
              data-active-tool={moreActive || undefined}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => toggle('actions', e.currentTarget)}
            >
              More <Icon name="chevronDown" size={16} />
            </Button>
            {actions.mounted && (
              <Popover
                state={actions.state}
                label="More actions"
                className={styles.flyout}
                top={G.popoverGap + moreHeight}
                left={moreWidth - panelWidth}
                width={panelWidth}
                caretX={panelWidth - moreWidth / 2}
                onClose={() => close(more.current)}
              >
                <div className={styles.actionList}>
                  <h2 className={styles.actionHeading}>Build the diagram</h2>
                  {MORE_TOOLS.map((t) => (
                    <Button
                      key={t.id}
                      variant="tool"
                      aria-pressed={pressed(t.id)}
                      aria-keyshortcuts={ariaKeys(t.keys[0] as KeyId)}
                      icon={<Icon name={t.icon} />}
                      onClick={choose(() => p.onTool(t.id))}
                    >
                      {t.id === 'implicit' ? 'Add an implied word' : t.label}
                    </Button>
                  ))}
                  {(p.tool !== 'select' || p.relating) && (
                    <Button
                      variant="tool"
                      icon={<Icon name="close" />}
                      onClick={choose(() => p.onTool('select'))}
                    >
                      Cancel tool
                    </Button>
                  )}
                  <h2 className={styles.actionHeading}>Study the words</h2>
                  {p.hasSelectedWord && (
                    <Button
                      variant="tool"
                      aria-keyshortcuts={ariaKeys('role')}
                      icon={<Icon name="role" />}
                      onClick={choose(p.onRole)}
                    >
                      Edit role
                    </Button>
                  )}
                  {p.notesEnabled && (
                    <Button
                      variant="tool"
                      aria-keyshortcuts={ariaKeys('notes')}
                      aria-pressed={p.notesOpen}
                      icon={<Icon name="notes" />}
                      onClick={choose(p.onNotes)}
                    >
                      Notes
                    </Button>
                  )}
                  {p.inspectorEnabled && (
                    <Button
                      variant="tool"
                      aria-pressed={p.inspectorOpen}
                      aria-keyshortcuts={ariaKeys('inspector')}
                      icon={<Icon name="inspector" />}
                      onClick={choose(p.onInspector)}
                    >
                      Inspector
                    </Button>
                  )}
                  <Button
                    variant="tool"
                    aria-pressed={p.formsOn}
                    aria-keyshortcuts={ariaKeys('sarf')}
                    icon={<Icon name="forms" />}
                    onClick={choose(p.onForms)}
                  >
                    Word forms
                  </Button>
                  <h2 className={styles.actionHeading}>Workspace</h2>
                  <Link to="/vocab/isms" className={buttonClass('tool')}>
                    <Icon name="vocab" /> Vocab banks
                  </Link>
                  <Button
                    variant="tool"
                    icon={<Icon name="info" />}
                    onClick={choose(() => setOpen('info'))}
                  >
                    How Tarkeeb works
                  </Button>
                </div>
              </Popover>
            )}
          </div>
        </div>

        <nav aria-label="Workspace shortcuts" className={styles.shortcuts}>
          <Link
            to="/"
            aria-label="Library"
            title="Library"
            className={buttonClass('secondary', true)}
          >
            <Icon name="library" />
          </Link>
          <div className={styles.anchor}>
            <Button
              ref={gear}
              iconOnly
              aria-label="Settings"
              aria-haspopup="dialog"
              aria-expanded={open === 'settings'}
              title="Settings"
              icon={<Icon name="settings" />}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => toggle('settings', e.currentTarget)}
            />
            {settings.mounted && (
              <Popover
                state={settings.state}
                label="Settings"
                className={styles.flyout}
                top={G.popoverGap + gearHeight}
                left={gearWidth - panelWidth}
                width={panelWidth}
                caretX={panelWidth - gearWidth / 2}
                onClose={() => close(gear.current)}
              >
                <div className={styles.settingsList}>
                  <SettingsPanel />
                </div>
              </Popover>
            )}
          </div>
        </nav>
      </div>
      {info.mounted && <InfoModal state={info.state} onClose={() => close(more.current)} />}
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
        <NavLink href={p.prevHref} label="Previous sentence" icon="prev" primary={false} />
        <Place place={p.place} book={p.book} />
        <NavLink href={p.nextHref} label="Next sentence" icon="next" primary={p.complete} />
      </nav>
      <MoreMenu {...p.more} />
    </header>
  );
}

/** The book and sentence, centred in the bar; with a book it opens the Contents panel (on a
 * phone, a full-height sheet that leaves as a sheet does). */
function Place({
  place,
  book,
  shortCount,
}: Pick<ToolbarProps, 'place' | 'book'> & { shortCount?: boolean }) {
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
        <span className={styles.positionText}>
          {shortCount ? `${place.index}/${place.size}` : place.line}
        </span>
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
        title={place.label}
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
}: {
  href: string | null;
  label: string;
  icon: IconName;
  primary: boolean;
}) {
  const go = useGoTo();
  const glyph = <Icon name={icon} size={20} strokeWidth={2} />;
  const variant = primary ? 'primary' : 'secondary';
  if (!href)
    return (
      <Button className={styles.navDisabled} iconOnly aria-label={label} disabled icon={glyph} />
    );
  return (
    <Link
      to={href}
      aria-label={label}
      aria-keyshortcuts={icon === 'next' ? ariaKeys('nextSentence') : ariaKeys('prevSentence')}
      title={`${label} (${icon === 'next' ? ']' : '['})`}
      data-next-sentence={icon === 'next' ? '' : undefined}
      className={buttonClass(variant, true)}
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
