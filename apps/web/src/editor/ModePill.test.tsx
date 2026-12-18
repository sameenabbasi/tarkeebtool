import * as core from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModeChip, ModePill } from './ModePill.tsx';

const status = () => screen.getByRole('status').textContent;
const button = (name: string) => screen.getByRole('button', { name });

describe('ModePill', () => {
  it('announces changes in the selection and identifies the source or slot in Arabic', () => {
    const { rerender } = render(<ModePill mode="normal" />);
    expect(status()).toBe('NORMAL');
    rerender(<ModePill mode="visual" count={3} />);
    expect(status()).toContain('(3)');
    rerender(<ModePill mode="relate" source="ذَهَبَ" />);
    expect(status()).toContain('ذَهَبَ → ?');
    expect(screen.getByText('ذَهَبَ').lang).toBe('ar');
    rerender(<ModePill mode="fill" slot="مجرور" />);
    expect(screen.getByText('مجرور').lang).toBe('ar');
    expect(status()).not.toContain('→');
  });

  it('counts only words on the Word forms pass and omits an empty counter', () => {
    const { rerender } = render(<ModePill mode="form" form={{ n: 2, m: 5 }} />);
    expect(screen.getByText('الصرف').lang).toBe('ar');
    expect(status()).toContain('WORD FORMS');
    expect(status()).toContain('2/5');
    rerender(<ModePill mode="form" form={{ n: 0, m: 0 }} />);
    expect(status()).not.toContain('/');
  });

  it('keeps the English mode name without a registry caption', ({ onTestFinished }) => {
    const groups = vi.spyOn(core, 'attributeGroups').mockReturnValue([]);
    onTestFinished(() => groups.mockRestore());
    render(<ModePill mode="form" />);
    expect(status()).toContain('WORD FORMS');
    expect(status()).not.toContain('الصرف');
  });
});

describe('ModeChip', () => {
  const actions = () => ({
    state: 'enter' as const,
    onCancel: vi.fn(),
    onPreset: vi.fn(),
    onGroup: vi.fn(),
  });

  it('enables presets at one pick and grouping at two', () => {
    const props = { ...actions(), picking: true, mode: 'visual' as const };
    const { rerender } = render(<ModeChip {...props} />);
    expect(status()).toBe('PICKING (0)');
    const preset = button('Preset…');
    const group = button('Group them');
    expect(preset.hasAttribute('disabled')).toBe(true);
    rerender(<ModeChip {...props} count={1} />);
    fireEvent.click(preset);
    expect(props.onPreset).toHaveBeenCalledOnce();
    expect(group.hasAttribute('disabled')).toBe(true);
    rerender(<ModeChip {...props} count={2} />);
    expect(status()).toBe('PICKING (2)');
    fireEvent.click(group);
    expect(props.onGroup).toHaveBeenCalledOnce();
  });

  it('offers only Cancel outside picking and becomes inert as it leaves', () => {
    const props = { ...actions(), picking: false };
    const { rerender } = render(<ModeChip {...props} mode="relate" source="ذَهَبَ" />);
    expect(status()).toContain('ذَهَبَ → ?');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    rerender(<ModeChip {...props} mode="fill" slot="فاعل" />);
    expect(screen.getByText('فاعل').lang).toBe('ar');
    fireEvent.click(button('Cancel'));
    expect(props.onCancel).toHaveBeenCalledOnce();
    rerender(<ModeChip {...props} mode="fill" slot="فاعل" state="exit" />);
    expect(screen.getByRole('toolbar', { name: 'fill mode' }).hasAttribute('inert')).toBe(true);
  });
});
