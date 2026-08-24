import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Save,
  Layout,
  Target,
  FileText,
  Trash2,
  TrendingUp,
  Link2,
  Zap,
  Package,
  CheckCircle,
  ArrowUpCircle,
  ArrowDownCircle,
  CreditCard,
  RefreshCw,
  DollarSign,
  MousePointer2
} from 'lucide-react';
import { resolveNodeIcon } from '../lib/icons';
import { useFunnelStore } from '../store/useFunnelStore';
import { cn } from '../lib/utils';
import {
  getDefaultOutcome,
  getFunnelEventLabel,
  getFunnelProfileDefinition,
  inferFunnelNodeProfile,
  isRemainingOutcome,
  type FunnelEdgeEvent,
  type NodeStatus,
  type TrafficCostMode,
} from '../types';
import { useTranslation } from 'react-i18next';

type TabType = 'general' | 'planning' | 'strategy';

export const ConfigModal = () => {
  const { t } = useTranslation('admin');
  const {
    nodes,
    edges,
    selectedNodeId,
    isConfigModalOpen,
    setIsConfigModalOpen,
    setSelectedNodeId,
    updateNodeData,
    updateEdgeData,
    deleteNode,
    unlinkNote
  } = useFunnelStore();

  const [activeTab, setActiveTab] = useState<TabType>('general');

  const node = nodes.find((n) => n.id === selectedNodeId);

  const isLinked = node ? edges.some(e => e.source === node.id || e.target === node.id) : false;
  const isProductNode = node
    ? node.data.type === 'product'
      || node.data.category === 'Produto'
      || node.data.flowRole === 'purchase'
      || node.data.flowRole === 'offer'
    : false;
  const isTrafficSourceNode = node
    ? node.data.flowRole === 'traffic_source' || node.data.category === 'Rede Social'
    : false;
  const isMembershipDelivery = node?.data.type === 'membership';
  const isGroupDelivery = node?.data.type === 'group_delivery';

  const handleClose = () => {
    setIsConfigModalOpen(false);
    setSelectedNodeId(null);
  };

  const handleDelete = () => {
    if (selectedNodeId) {
      deleteNode(selectedNodeId);
      handleClose();
    }
  };

  if (!node || !isConfigModalOpen) return null;

  const profile = inferFunnelNodeProfile(node.data);
  const profileDefinition = getFunnelProfileDefinition(profile);
  const defaultOutcome = getDefaultOutcome(node.data);
  const outgoingEdges = edges.filter((edge) => edge.source === node.id);

  const updateOutgoingEvent = (edgeId: string, event: FunnelEdgeEvent) => {
    const isOfferAcceptance = event === 'offer_accepted' || event === 'downsell_accepted';
    updateEdgeData(edgeId, {
      event,
      rateBase: isOfferAcceptance ? 'eligible_buyers' : 'source_volume',
      branchMode: isRemainingOutcome(event) ? 'complementary' : 'sequential',
    });
  };

  const trafficCostMode: TrafficCostMode = node.data.costMode
    || (Number.isFinite(Number(node.data.cpc)) && Number(node.data.cpc) > 0 ? 'cpc' : 'none');

  const tabs = [
    { id: 'general', label: t('flow.config.tabs.general'), icon: Layout, color: 'text-blue-500', bg: 'bg-blue-500/10' },
    { id: 'planning', label: t('flow.config.tabs.planning'), icon: Target, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { id: 'strategy', label: t('flow.config.tabs.strategy'), icon: FileText, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  ];

  const statusOptions: { value: NodeStatus; label: string; color: string }[] = [
    { value: 'ativo', label: t('flow.status.ativo'), color: 'bg-emerald-500' },
    { value: 'em_teste', label: t('flow.status.em_teste'), color: 'bg-amber-500' },
    { value: 'pausado', label: t('flow.status.pausado'), color: 'bg-slate-500' },
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 lg:p-8">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="absolute inset-0 bg-[#0a0a0b]/90 backdrop-blur-md"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 10 }}
          className="relative w-full max-w-[95vw] h-[95vh] glass rounded-[32px] border border-white/10 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header - Minimalist Single Line */}
          <div className="px-6 py-3 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
            <div className="flex items-center gap-4">
              <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center glass border border-white/10', node.data.color)}>
                {(() => {
                  const nodeIcon = resolveNodeIcon(node.data.type, node.data.icon);
                  if (typeof nodeIcon === 'string') {
                    return <img src={nodeIcon} alt={node.data.label} className="w-5 h-5 object-contain" referrerPolicy="no-referrer" />;
                  }
                  const IconComp = nodeIcon;
                  return <IconComp size={20} className="opacity-80" />;
                })()}
              </div>
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-black text-white uppercase tracking-wider">{node.data.label}</h2>
                <span className="px-2 py-0.5 rounded-md bg-white/5 text-[9px] font-bold text-slate-500 uppercase tracking-widest border border-white/5">
                  {node.data.category} • {node.id}
                </span>
              </div>
            </div>

            <button
              onClick={handleClose}
              className="w-8 h-8 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 hover:bg-red-500 hover:text-white transition-all group shadow-lg shadow-red-500/20"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 flex overflow-hidden">
            {/* Sidebar Navigation - Slim & Integrated */}
            <div className="w-56 border-r border-white/5 bg-black/20 p-3 flex flex-col gap-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabType)}
                  className={cn(
                    "flex items-center gap-3 w-full p-3 rounded-xl transition-all group relative",
                    activeTab === tab.id
                      ? "bg-white/10 text-white shadow-lg"
                      : "text-slate-500 hover:text-slate-300 hover:bg-white/5"
                  )}
                >
                  <tab.icon size={16} className={activeTab === tab.id ? tab.color : "text-slate-500"} />
                  <span className="text-[10px] font-black uppercase tracking-widest">
                    {tab.label}
                  </span>
                  {activeTab === tab.id && (
                    <motion.div layoutId="tabIndicator" className="absolute left-0 w-1 h-4 bg-[#27CBEF] rounded-r-full" />
                  )}
                </button>
              ))}
            </div>

            {/* Content Area - THE BIG SPACE */}
            <div className="flex-1 overflow-y-auto p-8 no-scrollbar">
              <AnimatePresence mode="wait">
                {activeTab === 'general' && (
                  <motion.div
                    key="general"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="w-full space-y-10"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                      <div className="space-y-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.element_name')}</label>
                          <input
                            type="text"
                            value={node.data.label}
                            onChange={(e) => updateNodeData(node.id, { label: e.target.value })}
                            className="w-full bg-white/[0.03] border border-white/10 rounded-2xl px-6 py-4 text-lg text-white focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/5 transition-all outline-none"
                            placeholder={t('flow.config.node_name_placeholder')}
                          />
                        </div>

                        {!node.data.isNote && profileDefinition.outcomes.length > 0 && (
                          <div className="rounded-2xl border border-[#27CBEF]/20 bg-[#27CBEF]/5 p-5 space-y-4">
                            <div>
                              <p className="text-[10px] font-black text-[#27CBEF] uppercase tracking-widest">Função no fluxo</p>
                              <p className="mt-1 text-xs font-bold text-white">{profileDefinition.label}</p>
                              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                                Este nó acompanha <span className="font-bold text-slate-200">{profileDefinition.metricLabel}</span> e mantém os detalhes da estratégia fora do canvas.
                              </p>
                            </div>

                            {profileDefinition.outcomes.length > 1 && (
                              <div className="space-y-2">
                                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Resultado padrão para novas conexões</label>
                                <select
                                  value={defaultOutcome}
                                  onChange={(event) => updateNodeData(node.id, { defaultOutcome: event.target.value as FunnelEdgeEvent, simulationProfile: profile })}
                                  className="w-full rounded-xl border border-white/10 bg-[#111722] px-4 py-3 text-xs font-bold text-white outline-none focus:border-[#27CBEF]/50"
                                >
                                  {profileDefinition.outcomes.map((outcome) => (
                                    <option key={outcome.event} value={outcome.event}>{outcome.label}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}

                        {node.data.isNote ? (
                          <div className="space-y-6">
                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.note_content')}</label>
                              <textarea
                                value={node.data.notes}
                                onChange={(e) => updateNodeData(node.id, { notes: e.target.value })}
                                className="w-full h-48 bg-white/[0.03] border border-white/10 rounded-2xl px-6 py-4 text-lg text-white focus:border-amber-500/50 focus:ring-4 focus:ring-amber-500/5 transition-all outline-none resize-none"
                                placeholder={t('flow.config.note_placeholder')}
                              />
                            </div>

                            {isLinked && (
                              <button
                                onClick={() => unlinkNote(node.id)}
                                className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 text-amber-500 hover:bg-amber-500/10 transition-all font-black text-[10px] uppercase tracking-widest"
                              >
                                <Link2 size={14} className="rotate-45" />
                                {t('flow.config.unlink_note')}
                              </button>
                            )}
                          </div>
                        ) : isProductNode ? (
                          <div className="space-y-6">
                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.product_type')}</label>
                              <div className="grid grid-cols-2 gap-2">
                                {[
                                  { id: 'principal', label: t('flow.product_types.main'), color: 'bg-purple-500', icon: Package },
                                  { id: 'gratis', label: t('flow.product_types.free'), color: 'bg-emerald-500', icon: CheckCircle },
                                  { id: 'upsell', label: 'Upsell', color: 'bg-orange-500', icon: ArrowUpCircle },
                                  { id: 'orderbump', label: 'Order Bump', color: 'bg-yellow-500', icon: Zap },
                                  { id: 'downsell', label: 'Downsell', color: 'bg-rose-500', icon: ArrowDownCircle },
                                ].map((type) => (
                                  <button
                                    key={type.id}
                                    onClick={() => updateNodeData(node.id, {
                                      productType: type.id,
                                      flowRole: ['principal', 'gratis'].includes(type.id) ? 'purchase' : 'offer',
                                      simulationProfile: ['principal', 'gratis'].includes(type.id) ? 'product' : 'offer',
                                    })}
                                    className={cn(
                                      "flex items-center gap-3 p-3 rounded-xl border transition-all",
                                      node.data.productType === type.id
                                        ? "bg-white/10 border-white/20 shadow-xl"
                                        : "bg-white/[0.01] border-white/5 text-slate-500 hover:border-white/10"
                                    )}
                                  >
                                    <div className={cn("w-2 h-2 rounded-full", type.color)} />
                                    <span className={cn(
                                      "text-[9px] font-black uppercase tracking-widest",
                                      node.data.productType === type.id ? "text-white" : "text-slate-500"
                                    )}>
                                      {type.label}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.product_value')}</label>
                              <div className="relative group">
                                <CreditCard size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-[#27CBEF] transition-colors" />
                                <input
                                  type="number"
                                  value={node.data.price || 0}
                                  onChange={(e) => updateNodeData(node.id, { price: Number(e.target.value) })}
                                  placeholder="0.00"
                                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-[#27CBEF]/50 focus:ring-4 focus:ring-[#27CBEF]/5 transition-all outline-none"
                                />
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.repurchase_ltv')}</label>
                              <div className="relative group">
                                <RefreshCw size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-emerald-500 transition-colors" />
                                <input
                                  type="number"
                                  value={node.data.recompra || 0}
                                  onChange={(e) => updateNodeData(node.id, { recompra: Number(e.target.value) })}
                                  placeholder="0"
                                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/5 transition-all outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        ) : isTrafficSourceNode ? (
                          <div className="space-y-6">
                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.initial_visits')}</label>
                              <div className="relative group">
                                <Zap size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-emerald-500 transition-colors" />
                                <input
                                  type="number"
                                  value={node.data.volume || 0}
                                  onChange={(e) => updateNodeData(node.id, { volume: Number(e.target.value) })}
                                  placeholder={t('flow.config.initial_visits_placeholder')}
                                  className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/5 transition-all outline-none"
                                />
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.campaign_cost_mode')}</label>
                              <select
                                value={trafficCostMode}
                                onChange={(e) => updateNodeData(node.id, { costMode: e.target.value as TrafficCostMode })}
                                className="w-full bg-[#111722] border border-white/10 rounded-2xl px-6 py-4 text-sm font-bold text-white focus:border-[#27CBEF]/50 focus:ring-4 focus:ring-[#27CBEF]/5 transition-all outline-none"
                              >
                                <option value="cpc">{t('flow.config.cost_mode_cpc')}</option>
                                <option value="budget">{t('flow.config.cost_mode_budget')}</option>
                                <option value="none">{t('flow.config.cost_mode_none')}</option>
                              </select>
                            </div>

                            {trafficCostMode === 'budget' && (
                              <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.campaign_budget')}</label>
                                <div className="relative group">
                                  <DollarSign size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-emerald-500 transition-colors" />
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={node.data.campaignBudget || 0}
                                    onChange={(e) => updateNodeData(node.id, { campaignBudget: Number(e.target.value) })}
                                    placeholder="0.00"
                                    className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/5 transition-all outline-none"
                                  />
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-6">
                              <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.cpc')}</label>
                                <div className="relative group">
                                  <DollarSign size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={node.data.cpc || 0}
                                    disabled={trafficCostMode !== 'cpc'}
                                    onChange={(e) => updateNodeData(node.id, { cpc: Number(e.target.value) })}
                                    placeholder="0.00"
                                    className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/5 transition-all outline-none disabled:cursor-not-allowed disabled:opacity-40"
                                  />
                                </div>
                              </div>
                              <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">CTR (%)</label>
                                <div className="relative group">
                                  <MousePointer2 size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-[#27CBEF] transition-colors" />
                                  <input
                                    type="number"
                                    value={node.data.ctr || 0}
                                    onChange={(e) => updateNodeData(node.id, { ctr: Number(e.target.value) })}
                                    placeholder="0"
                                    className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-[#27CBEF]/50 focus:ring-4 focus:ring-[#27CBEF]/5 transition-all outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-6">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.destination_url')}</label>
                            <div className="relative group">
                              <Link2 size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-blue-500 transition-colors" />
                              <input
                                type="url"
                                value={node.data.url || ''}
                                onChange={(e) => updateNodeData(node.id, { url: e.target.value })}
                                placeholder="https://..."
                                className="w-full bg-white/[0.03] border border-white/10 rounded-2xl pl-16 pr-6 py-4 text-lg text-white focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/5 transition-all outline-none"
                              />
                            </div>
                            {isMembershipDelivery && (
                              <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Plataforma da area de membros</label>
                                <select
                                  value={node.data.deliveryPlatform || ''}
                                  onChange={(event) => updateNodeData(node.id, { deliveryPlatform: event.target.value || undefined })}
                                  className="w-full bg-[#111722] border border-white/10 rounded-2xl px-6 py-4 text-sm font-bold text-white focus:border-[#27CBEF]/50 focus:ring-4 focus:ring-[#27CBEF]/5 transition-all outline-none"
                                >
                                  <option value="">Nao definida</option>
                                  <option value="supercheckout">Super Checkout</option>
                                  <option value="hotmart">Hotmart</option>
                                  <option value="kiwify">Kiwify</option>
                                  <option value="eduzz">Eduzz</option>
                                  <option value="other">Outra</option>
                                </select>
                              </div>
                            )}
                            {isGroupDelivery && (
                              <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Plataforma do grupo</label>
                                <select
                                  value={node.data.deliveryPlatform || ''}
                                  onChange={(event) => updateNodeData(node.id, { deliveryPlatform: event.target.value || undefined })}
                                  className="w-full bg-[#111722] border border-white/10 rounded-2xl px-6 py-4 text-sm font-bold text-white focus:border-[#27CBEF]/50 focus:ring-4 focus:ring-[#27CBEF]/5 transition-all outline-none"
                                >
                                  <option value="">Nao definida</option>
                                  <option value="whatsapp">WhatsApp</option>
                                  <option value="telegram">Telegram</option>
                                  <option value="discord">Discord</option>
                                  <option value="other">Outro</option>
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-6">
                        <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">{t('flow.config.operational_status')}</label>
                        <div className="grid grid-cols-1 gap-3">
                          {statusOptions.map((opt) => (
                            <button
                              key={opt.value}
                              onClick={() => updateNodeData(node.id, { status: opt.value })}
                              className={cn(
                                "flex items-center gap-4 p-5 rounded-2xl border transition-all",
                                node.data.status === opt.value
                                  ? "bg-white/10 border-white/20 shadow-xl"
                                  : "bg-white/[0.01] border-white/5 text-slate-500 hover:border-white/10"
                              )}
                            >
                              <div className={cn("w-3 h-3 rounded-full shadow-lg", opt.color)} />
                              <span className={cn(
                                "text-xs font-black uppercase tracking-widest",
                                node.data.status === opt.value ? "text-white" : "text-slate-500"
                              )}>
                                {opt.label}
                              </span>
                            </button>
                          ))}
                        </div>
                        </div>

                        {!node.data.isNote && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
                            <div>
                              <p className="text-[10px] font-black text-white uppercase tracking-widest">Saídas conectadas</p>
                              <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                                Defina o que cada caminho representa. Resultados negativos complementares usam automaticamente o restante da base.
                              </p>
                            </div>

                            {outgoingEdges.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-white/10 px-4 py-3 text-[10px] font-bold text-slate-500">
                                Conecte este nó a uma próxima etapa para classificar o resultado.
                              </p>
                            ) : outgoingEdges.map((edge) => {
                              const target = nodes.find((candidate) => candidate.id === edge.target);
                              const edgeEvent = edge.data?.event || defaultOutcome;
                              const isAutomaticRemainder = isRemainingOutcome(edgeEvent);
                              const outcomeOptions = profileDefinition.outcomes.some((outcome) => outcome.event === edgeEvent)
                                ? profileDefinition.outcomes
                                : [{ event: edgeEvent, label: getFunnelEventLabel(edgeEvent) }, ...profileDefinition.outcomes];

                              return (
                                <div key={edge.id} className="rounded-xl border border-white/10 bg-black/20 p-3 space-y-2">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="truncate text-[10px] font-bold text-slate-300">Para: {target?.data.label || 'Etapa removida'}</span>
                                    {isAutomaticRemainder && <span className="shrink-0 text-[8px] font-black uppercase tracking-widest text-amber-400">restante automático</span>}
                                  </div>
                                  <select
                                    value={edgeEvent}
                                    onChange={(event) => updateOutgoingEvent(edge.id, event.target.value as FunnelEdgeEvent)}
                                    className="w-full rounded-lg border border-white/10 bg-[#111722] px-3 py-2 text-[10px] font-bold text-white outline-none focus:border-[#27CBEF]/50"
                                  >
                                    {outcomeOptions.map((outcome) => (
                                      <option key={outcome.event} value={outcome.event}>{outcome.label}</option>
                                    ))}
                                  </select>
                                  <p className="text-[9px] text-slate-500">Resultado atual: {getFunnelEventLabel(edgeEvent)}</p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'planning' && (
                  <motion.div
                    key="planning"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="w-full space-y-10"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                      <div className="space-y-8">
                        <div className="p-8 glass rounded-[32px] border-white/10 bg-white/5 space-y-4">
                          <div className="flex items-center gap-3">
                            <Zap size={18} className="text-emerald-500" />
                            <h4 className="text-xs font-black text-white uppercase tracking-widest">{t('flow.config.flow_metrics')}</h4>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('flow.config.estimated_volume')}</p>
                              <p className="text-2xl font-black text-white">{Math.round(node.data.volume || 0).toLocaleString()}</p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('flow.config.unit_value')}</p>
                              <p className="text-2xl font-black text-white">R$ {(node.data.price || 0).toLocaleString()}</p>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="p-6 glass rounded-[24px] border-white/10 bg-white/5 space-y-2">
                            <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('flow.config.investment_cost')}</p>
                            <p className="text-xl font-black text-rose-500">R$ {((node.data.cost as number) || 0).toLocaleString()}</p>
                          </div>
                          <div className="p-6 glass rounded-[24px] border-white/10 bg-white/5 space-y-2">
                            <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">ROI</p>
                            <p className={cn(
                              "text-xl font-black",
                              ((node.data.roi as number) || 0) > 0 ? "text-emerald-500" : "text-rose-500"
                            )}>
                              {((node.data.roi as number) || 0).toFixed(2)}%
                            </p>
                          </div>
                        </div>

                        <div className="p-8 glass rounded-[32px] border-white/10 bg-white/5 space-y-4">
                          <div className="flex items-center gap-3">
                            <TrendingUp size={18} className="text-blue-500" />
                            <h4 className="text-xs font-black text-white uppercase tracking-widest">{t('flow.config.break_even')}</h4>
                          </div>
                          <div className="space-y-2">
                            <p className="text-[10px] text-slate-400 leading-relaxed">
                              {t('flow.config.break_even_prefix')} <strong>R$ {((node.data.cost as number) || 0).toLocaleString()}</strong> {t('flow.config.break_even_middle')}
                              <strong>{Math.ceil(((node.data.cost as number) || 0) / (node.data.price || 1))}</strong> {t('flow.config.break_even_suffix')}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col justify-center">
                        <div className="p-12 glass rounded-[40px] border-[#27CBEF]/20 bg-[#27CBEF]/5 text-center space-y-4">
                          <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.4em]">{t('flow.config.total_estimated_revenue')}</p>
                          <p className="text-7xl font-black text-white tracking-tighter">
                            <span className="text-[#27CBEF] mr-4 text-3xl">R$</span>
                            {((node.data.revenue as number) || 0).toLocaleString()}
                          </p>
                          <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#27CBEF]/10 blur-[80px] rounded-full" />
                          <p className="text-[10px] text-slate-500 font-medium">
                            {t('flow.config.including_repurchase', { percent: node.data.recompra || 0 })}
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'strategy' && (
                  <motion.div
                    key="strategy"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="w-full h-full flex flex-col"
                  >
                    <textarea
                      value={node.data.notes || ''}
                      onChange={(e) => updateNodeData(node.id, { notes: e.target.value })}
                      placeholder={t('flow.config.strategy_placeholder')}
                      className="w-full flex-1 bg-white/[0.02] border border-white/10 rounded-[32px] p-10 text-xl text-white focus:border-[#27CBEF]/50 transition-all outline-none resize-none no-scrollbar leading-relaxed shadow-inner"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Footer - Minimalist */}
          <div className="px-6 py-3 border-t border-white/5 bg-white/[0.01] flex items-center justify-between gap-4">
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 px-4 py-2 text-[10px] font-black text-rose-500 hover:text-rose-400 uppercase tracking-widest transition-colors"
            >
              <Trash2 size={14} />
              {t('flow.config.delete_element')}
            </button>

            <div className="flex items-center gap-4">
              <button
                onClick={handleClose}
                className="px-4 py-2 text-[10px] font-black text-slate-500 uppercase tracking-widest hover:text-white transition-colors"
              >
                {t('flow.config.cancel')}
              </button>
              <button
                onClick={handleClose}
                className="px-8 py-3 bg-[#27CBEF] hover:bg-[#27CBEF]/80 text-black rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-lg active:scale-95 flex items-center gap-2"
              >
                <Save size={14} />
                {t('flow.config.save_changes')}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
