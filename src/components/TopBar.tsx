export type WorkspaceView = 'agenda' | 'actions' | 'stakeholders' | 'facilitation';

interface TopBarProps {
  hasAgenda: boolean;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onPrimaryAction: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'agenda', label: 'Agenda Builder' },
  { id: 'actions', label: 'Action Items' },
  { id: 'stakeholders', label: 'Stakeholders' },
  { id: 'facilitation', label: 'Facilitation' },
];

export function TopBar({
  hasAgenda,
  activeView,
  onSelectView,
  onPrimaryAction,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            if (hasAgenda) onSelectView('agenda');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm"
        >
          Briefline
        </a>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav
          aria-label="Workspace views"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = hasAgenda && activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!hasAgenda}
                onClick={() => onSelectView(item.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm ${
                  !hasAgenda
                    ? 'text-slate-400 cursor-not-allowed'
                    : isActive
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {hasAgenda ? 'New Document' : 'Browse File'}
          </button>
        </div>
      </div>

      {/* Mobile compact view switcher when agenda is active */}
      {hasAgenda && (
        <div className="md:hidden border-t border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto bg-slate-50">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-blue-600 font-semibold underline underline-offset-4'
                    : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
