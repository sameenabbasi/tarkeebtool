import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  caseOfPosition,
  type FitResult,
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
import { useSettings } from '../../app/settings.ts';
import { Latin } from '../../ui/Latin.tsx';
import { type SearchGroup, SearchMenu, type SearchOption } from '../../ui/SearchMenu.tsx';
import styles from './LabelPopover.module.css';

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

export interface RoleStepActions {
  pick: (roleId: string) => void;
  back: () => void;
  query: (q: string) => void;
}

export interface RoleChoice {
  role: Role;
  fit: FitResult;
}

export interface RoleGroup {
  id: string;
  ar: string;
  roles: RoleChoice[];
}

/** Freeze usage while the menu is open so choices don't reorder under the pointer. */
export function useRoleUsage() {
  const qc = useQueryClient();
  const [usage] = useState(() => qc.getQueryData<Record<string, number>>(ROLE_USAGE));
  return usage;
}

export function roleOption(
  { role, fit }: RoleChoice,
  current: string | null | undefined,
  kind?: 'role' | 'shared name',
  translit = false,
): SearchOption {
  const name = labelOf(role, TARKIB);
  const note = FIT_NOTE[fit.fit];
  return {
    id: role.id,
    name: `${name}${kind ? ', role' : ''}${note ? `, ${note}` : ''}`,
    title: note || undefined,
    lang: 'ar',
    current: current === role.id,
    className: `${styles.chip} ${fit.fit === 'unlisted' ? styles.chipUnlisted : ''}`,
    style: chipVars(role),
    data: { 'data-role-chip': '', 'data-kind': 'role', 'data-fit': fit.fit },
    label: (
      <span className={styles.chipStack}>
        <span lang="ar" dir="rtl" className={styles.chipLabel}>
          <span>
            {name}
            {fit.fit === 'notes' && (
              <span aria-hidden="true" className={styles.fitMark}>
                {' '}
                •
              </span>
            )}
          </span>
          {kind === 'shared name' && (
            <span className={styles.chipKind} aria-hidden="true">
              دور
            </span>
          )}
        </span>
        <Latin text={name} on={translit} />
      </span>
    ),
  };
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
  browseAll = false,
): RoleGroup[] {
  const parent = parentId ? view.doc.nodes[parentId] : undefined;
  const cx = parent?.kind === 'composition' ? parent.construction : null;
  // Without a word class there is no evidence to rank fit.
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
    return found.length ? [{ id: 'matches', ar: 'النتائج', roles: found }] : [];
  }
  const offered = rolesOfferedBy(cx)
    .map((role) => ({ role, fit: fitOf(role) }))
    .filter((x) => x.fit.fit !== 'unlisted');
  const here = new Set(offered.map((x) => x.role.id));
  const rest = stillOffered(registry.roles)
    .filter((r) => (browseAll || r.status === 'core') && !here.has(r.id))
    .map((role) => ({ role, fit: fitOf(role) }))
    .filter((x) => browseAll || x.fit.fit !== 'unlisted');
  const out: RoleGroup[] = [];
  if (offered.length) {
    out.push({ id: 'here', ar: 'في هذا التركيب', roles: offered.sort(byFit) });
  }
  // Family groups keep registry order, except that roles the learner uses come first.
  return [...out, ...familyGroups(rest.sort((a, b) => used(b.role) - used(a.role)))];
}

function familyGroups(xs: { role: Role; fit: FitResult }[]): RoleGroup[] {
  return registry.families
    .map((f) => ({
      id: f.id,
      ar: f.ar,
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
  tools,
  actions,
}: {
  view: View;
  /** The part or group being given a role (the field takes focus again when it changes). */
  filler: Node;
  parentId: Id | undefined;
  /** Its current role, shown pressed. */
  current: string | null | undefined;
  query: string;
  active: boolean;
  tools?: React.ReactNode;
  actions: RoleStepActions;
}) {
  const usage = useRoleUsage();
  const translit = useSettings((s) => s.transliteration);
  const groups = useMemo(
    () => roleMenu(view, filler, parentId, query, usage),
    [view, filler, parentId, query, usage],
  );
  const menu: SearchGroup[] = groups.map((g) => ({
    id: g.id,
    name: g.ar,
    head: (
      <span lang="ar" dir="rtl" className={styles.groupAr}>
        {g.ar}
      </span>
    ),
    options: g.roles.map((choice) => roleOption(choice, current, undefined, translit)),
  }));

  return (
    <SearchMenu
      groups={menu}
      query={query}
      onQuery={actions.query}
      onPick={actions.pick}
      onBack={actions.back}
      tools={tools}
      label="Search all roles"
      placeholder="Search roles"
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
