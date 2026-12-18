import { applyOp, makeView, newDoc, partsInOrder, setRoleOp, setTypeOp } from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { SentenceCard, type SentenceCardProps } from './SentenceCard.tsx';

const card = (doc: Parameters<typeof makeView>[0], props: Partial<SentenceCardProps> = {}) =>
  render(
    <SentenceCard
      view={makeView(doc)}
      title="Sentence 1"
      onExport={async () => {}}
      generated="irab"
      onGenerated={() => {}}
      {...props}
    >
      <div />
    </SentenceCard>,
  );

describe('SentenceCard generated text', () => {
  it('is hidden until something is labelled', () => {
    card(newDoc('ذَهَبْتُ مِنَ البَيْتِ'));
    expect(screen.queryByRole('region', { name: 'Generated text' })).toBeNull();
  });

  it('lists only the parts that say something while the analysis is in progress', () => {
    let doc = newDoc('ذَهَبْتُ مِنَ البَيْتِ');
    const first = partsInOrder(makeView(doc))[0]?.id as string;
    doc = applyOp(doc, setTypeOp(makeView(doc), first, 'fiil') as never).doc;
    doc = applyOp(doc, setRoleOp(makeView(doc), first, 'role/fiil') as never).doc;
    card(doc);
    const text = screen.getByRole('region', { name: 'Generated text' });
    const items = within(text).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toContain('ذَهَبْتُ:');
  });

  it('shows a complete example as Complete', () => {
    card(examples.ex01 as NonNullable<typeof examples.ex01>);
    expect(screen.getByText('Complete')).toBeTruthy();
  });
});

describe('SentenceCard header', () => {
  it('switches between named readings and custom choices, and exposes relation visibility', () => {
    const doc = examples.ex02;
    if (!doc) throw new Error('Missing example 2');
    const onReading = vi.fn();
    const onRelations = vi.fn();
    const { unmount } = card(doc, { onReading, onRelations });
    expect(screen.getByText('2 words · 3 parts')).toBeTruthy();
    const reading = screen.getByRole('combobox', { name: 'Reading' });
    expect(screen.getByDisplayValue('Custom choices')).toBe(reading);
    const kufan = screen.getByRole<HTMLOptionElement>('option', { name: 'Kufan' });
    fireEvent.change(reading, { target: { value: kufan.value } });
    expect(onReading).toHaveBeenCalledWith(kufan.value);
    const relations = screen.getByRole('button', { name: 'Relations (2)' });
    expect(relations.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(relations);
    expect(onRelations).toHaveBeenCalledOnce();
    unmount();
    card(doc, { onReading, readingId: kufan.value, onRelations, relationsShown: true });
    fireEvent.change(screen.getByDisplayValue('Kufan'), { target: { value: '' } });
    expect(onReading).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('button', { name: 'Relations (2)', pressed: true })).toBeTruthy();
  });

  it('shows the splitting word instead of progress and keeps hints and overview available', () => {
    card(newDoc('وَبَاعَ'), { splitting: 'وَبَاعَ', hint: 'Make part', overview: 'Overview' });
    expect(screen.getByText('1 word')).toBeTruthy();
    expect(screen.getByText('Splitting').textContent).toBe('Splitting وَبَاعَ');
    expect(screen.queryByText('Not started')).toBeNull();
    expect(screen.getByText('Make part')).toBeTruthy();
    expect(screen.getByText('Overview')).toBeTruthy();
  });

  it.each([
    [{ state: 'saving' }, 'Saving…'],
    [{ state: 'saved' }, 'Saved'],
    [{ state: 'error', error: 'offline' }, 'Not saved: offline'],
  ] as const)('announces save status %s', (save, label) => {
    card(newDoc('ذهب'), { save });
    const message = screen.getByText(label);
    if (save.state === 'error') expect(message).toBe(screen.getByRole('alert'));
    else expect(message.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it.each([
    ['ذهب', '1 note'],
    ['ذهب زيد', '2 notes'],
  ])('counts open advisories for %s', (text, count) => {
    let doc = newDoc(text);
    for (const part of partsInOrder(makeView(doc))) {
      if (!part.edge) throw new Error('Missing role edge');
      // A past-tense verb in the subject role is a mismatch, not a blocker.
      doc = applyOp(doc, { op: 'class.set', nodeId: part.id, wordClass: 'class/fiil_madi' }).doc;
      doc = applyOp(doc, { op: 'role.set', edgeId: part.edge.id, role: 'role/fail' }).doc;
    }
    card(doc);
    expect(screen.getByTitle(/^Advisories:/).textContent).toBe(count);
  });

  it('starts progress at zero for an empty slot, then counts an elided subject as one part', () => {
    let doc = newDoc('…');
    const sentence = Object.values(doc.nodes).find(
      (n) => n.kind === 'composition' && !n.construction,
    );
    if (!sentence) throw new Error('Missing sentence group');
    doc = applyOp(doc, {
      op: 'slot.add',
      parentId: sentence.id,
      edgeId: 'subject',
      role: 'role/fail',
    }).doc;
    const { unmount } = card(doc);
    const bar = screen.getByRole('progressbar', { name: 'Parts labelled' });
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
    expect(bar.querySelector('span')?.style.width).toBe('0%');
    unmount();
    doc = applyOp(doc, {
      op: 'batch',
      label: 'Fill the subject slot',
      ops: [
        { op: 'implicit.create', nodeId: 'he', implicitKind: 'mahdhuf', text: 'هو' },
        { op: 'slot.fill', edgeId: 'subject', childId: 'he' },
      ],
    }).doc;
    card(doc);
    expect(screen.getByText('0 words · 1 part')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
  });
});
