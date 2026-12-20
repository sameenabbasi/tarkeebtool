import type { Geometry, Id, Scene } from '@tarkeeb/core';

/*
 * The study view: the diagram as a learner draws it by hand on a printed sentence. Each word gets
 * a small bracket right under it and one label, its most specific (حرف استئناف, not حرف and then
 * حرف استئناف); each group one label too, its role (خبر كان) or, for the sentence, its type. And
 * colour says which construction a part belongs to: كان, its اسم and its خبر share one colour.
 */

/** How many construction colours tokens.css defines (`--group-1` … `--group-6`). */
export const GROUP_COLOURS = 6;

/**
 * One label per word: the class row goes, and the word's bracket moves up under the word with its
 * one label below it. A group's label takes a role chip's height, and nothing hangs under it, so
 * bracket rows sit closer.
 */
export function oneLabelGeometry(geo: Geometry): Geometry {
  const compact = geo.name === 'compact';
  const gap = compact ? 4 : 6;
  const barHeight = compact ? 8 : 10;
  const barY = geo.tileY + geo.tileHeight + gap;
  const roleY = barY + barHeight + gap;
  const rl = geo.rowLabels;
  return {
    ...geo,
    barY,
    barHeight,
    roleY,
    typeY: roleY,
    bracketTop: roleY + geo.roleHeight + (compact ? 20 : 24),
    labelHeight: geo.roleHeight,
    rowStep: geo.labelGap + geo.roleHeight + (compact ? 24 : 28),
    rowLabels: rl ? { ...rl, type: roleY, role: roleY + geo.roleHeight / 2 - 8 } : null,
  };
}

/**
 * The scene with one label per group: a group that has a role shows only the role, in the label's
 * place, and the line to its parent starts right under it. Returns the ids of the groups whose
 * label is now their role (drawn as a role chip). The class row is dropped from the row captions.
 */
export function oneLabelScene(S: Scene): { S: Scene; roleLabelled: Set<Id> } {
  const G = S.geo;
  const roleLabelled = new Set<Id>();
  const bottom = new Map<Id, number>();
  const brackets = S.brackets.map((b) => {
    if (!b.role) {
      bottom.set(b.nodeId, b.label.y + b.label.height);
      return { ...b, anchor: { ...b.anchor, y: b.label.y + b.label.height } };
    }
    roleLabelled.add(b.nodeId);
    const centre = b.label.x + b.label.width / 2;
    const label = {
      text: b.role.text,
      x: centre - b.role.width / 2,
      y: b.label.y,
      width: b.role.width,
      height: G.labelHeight,
    };
    bottom.set(b.nodeId, label.y + label.height);
    return { ...b, label, role: null, anchor: { ...b.anchor, y: label.y + label.height } };
  });
  for (const b of brackets)
    b.drops = b.drops.map((d) => ({ ...d, y1: bottom.get(d.nodeId) ?? d.y1 }));
  const anyChip = S.tiles.some((t) => t.roleLabel || t.classLabel);
  const contentBottom = Math.max(
    S.top + G.tileY + G.tileHeight,
    anyChip ? S.top + G.roleY + G.roleHeight : 0,
    ...brackets.map((b) => b.anchor.y),
  );
  const wordsOnly = !anyChip && !brackets.length;
  return {
    S: {
      ...S,
      brackets,
      rows: S.rows.filter((r) => r.id !== 'type'),
      contentBottom,
      height: wordsOnly
        ? S.height
        : contentBottom + (anyChip || brackets.length ? G.bottomPadding : 0),
    },
    roleLabelled,
  };
}

/** A CSS colour per node: the colour of the construction it is a part of. */
export interface ConstructionColours {
  /** A word's or group's colour: its parent group's (its bracket, label, chip and tile edge). */
  of: (id: Id) => string | undefined;
  /** A group's own colour, the one its parts wear. */
  own: (id: Id) => string | undefined;
}

/**
 * Colours by construction. Every group gets a colour of its own, which its members wear (a word's
 * bracket, chip and tile edge; a member group's bracket line and label), so the parts of one
 * construction share a colour and a construction inside it stands out in another. A group with no
 * parent (the sentence) is drawn in its own colour, the one its parts wear. Colours are handed out from the outside in, then
 * right to left, and a group never gets its parent's colour.
 */
export function constructionColours(S: Scene): ConstructionColours {
  const parent = new Map<Id, Id>();
  for (const b of S.brackets) for (const d of b.drops) parent.set(d.nodeId, b.nodeId);
  const depth = (id: Id): number => {
    let n = 0;
    for (let p = parent.get(id); p; p = parent.get(p)) n++;
    return n;
  };
  const order = [...S.brackets].sort((a, b) => depth(a.nodeId) - depth(b.nodeId) || b.x2 - a.x2);
  const own = new Map<Id, number>();
  let next = 0;
  for (const b of order) {
    const p = parent.get(b.nodeId);
    let n = next % GROUP_COLOURS;
    if (p !== undefined && own.get(p) === n) n = (n + 1) % GROUP_COLOURS;
    own.set(b.nodeId, n);
    next = n + 1;
  }
  const colour = (n: number | undefined) => (n === undefined ? undefined : `var(--group-${n + 1})`);
  return {
    of: (id) => {
      const p = parent.get(id);
      return colour(p === undefined ? own.get(id) : own.get(p));
    },
    own: (id) => colour(own.get(id)),
  };
}
