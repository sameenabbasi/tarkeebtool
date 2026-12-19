import { Button } from '../ui/Button.tsx';
import { Icon } from '../ui/Icon.tsx';
import { setOverview, useDiagramView } from './follow.ts';

/**
 * The overview's button (docs/HANDOFF-mobile.md §4h): the whole sentence scaled to the width, and
 * back. Phones only: the editor puts it at the card header's end, where frame A draws it (§3a).
 */
export function OverviewToggle() {
  const on = useDiagramView((s) => s.overview);
  const can = useDiagramView((s) => s.canOverview);
  return (
    <Button
      iconOnly
      aria-pressed={on}
      aria-label={on ? 'Zoom back' : 'Overview: the whole sentence'}
      title={
        on
          ? 'Zoom back (or tap a word)'
          : can
            ? 'See the whole sentence at once'
            : 'The whole sentence already shows'
      }
      disabled={!on && !can}
      data-overview-toggle=""
      icon={<Icon name={on ? 'zoomIn' : 'zoomOut'} size={22} />}
      onClick={() => setOverview(!on)}
    />
  );
}
