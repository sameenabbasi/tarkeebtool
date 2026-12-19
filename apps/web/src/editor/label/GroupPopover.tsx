import {
  type CompositionNode,
  constructionLabel,
  constructionsFor,
  type Id,
  labelOf,
  registry,
  searchTerms,
  setRoleOp,
  stillOffered,
  surfaceText,
  TARKIB,
  termLabel,
  type View,
} from '@tarkeeb/core';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../ui/Button.tsx';
import { usePhone } from '../../ui/breakpoints.ts';
import { type SearchGroup, SearchMenu } from '../../ui/SearchMenu.tsx';
import { type Popover, useDoc, useUi } from '../store.ts';
import { groupLabelled } from '../vimRuntime.ts';
import { Anchored } from './Anchored.tsx';
import styles from './LabelPopover.module.css';
import { RoleStep } from './RoleStep.tsx';

const KIND_NAMES = {
  clause: 'جملة',
  phrase: 'مركب',
  compound: 'مركب مزجي',
  wrapper: 'حكاية',
  text: 'نص',
};

/**
 * A group's popover (spec §13.2 "Group bottom-up" and "Give a group a role"): what it is (a
 * construction from the registry, ranked by how its content model fits the children's roles, or
 * an untyped group), then its role in its parent. Both steps are search first. After the role,
 * the next group or slot that needs work opens by itself (A · Vim).
 */
type GroupLabel = Extract<Popover, { kind: 'groupLabel' }>;

export function GroupPopover({
  view,
  popover,
  state = 'enter',
}: {
  view: View;
  popover: GroupLabel;
  state?: 'enter' | 'exit';
}) {
  const { id, step, query, review } = popover;
  const node = view.doc.nodes[id];
  const apply = useDoc((s) => s.apply);
  const ui = useUi.getState();
  if (node?.kind !== 'composition') return null;
  const parent = view.parentOf.get(id);
  const text = surfaceText(view, node);
  const close = () => ui.closePopover();
  const set = (patch: Partial<GroupLabel>) => ui.openPopover({ ...popover, ...patch });
  const active = state === 'enter';
  const members = view.children(node);
  const member = members.find((m) => m.node.id === review?.memberId);
  const list = () => set({ review: { memberId: null, query: '' } });
  const back = () => {
    if (member) list();
    else if (review) {
      const { review: _review, ...main } = popover;
      ui.openPopover(main);
    } else set({ step: 'construction', query: '' });
  };
  const reviewButton = members.length > 0 && (
    <Button variant="ghost" onClick={list}>
      Review member roles
    </Button>
  );
  const label = member
    ? `Choose the role of the member ${surfaceText(view, member.node)}`
    : review
      ? `Review member roles in ${text}`
      : `Choose the ${step === 'construction' ? 'construction' : 'role'} of the group ${text}`;

  return (
    <Anchored
      anchor={`[data-group-label="${CSS.escape(id)}"]`}
      label={label}
      caption={
        review ? (
          member ? (
            'Role of group member'
          ) : (
            'Member roles in'
          )
        ) : step === 'construction' ? (
          'Construction of'
        ) : (
          <>
            Role ·{' '}
            <span lang="ar" className={styles.captionAr}>
              {constructionLabel(node)}
            </span>
          </>
        )
      }
      title={member ? surfaceText(view, member.node) : text}
      onClose={close}
      onBack={review || step === 'role' ? back : undefined}
      state={state}
    >
      {review ? (
        member ? (
          <RoleStep
            key={member.node.id}
            view={view}
            filler={member.node}
            parentId={id}
            current={member.role}
            query={review.query}
            active={active}
            tools={
              member.role && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (apply(setRoleOp(view, member.node.id, null))) list();
                  }}
                >
                  Clear this role
                </Button>
              )
            }
            actions={{
              pick: (role) => {
                if (role === member.role || apply(setRoleOp(view, member.node.id, role))) list();
              },
              back,
              query: (q) => set({ review: { ...review, query: q } }),
            }}
          />
        ) : (
          <MemberRoles
            view={view}
            node={node}
            active={active}
            onMember={(memberId) => set({ review: { memberId, query: '' } })}
          />
        )
      ) : step === 'construction' ? (
        <ConstructionStep
          key="construction"
          view={view}
          node={node}
          query={query}
          active={active}
          tools={reviewButton}
          onQuery={(q) => set({ query: q })}
          onPick={(cx) => {
            if (cx !== node.construction)
              apply({ op: 'construction.set', nodeId: id, construction: cx });
            // The sentence under the text root, or a root, may still take a role (ابتدائية…).
            if (parent) set({ step: 'role', query: '' });
            else {
              close();
              groupLabelled(id);
            }
          }}
        />
      ) : (
        <RoleStep
          key="role"
          view={view}
          filler={node}
          parentId={parent?.parent.id}
          current={parent?.child.role}
          query={query}
          active={active}
          tools={reviewButton}
          actions={{
            pick: (roleId) => {
              apply(setRoleOp(view, id, roleId));
              close();
              groupLabelled(id);
            },
            back,
            query: (q) => set({ query: q }),
          }}
        />
      )}
    </Anchored>
  );
}

/** Review the roles already recorded on the members, without leaving or rewrapping the group. */
function MemberRoles({
  view,
  node,
  active,
  onMember,
}: {
  view: View;
  node: CompositionNode;
  active: boolean;
  onMember: (id: Id) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    if (active) list.current?.focus({ preventScroll: true });
  }, [active]);

  return (
    <ul
      ref={list}
      tabIndex={-1}
      className={styles.reviewList}
      aria-label="Roles of the group members"
    >
      {view.children(node).map(({ node: member, role, choiceId }) => {
        const choice = choiceId ? view.doc.nodes[choiceId] : null;
        const alt =
          choice?.kind === 'choice'
            ? choice.alternatives.find((a) => a.id === view.selection[choice.id])
            : null;
        const contents = (
          <>
            <span lang="ar" dir="rtl" className={styles.groupAr}>
              {surfaceText(view, member)}
            </span>
            {role ? (
              <span lang="ar" dir="rtl">
                {termLabel(role, TARKIB)}
              </span>
            ) : (
              <span>No role</span>
            )}
          </>
        );
        return (
          <li key={member.id}>
            {alt?.role !== undefined ? (
              <div className={styles.menuActions}>
                {contents} <span>Set by this alternative</span>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => onMember(member.id)}>
                {contents}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ConstructionStep({
  view,
  node,
  query,
  active,
  tools,
  onQuery,
  onPick,
}: {
  view: View;
  node: CompositionNode;
  query: string;
  active: boolean;
  tools: React.ReactNode;
  onQuery: (q: string) => void;
  onPick: (cx: string | null) => void;
}) {
  const phone = usePhone();
  const kids = useMemo(() => view.children(node), [view, node]);
  const ranked = useMemo(() => constructionsFor(kids), [kids]);
  const offered = stillOffered(registry.constructions).filter(
    (cx) => cx.status !== 'draft' && cx.kind !== 'text',
  );
  const [browseAll, setBrowseAll] = useState(false);
  const fits = ranked.filter((r) => r.unexpected === 0 && r.matched > 0 && offered.includes(r.cx));
  const canFilter = kids.some((k) => k.role);
  const shown = (() => {
    if (query.trim()) {
      // Best match first (the shared search), the content-model fit breaking ties.
      const matches = ranked.filter((r) => offered.includes(r.cx) || r.cx.id === node.construction);
      return searchTerms(
        matches.map((r) => r.cx),
        query,
      ).flatMap((cx) => matches.filter((r) => r.cx.id === cx.id));
    }
    // Fit orders the offers, but never locks the learner out of a construction.
    return canFilter && !browseAll
      ? fits
      : offered.flatMap((cx) => ranked.filter((r) => r.cx.id === cx.id));
  })();

  // Search results stay one ranked list; the fitting set is grouped by kind.
  const groups: SearchGroup[] = [];
  // The sheet uses full-width rows; on desktop these are chips.
  const option = (r: (typeof shown)[number]) => {
    const name = labelOf(r.cx);
    return {
      id: r.cx.id,
      label: phone ? (
        <span dir="rtl" className={styles.rowAr}>
          {name}
        </span>
      ) : (
        name
      ),
      name,
      lang: 'ar',
      title: r.missing ? `${r.missing} required part(s) still missing` : undefined,
      current: node.construction === r.cx.id,
      className: phone ? styles.row : `${styles.chip} ${styles.chipNeutral}`,
      data: { 'data-cx': '' },
    };
  };
  if (query.trim()) {
    groups.push({ id: 'matches', name: 'النتائج', options: shown.map(option) });
  } else {
    for (const r of shown) {
      let g = groups.find((x) => x.id === r.cx.kind);
      if (!g) {
        const name = KIND_NAMES[r.cx.kind];
        g = {
          id: r.cx.kind,
          name,
          head: (
            <span lang="ar" dir="rtl" className={styles.groupAr}>
              {name}
            </span>
          ),
          options: [],
        };
        groups.push(g);
      }
      g.options.push(option(r));
    }
  }
  // "Untyped group" is always on offer (spec §13.2), last.
  groups.push({
    id: 'untyped',
    name: 'Untyped group',
    // The option says it; a visible heading over it would say it twice.
    head: <span className="visually-hidden">Untyped group</span>,
    options: [
      {
        id: 'untyped',
        label: 'Untyped group',
        name: 'Untyped group',
        current: node.construction === null,
        className: styles.textButton,
      },
    ],
  });

  return (
    <SearchMenu
      groups={groups}
      layout={phone ? 'list' : 'chips'}
      dir={phone ? 'ltr' : 'rtl'}
      query={query}
      onQuery={onQuery}
      onPick={(cx) => onPick(cx === 'untyped' ? null : cx)}
      label="Search all constructions"
      placeholder="Search constructions"
      focusKey={active ? node.id : null}
      scope={browseAll ? 'all' : 'fits'}
      tools={
        <>
          <div className={styles.menuActions}>
            {canFilter && !query.trim() && (
              <Button variant="secondary" onClick={() => setBrowseAll(!browseAll)}>
                {browseAll ? 'Show fits only' : 'Browse all constructions'}
              </Button>
            )}
            {tools}
          </div>
          {canFilter && !browseAll && !query.trim() && !fits.length && (
            <p className={styles.empty}>
              No construction lists all these roles. Browse all or review the member roles.
            </p>
          )}
        </>
      }
      empty={
        <p className={styles.empty}>
          {query ? `No construction matches “${query}”.` : 'Search to see every construction.'}
        </p>
      }
    />
  );
}
