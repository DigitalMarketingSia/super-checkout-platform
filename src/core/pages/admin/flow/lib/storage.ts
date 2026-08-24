import { type FunnelState } from '../types';
import { supabase } from '../../../../services/supabase';
import { toast } from 'sonner';

const DEFAULT_STATE: FunnelState = {
  nodes: [
    {
      id: 'start-1',
      type: 'funnelNode',
      position: { x: 100, y: 100 },
      data: {
        label: 'Instagram Ads',
        type: 'instagram',
        icon: 'https://cdn.simpleicons.org/instagram/E4405F',
        color: 'bg-pink-500/10 text-pink-500',
        category: 'Rede Social',
        notes: 'Campanha de tráfego pago para público frio',
        status: 'ativo',
      },
    },
    {
      id: 'page-1',
      type: 'funnelNode',
      position: { x: 500, y: 100 },
      data: {
        label: 'Landing Page',
        type: 'landing',
        icon: 'landing', 
        color: 'bg-blue-500/10 text-blue-500',
        category: 'Página',
        notes: 'Página de captura com oferta principal',
        status: 'ativo',
      },
    },
  ],
  edges: [
    {
      id: 'e1-2',
      source: 'start-1',
      target: 'page-1',
      type: 'conversion',
      data: { conversionRate: 15 },
    },
  ],
  viewport: { x: 0, y: 0, zoom: 0.7 },
};

const EMPTY_STATE: FunnelState = {
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 0.7 },
};

export interface LoadFunnelResult {
  state: FunnelState;
  name: string;
  error?: boolean;
}

export const loadFunnel = async (id?: string): Promise<LoadFunnelResult> => {
  if (!id) return { state: DEFAULT_STATE, name: 'Meu Projeto' };

  try {
    const { data, error } = await supabase
      .from('funnels')
      .select('state, name')
      .eq('id', id)
      .single();

    if (error) throw error;

    const savedState = data?.state as Partial<FunnelState> | null | undefined;
    if (savedState && Array.isArray(savedState.nodes) && Array.isArray(savedState.edges)) {
      return {
        state: {
          nodes: savedState.nodes,
          edges: savedState.edges,
          viewport: savedState.viewport || EMPTY_STATE.viewport,
        } as FunnelState,
        name: data.name || 'Meu Projeto',
      };
    }

    throw new Error('O funil salvo não possui um estado válido.');
  } catch (error) {
    console.error('Error parsing saved funnel:', error);
    toast.error('Erro ao carregar o funil salvo.');
  }
  
  return { state: EMPTY_STATE, name: 'Meu Projeto', error: true };
};

export const saveFunnel = async (
  id: string,
  state: FunnelState,
  name?: string,
  showToast: boolean = false,
): Promise<boolean> => {
  try {
    const updateData: any = { state, updated_at: new Date().toISOString() };
    if (name) updateData.name = name;

    const { error } = await supabase
      .from('funnels')
      .update(updateData)
      .eq('id', id);

    if (error) throw error;
    
    if (showToast) {
      toast.success('Projeto salvo com sucesso!');
    }
    return true;
  } catch (error) {
    console.error('Erro ao salvar:', error);
    if (showToast) {
      toast.error('Erro ao salvar o projeto.');
    }
    return false;
  }
};
