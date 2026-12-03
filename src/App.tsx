import { useRef, useState } from 'react';
import { CraftedAgenda } from './types/agenda';
import { TopBar, WorkspaceView } from './components/TopBar';
import { DocumentIntake } from './components/DocumentIntake';
import { AgendaWorkspace } from './components/AgendaWorkspace';

export default function App() {
  const [agenda, setAgenda] = useState<CraftedAgenda | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceView>('agenda');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleAgendaCrafted(crafted: CraftedAgenda) {
    setAgenda(crafted);
    setActiveView('agenda');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePrimaryTopBarAction() {
    if (agenda) {
      setAgenda(null);
      setActiveView('agenda');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      fileInputRef.current?.click();
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        hasAgenda={Boolean(agenda)}
        activeView={activeView}
        onSelectView={setActiveView}
        onPrimaryAction={handlePrimaryTopBarAction}
      />

      <div className="flex-1">
        {agenda ? (
          <AgendaWorkspace
            agenda={agenda}
            activeView={activeView}
            onChangeView={setActiveView}
            onUpdateAgenda={setAgenda}
          />
        ) : (
          <DocumentIntake
            fileInputRef={fileInputRef}
            onAgendaCrafted={handleAgendaCrafted}
          />
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white mt-16 no-print">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Briefline — Structured Meeting Agenda Architect</span>
          <span>Supports .docx, .md, and .txt briefs</span>
        </div>
      </footer>
    </div>
  );
}
