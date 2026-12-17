import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  caseOfPosition,
  type FitResult,
  familyOf,
  fitRank,
  type Id,
  labelOf,
  type Node,
  type Role,
  registry,
  roleFit,
  rolesOfferedBy,
  searchTerms,
  stillOffered,
  TARKIB,
  type View,
} from '@tarkeeb/core';
import { type CSSProperties, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../app/api.ts';
import { type SearchGroup, SearchMenu } from '../../ui/SearchMenu.tsx';
import { partLabelled } from '../vimRuntime.ts';
import styles from './LabelPopover.module.css';
import { dispatch, useFlow } from './runtime.ts';

const ROLE_USAGE = ['role-usage'];

/** Loads role usage (gap G17) ahead of the role menus; the editor calls it once. */
export function usePrefetchRoleUsage() {
  useQuery({ queryKey: ROLE_USAGE, queryFn: api.roleUsage, staleTime: 60_000, retry: false });
}

/** Chip colours: the role's case. Followers and case-by-construction roles are drawn neutral. */
export const chipVars = (r: Role): CSSProperties => {
  const c = caseOfPosition(
    r.case === 'follows' || r.case === 'by_construction' ? undefined : (r.case as never),
  );
  return {
    '--role-edge': `var(--case-${c}-edge)`,
    '--role-fill': `var(--case-${c}-fill)`,
    '--role-text': c === 'none' ? 'var(--text-ink)' : `var(--case-${c}-text)`,
  } as CSSProperties;
};

const FIT_NOTE: Record<FitResult['fit'], string> = {
  fits: '',
  notes: 'fits, with notes',
  unlisted: 'not listed in the registry for this filler',
};

/** What the step's choices do. The label flow is the default; the group popover passes its own. */
export interface RoleStepActions {
  pick: (roleId: string) => void;
  back: () => void;
  query: (q: string) => void;
}

const flowActions: RoleStepActions = {
  pick: (roleId) => {
    const id = useFlow.getState().popover?.partId;
    dispatch({ type: 'PICK_ROLE', roleId });
    if (id) partLabelled(id);
  },
  back: () => dispatch({ type: 'BACK' }),
  query: (query) => dispatch({ type: 'SET_QUERY', query }),
};

export interface RoleGroup {
  id: string;
  ar: string;
  en: string;
  roles: { role: Role; fit: FitResult }[];
}

/**
 * The role menu for a filler (spec §7, §12.4): roles its parent's construction offers first
 * ("fits here"), then the registry's core roles that accept the filler, by family. The search
 * field finds every role. Nothing is hidden for good and nothing is refused: fit is advice.
 * "Fits here" ranks by fit, then by how often the learner has used them (`usage`, gap G17);
 * family groups rank by use alone. Search results are one list, best match first (the shared
 * search: exact > prefix > word-prefix > substring), then fit, then use. Ties keep registry order.
 */
export function roleMenu(
  view: View,
  filler: Node,
  parentId: Id | undefined,
  query: string,
  usage: Readonly<Record<string, number>> = {},
): RoleGroup[] {
  const parent = parentId ? view.doc.nodes[parentId] : undefined;
  const cx = parent?.kind === 'composition' ? parent.construction : null;
  // A part with no class yet may still take a role (a box may say only the role, as Tasheel
  // al-Nahw's do): fit needs the class, so before it is known every role is neutral, never
  // "unlisted" (labelling flow v3; unknown is not wrong).
  const unclassed = (filler.kind === 'leaf' || filler.kind === 'implicit') && !filler.wordClass;
  const fitOf = (r: Role): FitResult =>
    unclassed ? { fit: 'fits', failed: [] } : roleFit(view, r, filler, parentId);
  const used = (r: Role) => usage[r.id] ?? 0;
  const byFit = (a: { role: Role; fit: FitResult }, b: { role: Role; fit: FitResult }) =>
    fitRank(a.fit.fit) - fitRank(b.fit.fit) || used(b.role) - used(a.role);

  if (query.trim()) {
    const ordered = stillOffered(registry.roles)
      .map((role) => ({ role, fit: fitOf(role) }))
      .sort(byFit)
      .map((x) => x.role);
    const found = searchTerms(ordered, query).map((role) => ({ role, fit: fitOf(role) }));
    return found.length ? [{ id: 'matches', ar: 'النتائج', en: 'matches', roles: found }] : [];
  }
  const offered = rolesOfferedBy(cx)
    .map((role) => ({ role, fit: fitOf(role) }))
    .filter((x) => x.fit.fit !== 'unlisted');
  const here = new Set(offered.map((x) => x.role.id));
  const rest = stillOffered(registry.roles)
    .filter((r) => r.status === 'core' && !here.has(r.id))
    .map((role) => ({ role, fit: fitOf(role) }))
    .filter((x) => x.fit.fit !== 'unlisted');
  const out: RoleGroup[] = [];
  if (offered.length) {
    out.push({ id: 'here', ar: 'في هذا التركيب', en: 'fits here', roles: offered.sort(byFit) });
  }
  // Family groups keep registry order, except that roles the learner uses come first.
  return [...out, ...familyGroups(rest.sort((a, b) => used(b.role) - used(a.role)))];
}

function familyGroups(xs: { role: Role; fit: FitResult }[]): RoleGroup[] {
  return registry.families
    .map((f) => ({
      id: f.id,
      ar: f.ar,
      en: f.en ?? '',
      roles: xs.filter((x) => x.role.family === f.id),
    }))
    .filter((g) => g.roles.length > 0);
}

/** Role step (§4d): search first; the menu above, ranked, under the field. */
export function RoleStep({
  view,
  filler,
  parentId,
  current,
  query,
  active,
  actions = flowActions,
}: {
  view: View;
  /** The part or group being given a role (the field takes focus again when it changes). */
  filler: Node;
  parentId: Id | undefined;
  /** Its current role, shown pressed. */
  current: string | null | undefined;
  query: string;
  active: boolean;
  actions?: RoleStepActions;
}) {
  // Usage as it was when the menu opened (the editor prefetches it): chips never reorder under
  // the pointer. Without it (offline, previews) the menu keeps registry order.
  const qc = useQueryClient();
  const [usage] = useState(() => qc.getQueryData<Record<string, number>>(ROLE_USAGE));
  const groups = useMemo(
    () => roleMenu(view, filler, parentId, query, usage),
    [view, filler, parentId, query, usage],
  );
  const menu: SearchGroup[] = groups.map((g) => {
    const en = g.en || familyOf(g.id)?.en || '';
    return {
      id: g.id,
      name: `${g.ar}, ${en}`,
      head: (
        <>
          <span lang="ar" className={styles.groupAr}>
            {g.ar}
          </span>
          <span className={styles.groupEn}>{en}</span>
        </>
      ),
      options: g.roles.map(({ role: r, fit }) => {
        const note = FIT_NOTE[fit.fit];
        const name = labelOf(r, TARKIB);
        return {
          id: r.id,
          name: `${name}${note ? `, ${note}` : ''}`,
          title: [r.en, note].filter(Boolean).join(' · '),
          lang: 'ar',
          current: current === r.id,
          className: `${styles.chip} ${fit.fit === 'unlisted' ? styles.chipUnlisted : ''}`,
          style: chipVars(r),
          data: { 'data-role-chip': '', 'data-fit': fit.fit },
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
    };
  });

  return (
    <SearchMenu
      groups={menu}
      query={query}
      onQuery={actions.query}
      onPick={actions.pick}
      onBack={actions.back}
      label="Search all roles"
      placeholder="Search roles: فاعل, fa'il or subject"
      focusKey={active ? filler.id : null}
      empty={
        <p className={styles.empty}>
          No role matches “{query}”.{' '}
          <Link to={`/terms?kind=role&ar=${encodeURIComponent(query.trim())}`}>
            Add it to my terms
          </Link>
        </p>
      }
    />
  );
}
