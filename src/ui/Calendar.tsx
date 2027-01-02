import { useSearchParams } from 'react-router-dom';
import { PageHead } from './PageHead.tsx';
import { PartGuard } from './Guard.tsx';
import { useSwipeTabs } from './native.ts';
import { Mine } from './CalendarMine.tsx';
import { Group } from './CalendarEveryone.tsx';

export function Calendar() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'mine';
  const swipe = useSwipeTabs(['mine', 'group'], view, (id) => setParams({ view: id }));
  return (
    <div className="stack" ref={swipe}>
      <PageHead title="Calendar" />
      <div className="segment" role="group" aria-label="Calendar view">
        {[
          ['mine', 'My days'],
          ['group', 'Everyone'],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={view === id}
            onClick={() => {
              if (view !== id) setParams({ view: id });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="swap" key={view}>
        <PartGuard part={view === 'mine' ? 'your days' : 'everyone’s days'}>{view === 'mine' ? <Mine /> : <Group />}</PartGuard>
      </div>
    </div>
  );
}
