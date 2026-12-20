import { labelOf, type Part, searchTerms, TARKIB, type View } from '@tarkeeb/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../ui/Button.tsx';
import { type SearchGroup, SearchMenu } from '../../ui/SearchMenu.tsx';
import { partLabelled } from '../vimRuntime.ts';
import { contextRoles } from './contextRoles.ts';
import styles from './LabelPopover.module.css';
import type { LabelPopoverState } from './labelFlow.ts';
import { type RoleChoice, roleMenu, roleOption, useRoleUsage } from './RoleStep.tsx';
import { dispatch, undoLastLabel } from './runtime.ts';
import { detailedTypes, typeOption, wordTypeGroup } from './wordTypes.tsx';

const COMMON = {
  ism: ['role/fail', 'role/mubtada', 'role/khabar', 'role/maful_bih', 'role/majrur'],
  fiil: ['role/fiil', 'role/fiil_naqis', 'role/fiil_qasam'],
  harf: ['role/harf_jarr', 'role/harf_atf', 'role/harf_nida'],
};

const nameOf = (term: Parameters<typeof labelOf>[0]) => labelOf(term, TARKIB);

export function LabelStep({
  view,
  part,
  pop,
  active,
}: {
  view: View;
  part: Part;
  pop: LabelPopoverState;
  active: boolean;
}) {
  const { query, step, back } = pop;
  const mixed = step === 'label';
  const optional = mixed || back === 'label';
  const usage = useRoleUsage();
  const [browse, setBrowse] = useState(false);
  const searching = !!query.trim();

  const families =
    step === 'class' ? [] : roleMenu(view, part.node, part.parentId, query, usage, true);
  const allRoles = families.flatMap((g) => g.roles);
  const byId = new Map(allRoles.map((choice) => [choice.role.id, choice]));
  const here = families.find((g) => g.id === 'here')?.roles.map(({ role }) => role.id) ?? [];
  const roles =
    searching || browse
      ? allRoles
      : [
          ...new Set([
            ...(part.role ? [part.role] : []),
            // What the words before suggest (اسم كان after كان…), then the construction's roles.
            ...contextRoles(view, part),
            ...here,
            ...(part.type ? COMMON[part.type] : []),
            ...allRoles.filter(({ fit }) => fit.fit !== 'unlisted').map(({ role }) => role.id),
          ]),
        ]
          .flatMap((id) => byId.get(id) ?? [])
          .slice(0, part.type === 'ism' ? 5 : 4);

  const allTypes = step === 'role' ? [] : detailedTypes(part.type);
  const types = searching
    ? searchTerms(allTypes, query)
    : browse
      ? allTypes
      : [
          ...allTypes.filter((c) => c.id === part.wordClass),
          ...allTypes.filter((c) => c.id !== part.wordClass && c.parent === `class/${part.type}`),
        ].slice(0, 3);
  const typeNames = new Set(types.map(nameOf));
  const roleNames = new Set(roles.map(({ role }) => nameOf(role)));

  const roleGroup = (id: string, name: string, choices: RoleChoice[]): SearchGroup => ({
    id,
    name,
    head: (
      <span lang="ar" dir="rtl" className={styles.groupAr}>
        {name}
      </span>
    ),
    options: choices.map((choice) =>
      roleOption(
        choice,
        part.role,
        typeNames.has(nameOf(choice.role)) ? 'shared name' : mixed ? 'role' : undefined,
      ),
    ),
  });
  const roleGroups =
    browse && !searching
      ? families.map((g) => roleGroup(g.id, g.ar, g.roles))
      : [roleGroup('roles', 'الإعراب', roles)];
  const typeGroup = wordTypeGroup(types.map((c) => typeOption(c, part, roleNames.has(nameOf(c)))));
  const firstRole = roles[0]?.role;
  const firstType = types[0];
  const typeLeads =
    searching &&
    firstType &&
    (!firstRole || searchTerms([firstRole, firstType], query)[0]?.id === firstType.id);

  const field = mixed
    ? 'Search roles and word types'
    : step === 'role'
      ? 'Search all roles'
      : 'Search word types';
  const canBrowse = step !== 'class' || allTypes.length > 3;
  const browsing = browse && !searching;
  return (
    <SearchMenu
      className={styles.labelMenu}
      groups={typeLeads ? [typeGroup, ...roleGroups] : [...roleGroups, typeGroup]}
      query={query}
      scope={browsing ? 'all' : 'shortlist'}
      onQuery={(query) => dispatch({ type: 'SET_QUERY', query })}
      onPick={(id) => {
        if (id.startsWith('class/')) dispatch({ type: 'PICK_CLASS', classId: id });
        else {
          dispatch({ type: 'PICK_ROLE', roleId: id });
          partLabelled(part.id);
        }
      }}
      onBack={back ? () => dispatch({ type: 'BACK' }) : undefined}
      onUndo={undoLastLabel}
      onKey={(e) => {
        if (!query && optional && e.key === ' ') {
          dispatch({ type: 'SKIP' });
          return true;
        }
        return false;
      }}
      label={field}
      placeholder={mixed ? 'Search labels' : step === 'role' ? 'Search roles' : 'Search types'}
      focusKey={active ? part.id : null}
      searchAction={
        canBrowse && (
          <Button
            className={styles.browse}
            aria-expanded={browsing}
            onClick={() => {
              if (query) dispatch({ type: 'SET_QUERY', query: '' });
              setBrowse(!browsing);
            }}
          >
            {browsing ? 'Show fewer' : 'Browse all'}
          </Button>
        )
      }
      empty={
        <p className={styles.empty}>
          Nothing matches “{query}”.{' '}
          {step !== 'class' && (
            <Link to={`/terms?kind=role&ar=${encodeURIComponent(query.trim())}`}>
              Add it to my terms
            </Link>
          )}
        </p>
      }
    />
  );
}
