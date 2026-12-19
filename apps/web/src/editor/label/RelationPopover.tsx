import {
  type Id,
  newId,
  registry,
  roleOf,
  searchTerms,
  stillOffered,
  surfaceText,
  type View,
} from '@tarkeeb/core';
import { SearchMenu } from '../../ui/SearchMenu.tsx';
import { useDoc, useUi } from '../store.ts';
import { Anchored } from './Anchored.tsx';
import styles from './LabelPopover.module.css';

/** The element a node is drawn as: a part's column or a group's label. */
export const anchorOf = (view: View, id: Id) =>
  view.doc.nodes[id]?.kind === 'composition'
    ? `[data-group-label="${CSS.escape(id)}"]`
    : `[data-part-column="${CSS.escape(id)}"]`;

/**
 * Link two constituents with a typed relation (spec §6, §13.2 "Link two constituents"): رابط،
 * عائد، صاحب الحال، تعلق، العامل… Relations sit beside the tree; they never change it. The relation
 * the first node's role expects (e.g. رابط for a khabar clause) is offered first. Search first.
 */
export function RelationPopover({
  view,
  from,
  to,
  query,
  state = 'enter',
}: {
  view: View;
  from: Id;
  to: Id;
  query: string;
  state?: 'enter' | 'exit';
}) {
  const apply = useDoc((s) => s.apply);
  const a = view.doc.nodes[from];
  const b = view.doc.nodes[to];
  if (!a || !b) return null;
  const expects = roleOf(view.parentOf.get(from)?.child.role)?.expects_relation;
  const types = stillOffered(registry.relations).sort(
    (x, y) => Number(y.id === expects) - Number(x.id === expects),
  );
  const shown = searchTerms(types, query);
  const name = (id: Id) => surfaceText(view, view.resolve(id));
  const ui = useUi.getState();
  const done = () => {
    ui.closePopover();
    ui.setPending(null);
    ui.endTool();
  };

  return (
    <Anchored
      anchor={anchorOf(view, to)}
      label={`Relation from ${name(from)} to ${name(to)}`}
      caption="Relation"
      title={`${name(from)} ← ${name(to)}`}
      onClose={done}
      state={state}
    >
      <SearchMenu
        groups={[
          {
            id: 'relations',
            name: 'Relations',
            options: shown.map((t) => ({
              id: t.id,
              label: t.ar,
              name: t.ar,
              lang: 'ar',
              title: t.en,
              className: `${styles.chip} ${styles.chipNeutral}`,
            })),
          },
        ]}
        query={query}
        onQuery={(q) => ui.openPopover({ kind: 'relation', from, to, query: q })}
        onPick={(type) => {
          const ok = apply({
            op: 'relation.add',
            relation: { id: newId(), type, from: { node: from }, to: { node: to } },
          });
          if (ok) ui.showRelation(type);
          done();
        }}
        label="Search relations"
        placeholder="Search relations: رابط, taalluq or link"
        focusKey={state === 'enter' ? `${from}:${to}` : null}
        empty={<p className={styles.empty}>No relation matches “{query}”.</p>}
      />
    </Anchored>
  );
}
