import { applyOp, makeView, newDoc, partsInOrder, setRoleOp, setTypeOp } from '@tarkeeb/core';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { examples } from '../app/examples.ts';
import { useSettings } from '../app/settings.ts';
import { SentenceCard } from './SentenceCard.tsx';

const card = (doc: Parameters<typeof makeView>[0]) =>
  render(
    <SentenceCard
      view={makeView(doc)}
      title="Sentence 1"
      onExport={async () => {}}
      generated="irab"
      onGenerated={() => {}}
    >
      <div />
    </SentenceCard>,
  );

describe('SentenceCard generated text', () => {
  afterEach(() => useSettings.setState({ generatedText: false }));

  it('stays hidden until there is something to read, even when switched on', () => {
    useSettings.setState({ generatedText: true });
    card(newDoc('ذَهَبْتُ مِنَ البَيْتِ'));
    expect(screen.queryByRole('region', { name: 'Generated text' })).toBeNull();
  });

  it('when enabled, lists only parts that have something to say', () => {
    useSettings.setState({ generatedText: true });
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

  it('shows Complete without a reading panel by default', () => {
    card(examples.ex01 as NonNullable<typeof examples.ex01>);
    expect(screen.getByText('Complete')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Generated text' })).toBeNull();
  });
});
