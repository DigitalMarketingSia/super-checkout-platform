import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Maximize2,
  MessageSquare,
  Tag,
  Info,
  ExternalLink,
  Trash2,
  SlidersHorizontal,
  BarChart3,
  CreditCard,
  DollarSign,
  Zap,
  Percent,
  Link2,
} from 'lucide-react';
import { useFunnelStore } from '../store/useFunnelStore';
import { resolveNodeIcon } from '../lib/icons';
import { inferEdgeEvent } from '../lib/projectionEngine';
import {
  getFunnelEventLabel,
  getFunnelProfileDefinition,
  inferFlowRole,
  inferFunnelNodeProfile,
  inferAcquisitionType,
  inferOfferType,
  isRemainingOutcome,
  type FunnelEdge,
  type FunnelEdgeEvent,
  type AcquisitionType,
  type AudienceStrategy,
  type NodeStatus,
  type TrafficCostMode,
} from '../types';
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';

const numberValue = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const clampRate = (value: number) => Math.max(0, Math.min(100, value));

const formatMetric = (value: unknown) => Math.round(numberValue(value)).toLocaleString('pt-BR');

export const SidePanel = () => {
  const { t } = useTranslation('admin');
  const {
    nodes,
    edges,
    selectedNodeId,
    setSelectedNodeId,
    updateNodeData,
    updateEdgeData,
    setIsConfigModalOpen,
    deleteNode,
  } = useFunnelStore();

  const node = nodes.find((candidate) => candidate.id === selectedNodeId);

  if (!node) return null;

  const flowRole = inferFlowRole(node.data);
  const profile = inferFunnelNodeProfile(node.data);
  const profileDefinition = getFunnelProfileDefinition(profile);
  const isProductNode = flowRole === 'purchase' || flowRole === 'offer';
  const isAcquisitionNode = ['traffic_source', 'referral', 'owned_audience'].includes(flowRole);
  const isTrafficSourceNode = isAcquisitionNode;
  const isRemarketingNode = flowRole === 'remarketing';
  const showsAcquisitionTypeControl = isAcquisitionNode || isRemarketingNode;
  const isCheckoutNode = flowRole === 'checkout';
  const isExternalDestinationNode = ['website', 'blog', 'membership', 'group_delivery', 'direct_link', 'pdf_delivery'].includes(node.data.type);
  const isMembershipDelivery = node.data.type === 'membership';
  const isGroupDelivery = node.data.type === 'group_delivery';
  const outgoingEdges = edges.filter((edge) => edge.source === node.id);

  const getEdgeEvent = (edge: FunnelEdge): FunnelEdgeEvent => {
    const target = nodes.find((candidate) => candidate.id === edge.target);
    return edge.data?.event || (target ? inferEdgeEvent(node.data, target.data, edge.data) : 'transition');
  };

  const isPrimaryPurchaseEdge = (edge: FunnelEdge, event: FunnelEdgeEvent) => {
    const target = nodes.find((candidate) => candidate.id === edge.target);
    return edge.data?.commercialConnection === 'checkout_primary'
      || event === 'purchase_approved'
      || target?.data.flowRole === 'purchase';
  };

  const isOrderBumpEdge = (edge: FunnelEdge) => {
    const target = nodes.find((candidate) => candidate.id === edge.target);
    return edge.data?.commercialConnection === 'checkout_order_bump'
      || (target && inferFlowRole(target.data) === 'offer' && inferOfferType(target.data) === 'orderbump');
  };

  const positiveEdges = outgoingEdges.filter((edge) => !isRemainingOutcome(getEdgeEvent(edge)));
  const quickEdges = isCheckoutNode
    ? outgoingEdges.filter((edge) => {
        const event = getEdgeEvent(edge);
        return isPrimaryPurchaseEdge(edge, event) || isOrderBumpEdge(edge);
      })
    : positiveEdges.slice(0, 4);
  const remainderEdges = outgoingEdges.filter((edge) => isRemainingOutcome(getEdgeEvent(edge)));

  const statusColors: Record<NodeStatus, string> = {
    ativo: 'bg-emerald-500',
    em_teste: 'bg-amber-500',
    pausado: 'bg-slate-500',
  };

  const trafficCostMode: TrafficCostMode = node.data.costMode
    || (numberValue(node.data.cpc) > 0 ? 'cpc' : 'none');
  const acquisitionType = inferAcquisitionType(node.data);

  const projectedVolume = flowRole === 'purchase' || flowRole === 'offer'
    ? node.data.monetizedVolume ?? node.data.volume ?? 0
    : node.data.volume ?? 0;
  const projectedLabel = profileDefinition.metricLabel || t('flow.side_panel.quick_result');

  const quickEdgeLabel = (edge: FunnelEdge, event: FunnelEdgeEvent) => {
    const target = nodes.find((candidate) => candidate.id === edge.target);
    if (isCheckoutNode && isPrimaryPurchaseEdge(edge, event)) return t('flow.side_panel.quick_primary_purchase');
    if (isCheckoutNode && isOrderBumpEdge(edge)) return `${t('flow.side_panel.quick_order_bump')} — ${target?.data.label || t('flow.side_panel.quick_next_step')}`;
    return `${getFunnelEventLabel(event)} — ${target?.data.label || t('flow.side_panel.quick_next_step')}`;
  };

  const renderRateControl = (edge: FunnelEdge) => {
    const event = getEdgeEvent(edge);
    const automaticRemainder = isRemainingOutcome(event);
    const rate = numberValue(edge.data?.conversionRate);

    return (
      <div key={edge.id} className="rounded-2xl border border-white/10 bg-black/20 p-3 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-[10px] font-bold text-slate-200">{quickEdgeLabel(edge, event)}</span>
          <Percent size={12} className="shrink-0 text-[#27CBEF]" />
        </div>
        {automaticRemainder ? (
          <div className="flex items-center justify-between rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2">
            <span className="text-[9px] font-bold text-amber-200">{t('flow.side_panel.quick_auto_remainder')}</span>
            <span className="text-xs font-black text-amber-400">{t('flow.side_panel.quick_remaining')}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={rate}
              onChange={(event) => updateEdgeData(edge.id, { conversionRate: clampRate(Number(event.target.value)) })}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-black text-white outline-none focus:border-[#27CBEF]/50"
              aria-label={quickEdgeLabel(edge, event)}
            />
            <span className="text-xs font-black text-[#27CBEF]">%</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {selectedNodeId && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed top-0 right-0 h-full w-[380px] z-[100] glass border-l border-white/10 flex flex-col shadow-2xl"
        >
          <div className="p-6 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className={cn('w-10 h-10 shrink-0 rounded-xl flex items-center justify-center glass shadow-lg', node.data.color)}>
                {(() => {
                  const nodeIcon = resolveNodeIcon(node.data.type, node.data.icon);
                  if (typeof nodeIcon === 'string') {
                    return <img src={nodeIcon} alt={node.data.label} className="w-6 h-6 object-contain" referrerPolicy="no-referrer" />;
                  }
                  const IconComp = nodeIcon;
                  return <IconComp size={24} className="opacity-80" />;
                })()}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-black text-white leading-none">{t('flow.side_panel.title')}</h2>
                <p className="text-[10px] font-black text-[#27CBEF] uppercase tracking-widest mt-1 truncate">
                  {profileDefinition.label} · {node.data.category}
                </p>
              </div>
            </div>
            <button
              onClick={(event) => {
                event.stopPropagation();
                setSelectedNodeId(null);
              }}
              className="w-8 h-8 shrink-0 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 hover:bg-red-500 hover:text-white transition-all group shadow-lg shadow-red-500/20"
              aria-label={t('flow.side_panel.close')}
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 no-scrollbar">
            <div className="rounded-3xl border border-[#27CBEF]/20 bg-[#27CBEF]/5 p-4 space-y-4">
              <div className="flex items-start gap-3">
                <SlidersHorizontal size={16} className="mt-0.5 text-[#27CBEF]" />
                <div>
                  <p className="text-[10px] font-black text-[#27CBEF] uppercase tracking-widest">{t('flow.side_panel.quick_title')}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{t('flow.side_panel.quick_description')}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <BarChart3 size={12} />
                    <span className="text-[8px] font-black uppercase tracking-widest">{t('flow.side_panel.quick_result')}</span>
                  </div>
                  <p className="mt-1 text-lg font-black text-white">{formatMetric(projectedVolume)}</p>
                  <p className="text-[8px] font-bold uppercase tracking-widest text-amber-400">{projectedLabel}</p>
                </div>
                {isProductNode ? (
                  <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-3">
                    <div className="flex items-center gap-1.5 text-amber-300">
                      <CreditCard size={12} />
                      <span className="text-[8px] font-black uppercase tracking-widest">{t('flow.side_panel.quick_value')}</span>
                    </div>
                    <p className="mt-1 text-lg font-black text-white">R$ {numberValue(node.data.price).toLocaleString('pt-BR')}</p>
                    <p className="text-[8px] font-bold uppercase tracking-widest text-slate-500">{t('flow.side_panel.quick_unit_value')}</p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <Zap size={12} />
                      <span className="text-[8px] font-black uppercase tracking-widest">{t('flow.side_panel.quick_profile')}</span>
                    </div>
                    <p className="mt-1 text-xs font-black text-white">{profileDefinition.label}</p>
                    <p className="text-[8px] font-bold uppercase tracking-widest text-slate-500">{t('flow.side_panel.quick_contextual')}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <Tag size={12} />
                  {t('flow.side_panel.step_name')}
                </label>
                <input
                  type="text"
                  value={node.data.label}
                  onChange={(event) => updateNodeData(node.id, { label: event.target.value })}
                  className="w-full bg-white/5 border border-white/5 rounded-2xl px-4 py-3 text-sm text-white focus:border-[#27CBEF]/50 focus:ring-0 transition-all"
                />
              </div>

              {isProductNode && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                      <DollarSign size={11} />
                      {t('flow.side_panel.quick_value')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={numberValue(node.data.price)}
                      onChange={(event) => updateNodeData(node.id, { price: Math.max(0, Number(event.target.value)) })}
                      className="w-full rounded-2xl border border-amber-400/20 bg-amber-400/5 px-3 py-3 text-sm font-black text-white outline-none focus:border-amber-300"
                      aria-label={t('flow.side_panel.quick_value')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{t('flow.config.repurchase_ltv')}</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={numberValue(node.data.recompra)}
                      onChange={(event) => updateNodeData(node.id, { recompra: Math.max(0, Number(event.target.value)) })}
                      className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm font-black text-white outline-none focus:border-[#27CBEF]/50"
                      aria-label={t('flow.config.repurchase_ltv')}
                    />
                  </div>
                </div>
              )}

              {isExternalDestinationNode && (
                <div className="space-y-3 rounded-2xl border border-sky-400/20 bg-sky-400/5 p-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-sky-200 uppercase tracking-widest flex items-center gap-1.5">
                      <Link2 size={11} />
                      {t('flow.side_panel.destination_url')}
                    </label>
                    <input
                      type="url"
                      value={node.data.url || ''}
                      onChange={(event) => updateNodeData(node.id, { url: event.target.value })}
                      placeholder="https://..."
                      className="w-full rounded-2xl border border-sky-400/20 bg-[#101a25] px-3 py-3 text-sm font-bold text-white outline-none focus:border-sky-300"
                      aria-label={t('flow.side_panel.destination_url')}
                    />
                  </div>

                  {isMembershipDelivery && (
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{t('flow.side_panel.member_area_platform')}</label>
                      <select
                        value={node.data.deliveryPlatform || ''}
                        onChange={(event) => updateNodeData(node.id, { deliveryPlatform: event.target.value || undefined })}
                        className="w-full rounded-2xl border border-white/10 bg-[#111722] px-3 py-3 text-[10px] font-bold text-white outline-none focus:border-[#27CBEF]/50"
                      >
                        <option value="">{t('flow.side_panel.platform_not_defined')}</option>
                        <option value="supercheckout">Super Checkout</option>
                        <option value="hotmart">Hotmart</option>
                        <option value="kiwify">Kiwify</option>
                        <option value="eduzz">Eduzz</option>
                        <option value="other">{t('flow.side_panel.platform_other')}</option>
                      </select>
                    </div>
                  )}

                  {isGroupDelivery && (
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{t('flow.side_panel.group_platform')}</label>
                      <select
                        value={node.data.deliveryPlatform || ''}
                        onChange={(event) => updateNodeData(node.id, { deliveryPlatform: event.target.value || undefined })}
                        className="w-full rounded-2xl border border-white/10 bg-[#111722] px-3 py-3 text-[10px] font-bold text-white outline-none focus:border-[#27CBEF]/50"
                      >
                        <option value="">{t('flow.side_panel.platform_not_defined')}</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="telegram">Telegram</option>
                        <option value="discord">Discord</option>
                        <option value="other">{t('flow.side_panel.platform_other')}</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {showsAcquisitionTypeControl && (
                <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{t('flow.side_panel.source_type')}</label>
                    <select
                      value={acquisitionType || ''}
                      onChange={(event) => {
                        const nextType = (event.target.value || undefined) as AcquisitionType | undefined;
                        updateNodeData(node.id, {
                          acquisitionType: nextType,
                          ...(nextType && nextType !== 'paid' ? { costMode: 'none' as TrafficCostMode } : {}),
                        });
                      }}
                      className="w-full rounded-2xl border border-white/10 bg-[#111722] px-3 py-3 text-[10px] font-bold text-white outline-none focus:border-[#27CBEF]/50"
                      aria-label={t('flow.side_panel.source_type')}
                    >
                      <option value="">{t('flow.side_panel.source_not_defined')}</option>
                      {(['paid', 'organic', 'owned', 'referral', 'affiliate'] as AcquisitionType[]).map((type) => (
                        <option key={type} value={type}>{t(`flow.acquisition_types.${type}`)}</option>
                      ))}
                    </select>
                  </div>
                  {isTrafficSourceNode && (
                    <>
                      <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{t('flow.config.initial_visits')}</label>
                      <input
                        type="number"
                        min="0"
                        value={numberValue(node.data.volume)}
                        onChange={(event) => updateNodeData(node.id, { volume: Math.max(0, Number(event.target.value)) })}
                        className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm font-black text-white outline-none focus:border-[#27CBEF]/50"
                        aria-label={t('flow.config.initial_visits')}
                      />
                      <select
                        value={trafficCostMode}
                        onChange={(event) => updateNodeData(node.id, { costMode: event.target.value as TrafficCostMode })}
                        className="w-full rounded-2xl border border-white/10 bg-[#111722] px-3 py-3 text-[10px] font-bold text-white outline-none focus:border-[#27CBEF]/50"
                        aria-label={t('flow.config.campaign_cost_mode')}
                      >
                        <option value="cpc">{t('flow.config.cost_mode_cpc')}</option>
                        <option value="budget">{t('flow.config.cost_mode_budget')}</option>
                        <option value="none">{t('flow.config.cost_mode_none')}</option>
                      </select>
                      {trafficCostMode === 'cpc' ? (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={numberValue(node.data.cpc)}
                          onChange={(event) => updateNodeData(node.id, { cpc: Math.max(0, Number(event.target.value)) })}
                          placeholder={t('flow.config.cpc')}
                          className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm font-black text-white outline-none focus:border-[#27CBEF]/50"
                          aria-label={t('flow.config.cpc')}
                        />
                      ) : trafficCostMode === 'budget' ? (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={numberValue(node.data.campaignBudget)}
                          onChange={(event) => updateNodeData(node.id, { campaignBudget: Math.max(0, Number(event.target.value)) })}
                          placeholder={t('flow.config.campaign_budget')}
                          className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-sm font-black text-white outline-none focus:border-[#27CBEF]/50"
                          aria-label={t('flow.config.campaign_budget')}
                        />
                      ) : null}
                    </>
                  )}
                </div>
              )}

              {isRemarketingNode && (
                <div className="space-y-1.5 rounded-2xl border border-violet-400/20 bg-violet-400/5 p-3">
                  <label className="text-[9px] font-black text-violet-200 uppercase tracking-widest">{t('flow.side_panel.audience_strategy')}</label>
                  <select
                    value={node.data.audienceStrategy || ''}
                    onChange={(event) => updateNodeData(node.id, { audienceStrategy: (event.target.value || undefined) as AudienceStrategy | undefined })}
                    className="w-full rounded-2xl border border-violet-400/20 bg-[#171323] px-3 py-3 text-[10px] font-bold text-white outline-none focus:border-violet-300/60"
                    aria-label={t('flow.side_panel.audience_strategy')}
                  >
                    <option value="">{t('flow.side_panel.strategy_not_defined')}</option>
                    <option value="remarketing">{t('flow.audience_strategies.remarketing')}</option>
                  </select>
                </div>
              )}
            </div>

            {(quickEdges.length > 0 || remainderEdges.length > 0) && (
              <div className="space-y-3">
                <div>
                  <p className="text-[10px] font-black text-white uppercase tracking-widest">{t('flow.side_panel.quick_conversions')}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{t('flow.side_panel.quick_conversion_help')}</p>
                </div>
                {quickEdges.map(renderRateControl)}
                {remainderEdges.map(renderRateControl)}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <Info size={12} />
                {t('flow.side_panel.current_status')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['ativo', 'em_teste', 'pausado'] as NodeStatus[]).map((status) => (
                  <button
                    key={status}
                    onClick={() => updateNodeData(node.id, { status })}
                    className={cn(
                      'px-2 py-2 rounded-xl text-[10px] font-black uppercase tracking-tighter transition-all border',
                      node.data.status === status
                        ? cn('border-transparent text-white', statusColors[status])
                        : 'border-white/5 text-slate-500 hover:bg-white/5',
                    )}
                  >
                    {t(`flow.status.${status}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <MessageSquare size={12} />
                {t('flow.side_panel.strategic_notes')}
              </label>
              <textarea
                value={node.data.notes || ''}
                onChange={(event) => updateNodeData(node.id, { notes: event.target.value })}
                placeholder={t('flow.side_panel.notes_placeholder')}
                className="w-full bg-white/5 border border-white/5 rounded-2xl px-4 py-3 text-sm text-slate-300 focus:border-[#27CBEF]/50 focus:ring-0 transition-all h-24 resize-none no-scrollbar"
              />
            </div>

            <div className="pt-1 space-y-3">
              <button
                onClick={() => setIsConfigModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-4 bg-[#27CBEF] hover:bg-[#27CBEF]/80 text-black rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-lg shadow-[#27CBEF]/20"
              >
                <Maximize2 size={16} />
                {t('flow.side_panel.advanced_config')}
              </button>

              <button
                onClick={() => {
                  if (confirm(t('flow.side_panel.delete_confirm'))) {
                    deleteNode(node.id);
                    setSelectedNodeId(null);
                  }
                }}
                className="w-full flex items-center justify-center gap-2 py-4 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-2xl font-black text-xs uppercase tracking-widest transition-all"
              >
                <Trash2 size={16} />
                {t('flow.side_panel.remove_node')}
              </button>
            </div>
          </div>

          <div className="p-5 border-t border-white/5">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
              <span>ID: {node.id}</span>
              <span className="flex items-center gap-1">
                {t('flow.side_panel.advanced_hint')} <ExternalLink size={10} />
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
