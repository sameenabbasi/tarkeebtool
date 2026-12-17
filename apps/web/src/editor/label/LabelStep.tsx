import { useQueryClient } from '@tanstack/react-query';
import {
  classAncestry,
  classOf,
  isLeftOut,
  labelOf,
  type Part,
  registry,
  rootClass,
  searchTerms,
  stillOffered,
  TARKIB,
  type TermId,
  type View,
  type WordClass,
} from '@tarkeeb/core';
import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { usePhone, useTouch } from '../../ui/breakpoints.ts';
import { Icon } from '../../ui/Icon.tsx';
import { Kbd } from '../../ui/Kbd.tsx';
import { type SearchGroup, SearchMenu } from '../../ui/SearchMenu.tsx';
import { Switch } from '../../ui/Switch.tsx';
import { visits } from '../sarf/passModel.ts';
import { togglePass } from '../sarf/passRuntime.ts';
import { partLabelled } from '../vimRuntime.ts';
import styles from './LabelPopover.module.css';
import { chipVars, roleMenu } from './RoleStep.tsx';
import { dispatch, useFlow } from './runtime.ts';

/**
 * The one label menu (labelling flow v3, docs/labelling-flow-v3.md §7): what the book would write
 * in this part's box, a role or a word type, from one search. *Tasheel al-Nahw* puts a role in two
 * boxes out of three and a word type in most of the rest (docs/tasheel-labelling.md), so both
 * kinds are offered at once, each in its own group and always named for its kind («فعل» is both a
 * word type and a role). A pick writes one id and finishes the part; "Ask both" (before a pick)
 * asks the type and then the role instead; Leave out finishes a part with nothing said.
 *
 * The role is the primary label (user, 2026-12-17): with an empty field the roles come first (those
 * that fit here, then by family; digits 1–9 pick them), then the word types (the three roots, then
 * the subclasses of the part's type). A query searches every role and every word type, one list
 * per kind, roles first unless a word type matches strictly better. 1 2 3 on the cursor (outside
 * the menu) still label a part by its type.
 */

const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });

const ROOTS: { id: TermId; key: string; en: string }[] = [
  { id: 'class/ism', key: '1', en: 'noun' },
  { id: 'class/fiil', key: '2', en: 'verb' },
  { id: 'class/harf', key: '3', en: 'particle' },
];
const ROOT_IDS = new Set(ROOTS.map((r) => r.id));

/** Option ids carry their kind, so a term that is both (فعل) is never ambiguous. */
const CLASS = 'c:';
const ROLE = 'r:';

/** Word types offered with an empty field: the part's own type's subclasses, else none (the
 * three roots are always first). Deprecated classes are never offered. */
function classesFor(part: Part): WordClass[] {
  const root = rootClass(part.wordClass);
  if (!root) return [];
  const rootId = `class/${root}`;
  return stillOffered(registry.classes).filter(
    (c) => c.id !== rootId && classAncestry(c.id).includes(rootId),
  );
}

export function LabelStep({ view, part, active }: { view: View; part: Part; active: boolean }) {
  const query = useFlow((s) => s.popover?.query ?? '');
  const phone = usePhone();
  const qc = useQueryClient();
  // Usage frozen when the menu opens: chips never reorder under the pointer.
  const [usage] = useState(() => qc.getQueryData<Record<string, number>>(['role-usage']));
  const canLeaveOut = !part.wordClass && !part.role && !isLeftOut(part.node);

  const roleGroups = useMemo(
    () => roleMenu(view, part.node, part.parentId, query, usage),
    [view, part.node, part.parentId, query, usage],
  );

  const menu: SearchGroup[] = useMemo(() => {
    const cls = (c: WordClass, key?: string) => ({
      id: `${CLASS}${c.id}`,
      name: `${labelOf(c, TARKIB)}, word type`,
      title: [c.en, 'word type'].filter(Boolean).join(' · '),
      lang: 'ar',
      current: part.wordClass === c.id,
      className: `${styles.chip} ${styles.chipType}`,
      data: { 'data-kind': 'type' as const },
      label: (
        <>
          <span>{labelOf(c, TARKIB)}</span>
          {key && <span className={styles.chipEn}>{ROOTS.find((r) => r.id === c.id)?.en}</span>}
        </>
      ),
    });
    const role = (g: (typeof roleGroups)[number]) => ({
      id: `${ROLE}${g.id}`,
      name: `${g.ar}, ${g.en || 'roles'}`,
      head: (
        <>
          <span className={styles.kindTag}>role</span>
          <span lang="ar" className={styles.groupAr}>
            {g.ar}
          </span>
          <span className={styles.groupEn}>{g.en}</span>
        </>
      ),
      options: g.roles.map(({ role: r, fit }) => {
        const name = labelOf(r, TARKIB);
        return {
          id: `${ROLE}${r.id}`,
          name: `${name}, role${fit.fit === 'notes' ? ', fits, with notes' : ''}`,
          title: [r.en, 'role'].filter(Boolean).join(' · '),
          lang: 'ar',
          current: part.role === r.id,
          className: `${styles.chip} ${fit.fit === 'unlisted' ? styles.chipUnlisted : ''}`,
          style: chipVars(r),
          data: { 'data-role-chip': '', 'data-kind': 'role', 'data-fit': fit.fit },
          label: (
            <>
              {name}
              {fit.fit === 'notes' && (
                <span aria-hidden="true" className={styles.fitMark}>
                  •
                </span>
              )}
            </>
          ),
        };
      }),
    });
    const typeHead = (ar: string, en: string) => (
      <>
        <span className={styles.kindTag}>type</span>
        <span lang="ar" className={styles.groupAr}>
          {ar}
        </span>
        <span className={styles.groupEn}>{en}</span>
      </>
    );

    if (query.trim()) {
      const types = searchTerms(stillOffered(registry.classes), query);
      const roles = roleGroups.flatMap((g) => role(g).options);
      const out: SearchGroup[] = [];
      // Roles lead (the role is the primary label, user 2026-12-17); word types lead only when
      // they match strictly better (a query that is a type's name and no role's). On a tie (حرف
      // جر, فعل: a role and a type of one name) the role leads.
      const firstRole = roleGroups[0]?.roles[0]?.role;
      const firstType = types[0];
      const typesFirst =
        !!firstType &&
        (!firstRole || searchTerms([firstRole, firstType], query)[0]?.id === firstType.id);
      const typeGroup: SearchGroup = {
        id: 'types',
        name: 'word types',
        head: typeHead('أنواع الكلمة', 'word types'),
        options: types.map((c) => cls(c)),
      };
      const roleGroup: SearchGroup = {
        id: 'roles',
        name: 'roles',
        head: (
          <>
            <span className={styles.kindTag}>role</span>
            <span lang="ar" className={styles.groupAr}>
              الإعراب
            </span>
            <span className={styles.groupEn}>roles</span>
          </>
        ),
        options: roles,
      };
      if (typesFirst) out.push(typeGroup, roleGroup);
      else out.push(roleGroup, typeGroup);
      return out.filter((g) => g.options.length);
    }

    // The role is the primary label (user, 2026-12-17): the roles that fit here, then the roles by
    // family, take the first places and the digits; the word types follow, as the secondary label.
    const roots = ROOTS.map((r) => classOf(r.id)).filter((c): c is WordClass => !!c);
    const out: SearchGroup[] = [];
    const here = roleGroups.find((g) => g.id === 'here');
    if (here) out.push(role(here));
    for (const g of roleGroups) if (g.id !== 'here') out.push(role(g));
    out.push({
      id: 'roots',
      name: 'word type',
      head: typeHead('نوع الكلمة', 'word type'),
      options: roots.map((c) => cls(c, 'root')),
    });
    const subs = classesFor(part).filter((c) => !ROOT_IDS.has(c.id));
    if (subs.length) {
      const root = classOf(`class/${rootClass(part.wordClass)}`);
      out.push({
        id: 'subtypes',
        name: `kinds of ${root?.en ?? 'word'}`,
        head: typeHead(`أقسام ال${root?.ar ?? ''}`, `kinds of ${root?.en ?? 'word'}`),
        options: subs.map((c) => cls(c)),
      });
    }
    return out;
  }, [query, roleGroups, part]);

  const onPick = (id: string) => {
    if (id.startsWith(CLASS)) {
      const c = id.slice(CLASS.length);
      if (ROOT_IDS.has(c)) dispatch({ type: 'PICK_TYPE', wordType: c.slice(6) as never });
      else dispatch({ type: 'PICK_CLASS', classId: c });
    } else if (id.startsWith(ROLE)) {
      dispatch({ type: 'PICK_ROLE', roleId: id.slice(ROLE.length) });
      partLabelled(part.id);
    }
  };

  const footerEl = <LabelFooter view={view} part={part} />;
  return (
    <div className={styles.labelStep}>
      <SearchMenu
        groups={menu}
        query={query}
        onQuery={(q) => dispatch({ type: 'SET_QUERY', query: q })}
        onPick={onPick}
        onKey={(e) => {
          // In the empty field: Space leaves the part out, + asks both (Shift+= on most layouts).
          if (query) return false;
          if (e.key === ' ' && canLeaveOut) {
            dispatch({ type: 'LEAVE_OUT' });
            return true;
          }
          if (e.key === '+') {
            dispatch({ type: 'TOGGLE_BOTH' });
            return true;
          }
          return false;
        }}
        label="Search roles and word types"
        placeholder="Search roles: فاعل, fa'il (or a type: حرف جر)"
        focusKey={active ? part.id : null}
        empty={
          <p className={styles.empty}>
            Nothing matches “{query}”.{' '}
            <Link to={`/terms?kind=role&ar=${encodeURIComponent(query.trim())}`}>
              Add it to my terms
            </Link>
          </p>
        }
      />
      {!phone && footerEl}
    </div>
  );
}

/** Split, Ask both, Form and Leave out, under the menu (in a phone's sheet: its pinned footer). */
export function LabelFooter({ view, part }: { view: View; part: Part }) {
  const both = useFlow((s) => s.both);
  const touch = useTouch();
  const phone = usePhone();
  const bothId = useId();
  const bothHint = useId();
  const canLeaveOut = !part.wordClass && !part.role && !isLeftOut(part.node);
  const segs = Object.values(view.doc.segments).filter((x) => x.wordIndex === part.wordIndex);
  const word =
    part.node.kind === 'leaf' && segs.length
      ? view.doc.source.text.slice(
          Math.min(...segs.map((x) => x.span.start)),
          Math.max(...segs.map((x) => x.span.end)),
        )
      : '';
  const canSplit = [...graphemes.segment(word)].length >= 2;
  // Its word form (the ṣarf pass's rows, from this part), never asked by itself: only a part
  // whose type is known and has a form (a declinable noun, a conjugated verb).
  const formable = visits(view, part.id);
  return (
    <div className={`${styles.labelFooter} ${phone ? styles.labelFooterSheet : ''}`}>
      {canSplit && (
        <button
          type="button"
          className={`${styles.textButton} m-state m-press`}
          onClick={() => dispatch({ type: 'SPLIT' })}
        >
          <Icon name="split" size={16} />
          Split
        </button>
      )}
      <div className={styles.bothRow}>
        <Switch
          checked={both}
          onChange={() => dispatch({ type: 'TOGGLE_BOTH' })}
          aria-labelledby={bothId}
          aria-describedby={bothHint}
        />
        <span id={bothId}>Ask both</span>
        <span id={bothHint} className="visually-hidden">
          the type, then the role, of each part
        </span>
        {!touch && <Kbd>+</Kbd>}
      </div>
      {formable && (
        <button
          type="button"
          className={`${styles.textButton} m-state m-press`}
          onClick={() => togglePass()}
        >
          <Icon name="forms" size={16} />
          Form
        </button>
      )}
      <button
        type="button"
        className={`${styles.textButton} m-state m-press`}
        disabled={!canLeaveOut}
        aria-keyshortcuts="Space"
        onClick={() => dispatch({ type: 'LEAVE_OUT' })}
      >
        <Icon name="close" size={16} />
        Leave out
        {!touch && <Kbd>Space</Kbd>}
      </button>
    </div>
  );
}
