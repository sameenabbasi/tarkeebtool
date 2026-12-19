import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs.tsx';

const items = [
  { id: 'books', label: 'Books' },
  { id: 'verbs', label: 'Verbs', labelAr: 'فعل', count: 0 },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Destination() {
  const { pathname, state } = useLocation();
  return (
    <span>
      {pathname} from {state?.from}
    </span>
  );
}

describe('Tabs', () => {
  it('moves the single tab stop without picking and restores it when focus leaves', () => {
    const onChange = vi.fn();
    render(<Tabs items={items} label="Contents" value="books" onChange={onChange} />);
    const books = screen.getByRole('tab', { selected: true, name: 'Books' });
    const verbs = screen.getByRole('tab', { selected: false, name: /فعل\s*Verbs\s*0/ });
    expect(screen.getByText('فعل').lang).toBe('ar');
    books.focus();
    expect(fireEvent.keyDown(books, { key: 'ArrowDown' })).toBe(true);
    expect(fireEvent.keyDown(books, { key: 'End' })).toBe(false);
    expect(document.activeElement).toBe(verbs);
    expect([books.tabIndex, verbs.tabIndex]).toEqual([-1, 0]);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(verbs);
    expect(onChange).toHaveBeenCalledWith('verbs');
    act(() => verbs.blur());
    expect([books.tabIndex, verbs.tabIndex]).toEqual([0, -1]);
  });

  it('carries the origin through a route tab', async () => {
    render(
      <MemoryRouter>
        <Tabs
          label="Routes"
          value="books"
          items={[{ id: 'verbs', label: 'Verbs', href: '/verbs', state: { from: 'library' } }]}
        />
        <Destination />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Verbs' }));
    expect(await screen.findByText('/verbs from library')).toBeTruthy();
  });

  it('slides from the last route tab, remeasures after resize, and clears a stale pill', () => {
    vi.useFakeTimers();
    let resize: () => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    let width = 70;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width);
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.dataset.tab === 'verbs' ? 80 : 0;
    });
    const tabs = (value: string) => <Tabs items={items} value={value} label="Banks" />;
    const pill = () =>
      screen.getByRole('tablist').querySelector<HTMLElement>('[aria-hidden="true"]');
    const first = render(tabs('books'));
    expect(pill()?.style.width).toBe('70px');
    first.unmount();
    const { rerender } = render(tabs('verbs'));
    expect(pill()?.style.transform).toBe('translate(0px)');
    act(() => {
      vi.advanceTimersToNextFrame();
    });
    expect(pill()?.style.transform).toBe('translate(80px)');
    width = 110;
    act(() => resize());
    expect(pill()?.style.width).toBe('110px');
    rerender(tabs('detail'));
    expect(pill()).toBeNull();
    rerender(tabs('verbs'));
    expect(pill()?.style.width).toBe('110px');
  });
});
