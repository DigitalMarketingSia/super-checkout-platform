import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate, useParams } from 'react-router';
import './index.css';
import { Editor } from './pages/Editor';
import { Dashboard } from './pages/Dashboard';
import { useFunnelStore } from './store/useFunnelStore';
import { loadFunnel } from './lib/storage';
import { migrateLegacyFunnelState } from './lib/legacyMigration';
import { useTranslation } from 'react-i18next';

function EditorWrapper() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation('admin');
  const {
    setNodes,
    setEdges,
    setViewport,
    setFunnelName,
    setCurrentFunnelId,
    calculateProjections,
  } = useFunnelStore();
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    let isActive = true;
    setIsLoading(true);
    setHasLoadError(false);
    setCurrentFunnelId(id ?? null);

    const loadData = async () => {
      const { state: data, name, error } = await loadFunnel(id);
      if (!isActive) return;

      if (error) {
        setHasLoadError(true);
        setIsLoading(false);
        return;
      }

      const migration = migrateLegacyFunnelState(data);
      if (migration.warnings.length > 0) {
        console.warn('[Flow] Avisos de compatibilidade:', migration.warnings);
      }

      setFunnelName(name);
      setNodes(migration.state.nodes || []);
      setEdges(migration.state.edges || []);
      setViewport(migration.state.viewport);
      // Persisted funnels must render their calculated stages immediately,
      // before the user changes any field on the canvas.
      calculateProjections();
      setIsLoading(false);
    };

    void loadData();
    return () => {
      isActive = false;
    };
  }, [id, setNodes, setEdges, setViewport, setFunnelName, setCurrentFunnelId, calculateProjections]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0b] text-sm font-bold uppercase tracking-[0.2em] text-[#27CBEF]">
        {t('flow.editor.loading', 'Carregando fluxo...')}
      </div>
    );
  }

  if (hasLoadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#0a0a0b] px-6 text-center text-white">
        <h1 className="text-2xl font-black uppercase tracking-tight">{t('flow.editor.load_error_title', 'Não foi possível carregar este fluxo')}</h1>
        <p className="max-w-md text-sm text-gray-400">{t('flow.editor.load_error_description', 'Volte para a lista de projetos e tente abrir o fluxo novamente.')}</p>
        <button
          type="button"
          onClick={() => navigate('/admin/flow')}
          className="rounded-xl bg-[#27CBEF] px-5 py-3 text-sm font-black uppercase tracking-wider text-black transition hover:bg-[#27CBEF]/80"
        >
          {t('flow.editor.back_to_projects', 'Voltar para meus funis')}
        </button>
      </div>
    );
  }

  return <Editor />;
}

export default function App() {
  const { undo, redo } = useFunnelStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="editor/:id" element={<EditorWrapper />} />
    </Routes>
  );
}
