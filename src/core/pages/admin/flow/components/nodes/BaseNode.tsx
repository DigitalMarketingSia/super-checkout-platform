import React, { useState, useEffect } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Globe, StickyNote, CreditCard } from 'lucide-react';
import { resolveNodeIcon } from '../../lib/icons';
import { useFunnelStore } from '../../store/useFunnelStore';
import {
  getComplementaryEvent,
  getDefaultOutcome,
  getFunnelEventLabel,
  getFunnelProfileDefinition,
  inferAcquisitionType,
  inferFlowRole,
  type FunnelNodeData,
  type NodeStatus,
} from '../../types';
import { cn } from '../../lib/utils';
import { useTranslation } from 'react-i18next';


const PRODUCT_CONFIG = {
  principal: { color: 'bg-[#27CBEF]', label: 'Principal', border: 'border-[#27CBEF]/50' },
  gratis: { color: 'bg-emerald-500', label: 'Grátis', border: 'border-emerald-500/50' },
  upsell: { color: 'bg-orange-500', label: 'Upsell', border: 'border-orange-500/50' },
  orderbump: { color: 'bg-yellow-500', label: 'Order Bump', border: 'border-yellow-500/50' },
  downsell: { color: 'bg-rose-500', label: 'Downsell', border: 'border-rose-500/50' },
};

export const BaseNode = ({ id, data, selected }: { id: string; data: FunnelNodeData; selected?: boolean }) => {
  const { t } = useTranslation('admin');
  const { setSelectedNodeId, setContextMenu, edges, nodes, updateNodeData } = useFunnelStore();
  const [localVolume, setLocalVolume] = useState(data.volume || 0);

  useEffect(() => {
    setLocalVolume(data.volume || 0);
  }, [data.volume]);

  // Check if this node has a linked note
  const linkedNote = data.isNote ? null : nodes.find(n => 
    n.data.isNote && edges.some(e => 
      (e.source === n.id && e.target === id) || (e.source === id && e.target === n.id)
    )
  );

  // Check if this is a note linked to something
  const isLinkedNote = data.isNote && edges.some(e => e.source === id || e.target === id);

  const statusColors: Record<NodeStatus, string> = {
    ativo: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]',
    em_teste: 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]',
    pausado: 'bg-slate-500 shadow-[0_0_10px_rgba(100,116,139,0.5)]',
  };

  const renderIcon = (size: number) => {
    const nodeIcon = resolveNodeIcon(data.type, data.icon);
    if (typeof nodeIcon === 'string') {
      return <img src={nodeIcon} alt={data.label} className="w-full h-full object-contain p-1" referrerPolicy="no-referrer" />;
    }
    const IconComp = nodeIcon;
    return <IconComp size={size} className="opacity-80" />;
  };

  // Determine Skin
  const isPage = ['landing', 'vsl', 'webinar', 'bio'].includes(data.type);
  const isSocial = ['instagram', 'tiktok', 'youtube', 'pinterest', 'youtube_short', 'facebook', 'google', 'kwai', 'linkedin', 'x', 'twitch', 'discord', 'threads'].includes(data.type);
  const isChat = ['whatsapp', 'telegram', 'grupo'].includes(data.type);
  const isEmail = data.type === 'email';
  const isProduct = data.type === 'product'
    || data.category === 'Produto'
    || data.flowRole === 'purchase'
    || data.flowRole === 'offer';
  const isNote = data.isNote || data.type === 'note';
  const flowRole = inferFlowRole(data);
  const isCheckoutNode = flowRole === 'checkout';
  const isThankYou = flowRole === 'thank_you';
  const isTrafficSource = ['traffic_source', 'referral', 'owned_audience'].includes(flowRole);
  const isCommercialNode = flowRole === 'purchase' || flowRole === 'offer';
  const isOffer = flowRole === 'offer';
  const profileDefinition = getFunnelProfileDefinition(data);
  const defaultOutcome = getDefaultOutcome(data);
  const complementaryOutcome = getComplementaryEvent(defaultOutcome);
  const showsBinaryHandles = [
    'checkout',
    'email',
    'messaging',
    'community',
    'community_delivery',
    'member_area_delivery',
    'group_delivery',
    'link_delivery',
    'pdf_delivery',
    'website',
    'blog',
    'offer',
    'recovery',
    'remarketing',
    'referral',
    'owned_audience',
    'trial',
    'sales_call',
  ].includes(profileDefinition.id);
  const visibleOutcomes = showsBinaryHandles && complementaryOutcome
    && profileDefinition.outcomes.some((outcome) => outcome.event === complementaryOutcome)
    ? [defaultOutcome, complementaryOutcome]
    : [defaultOutcome];
  // Navigation stages use the people reaching the stage. Commercial nodes
  // use accepted purchases/offers; their eligible audience is shown below.
  const calculatedVolume = Math.round(Number(
    isCommercialNode ? (data.monetizedVolume ?? data.volume ?? 0) : (data.volume ?? 0),
  ));
  const eligibleVolume = Math.round(Number(data.eligibleVolume ?? 0));
  const calculatedLabel = isOffer
    ? 'aceites'
    : flowRole === 'purchase'
      ? 'compradores'
      : isThankYou
        ? 'clientes'
      : profileDefinition.metricLabel || 'resultado';
  const visualNodeColor = isThankYou ? 'bg-emerald-500/15 text-emerald-300' : data.color;

  const productConfig = isProduct ? (PRODUCT_CONFIG[data.productType as keyof typeof PRODUCT_CONFIG] || PRODUCT_CONFIG.principal) : null;
  const isPrimaryCheckoutProduct = isProduct && flowRole === 'purchase';
  const isCheckoutOrderBump = isProduct && data.productType === 'orderbump';
  const isConnectedToCheckout = edges.some((edge) => {
    if (edge.source !== id && edge.target !== id) return false;
    const otherNodeId = edge.source === id ? edge.target : edge.source;
    const otherNode = nodes.find((candidate) => candidate.id === otherNodeId);
    return otherNode ? inferFlowRole(otherNode.data) === 'checkout' : false;
  });
  const isCheckoutClusterMember = isCheckoutNode || ((isPrimaryCheckoutProduct || isCheckoutOrderBump) && isConnectedToCheckout);
  const checkoutClusterBorder = 'border-amber-400/70 shadow-[0_0_22px_rgba(251,191,36,0.16)]';
  const acquisitionType = inferAcquisitionType(data);
  const acquisitionTagClasses: Record<string, string> = {
    paid: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
    organic: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    owned: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
    referral: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
    affiliate: 'border-orange-400/30 bg-orange-400/10 text-orange-300',
  };

  if (isNote && isLinkedNote) {
    return (
      <div className="w-0 h-0 opacity-0 pointer-events-none">
        <Handle type="target" position={Position.Left} />
        <Handle type="source" position={Position.Right} />
      </div>
    );
  }

  return (
    <div 
      onClick={() => setSelectedNodeId(id)}
      className={cn(
        'relative cursor-pointer transition-all duration-300 group',
        selected ? 'scale-110 z-10' : 'hover:scale-105'
      )}
    >
      {/* Source volume is the only audience input. Every other number is a
          projection, so an offer can never look like it added new visitors. */}
      {!isNote && (
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 flex min-h-12 flex-col items-center justify-end gap-0 z-40 w-52 pointer-events-none">
          {isTrafficSource ? (
            <div className="flex flex-col items-center pointer-events-auto">
              <input
                type="number"
                step="1"
                value={localVolume}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : Number(e.target.value);
                  setLocalVolume(val);
                  updateNodeData(id, { volume: val });
                }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className="w-full bg-transparent border-none p-0 text-2xl font-black text-white text-center focus:ring-0 drop-shadow-[0_2px_8px_rgba(0,0,0,1)] cursor-text hover:bg-white/5 rounded-lg transition-colors"
                aria-label="Visitas de origem"
              />
              <span className="text-[9px] font-black text-amber-500 uppercase tracking-[0.22em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] -mt-1">
                {flowRole === 'traffic_source' ? 'visitas de origem' : calculatedLabel}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-xl border border-white/10 bg-[#0c1018]/95 px-3 py-1.5 shadow-2xl">
              <span className="text-xl font-black text-white leading-none">{calculatedVolume.toLocaleString('pt-BR')}</span>
              <span className="mt-0.5 text-[8px] font-black text-amber-400 uppercase tracking-[0.18em]">
                {calculatedLabel}
              </span>
              {isCommercialNode && eligibleVolume > 0 && (
                <span className="mt-1 text-[8px] font-bold text-slate-400 whitespace-nowrap">
                  de {eligibleVolume.toLocaleString('pt-BR')} {isOffer ? 'compradores elegíveis' : 'checkouts elegíveis'}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Linked Note Badge for regular nodes */}
      {linkedNote && (
        <div 
          className="absolute -top-4 -left-4 z-30 animate-bounce-slow cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedNodeId(linkedNote.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              nodeId: linkedNote.id,
            });
          }}
        >
          <div className="glass p-2 rounded-lg border border-amber-500/50 shadow-lg shadow-amber-500/20 hover:bg-amber-500/20 transition-colors">
            <StickyNote size={12} className="text-amber-500" />
          </div>
        </div>
      )}

      {/* Node Content */}
      <div className="flex flex-col items-center gap-3">
        
        {/* Visual Skin */}
        <div className="relative">
          {isPage ? (
            /* Browser Window Skin */
            <div className={cn(
              "w-32 h-24 glass rounded-xl border-2 overflow-hidden flex flex-col shadow-2xl transition-all",
              selected ? "border-[#27CBEF] ring-4 ring-[#27CBEF]/20" : isCheckoutClusterMember ? checkoutClusterBorder : "border-white/10 group-hover:border-white/30"
            )}>
              <div className="h-4 bg-white/10 flex items-center gap-1 px-2 border-b border-white/5">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500/50" />
                <div className="w-1.5 h-1.5 rounded-full bg-amber-500/50" />
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/50" />
                <div className="flex-1" />
                <Globe size={8} className="text-white/20" />
              </div>
              <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-white/5 to-transparent">
                <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center glass", data.color)}>
                  {renderIcon(20)}
                </div>
              </div>
            </div>
          ) : isSocial || isChat ? (
            /* Mobile Phone Skin */
            <div className={cn(
              "w-20 h-32 glass rounded-[24px] border-2 overflow-hidden flex flex-col shadow-2xl transition-all",
              selected ? "border-[#27CBEF] ring-4 ring-[#27CBEF]/20" : "border-white/10 group-hover:border-white/30"
            )}>
              <div className="h-3 flex justify-center pt-1">
                <div className="w-8 h-1 rounded-full bg-white/10" />
              </div>
              <div className="flex-1 flex items-center justify-center">
                <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center glass shadow-xl", data.color)}>
                  {renderIcon(24)}
                </div>
              </div>
              <div className="h-4 flex justify-center pb-2">
                <div className="w-2 h-2 rounded-full border border-white/10" />
              </div>
            </div>
          ) : isProduct ? (
            /* Product Card Skin */
            <div className={cn(
              "w-28 h-20 glass rounded-2xl border-2 overflow-hidden flex flex-col shadow-2xl transition-all",
              selected ? "border-[#27CBEF] ring-4 ring-[#27CBEF]/20" : isCheckoutClusterMember ? checkoutClusterBorder : cn("border-white/10 group-hover:border-white/30", productConfig?.border)
            )}>
              <div className={cn("h-3 flex items-center px-2 border-b border-white/5", productConfig?.color, "bg-opacity-20")}>
                <div className={cn("w-1 h-1 rounded-full", productConfig?.color)} />
                <span className="text-[7px] font-black uppercase tracking-widest ml-1.5 text-white/70">{productConfig?.label}</span>
              </div>
              <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-white/5 to-transparent">
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center glass shadow-lg", data.color)}>
                  {renderIcon(20)}
                </div>
              </div>
            </div>
          ) : isNote ? (
            /* Note Skin */
            <div className={cn(
              "w-32 h-32 glass rounded-xl border-2 p-4 flex flex-col shadow-2xl transition-all bg-amber-500/5",
              selected ? "border-amber-500 ring-4 ring-amber-500/20" : "border-amber-500/20 group-hover:border-amber-500/40"
            )}>
              <div className="flex items-center gap-2 mb-2 border-b border-amber-500/10 pb-2">
                <StickyNote size={14} className="text-amber-500" />
                <span className="text-[8px] font-black text-amber-500 uppercase tracking-widest">{t('flow.node.strategic_note')}</span>
              </div>
              <p className="text-[9px] text-slate-300 line-clamp-4 leading-relaxed italic">
                {data.notes || t('flow.node.no_description')}
              </p>
            </div>
          ) : (
            /* Stylized Icon Skin (Email, Notes, etc) */
            <div className={cn(
              "w-24 h-24 glass rounded-3xl border-2 flex items-center justify-center shadow-2xl transition-all",
              selected
                ? (isThankYou ? "border-emerald-300 ring-4 ring-emerald-400/25" : "border-[#27CBEF] ring-4 ring-[#27CBEF]/20")
                : isThankYou
                  ? "border-emerald-400/70 shadow-[0_0_30px_rgba(16,185,129,0.28)] group-hover:border-emerald-300"
                  : isCheckoutClusterMember
                    ? checkoutClusterBorder
                    : "border-white/10 group-hover:border-white/30"
            )}>
              <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center glass shadow-xl", visualNodeColor, isThankYou && "shadow-[0_0_24px_rgba(16,185,129,0.45)]")}>
                {renderIcon(32)}
              </div>
            </div>
          )}

          {/* Status Badge */}
          <div className={cn(
            "absolute -top-1 -right-1 w-4 h-4 rounded-full border-2 border-[#0a0a0b] z-20",
            statusColors[data.status]
          )} />
        </div>

        {/* Label */}
        <div className="text-center max-w-[140px] space-y-1">
          <p className={cn(
            "text-[10px] font-black uppercase tracking-widest transition-colors",
            selected ? "text-[#27CBEF]" : "text-slate-400 group-hover:text-white"
          )}>
            {data.label}
          </p>

          {(acquisitionType || data.audienceStrategy) && (
            <div className="flex items-center justify-center gap-1">
              {acquisitionType && (
                <span className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-[7px] font-black uppercase tracking-[0.16em]',
                  acquisitionTagClasses[acquisitionType],
                )}>
                  {t(`flow.acquisition_types.${acquisitionType}`, { defaultValue: acquisitionType })}
                </span>
              )}
              {data.audienceStrategy && (
                <span className="inline-flex items-center rounded-full border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-[7px] font-black uppercase tracking-[0.16em] text-violet-300">
                  {t(`flow.audience_strategies.${data.audienceStrategy}`, { defaultValue: data.audienceStrategy })}
                </span>
              )}
            </div>
          )}
          
          {isProduct ? (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#27CBEF]/10 border border-[#27CBEF]/20">
              <CreditCard size={8} className="text-[#27CBEF]" />
              <span className="text-[9px] font-black text-[#27CBEF]">
                R$ {(data.price || 0).toLocaleString()}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Handles - Improved hit areas and visual cues */}
      <Handle
        type="target"
        position={Position.Left}
        className={cn(
          "!w-8 !h-16 !border-none !bg-transparent -left-4 !top-1/2 !-translate-y-1/2 flex items-center justify-center group/handle",
          "hover:!bg-[#27CBEF]/5 transition-colors rounded-full"
        )}
      >
        <div className="w-1.5 h-1.5 rounded-full bg-[#27CBEF]/0 group-hover/handle:bg-[#27CBEF] transition-all scale-0 group-hover/handle:scale-100 shadow-[0_0_10px_rgba(39,203,239,0.8)]" />
      </Handle>

      {isPrimaryCheckoutProduct && (
        <Handle
          type="target"
          id="checkout:primary"
          position={Position.Bottom}
          className="!h-3 !w-3 !border-2 !border-[#0a0a0b] !bg-amber-400 hover:!scale-150"
          title="Produto principal do checkout"
        />
      )}

      {isCheckoutOrderBump && (
        <Handle
          type="target"
          id="checkout:order_bump"
          position={Position.Top}
          className="!h-3 !w-3 !border-2 !border-[#0a0a0b] !bg-amber-400 hover:!scale-150"
          title="Order bump do checkout"
        />
      )}

      {isCheckoutNode && (
        <>
          <span className="absolute -top-8 left-1/2 z-30 -translate-x-1/2 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-amber-200 pointer-events-none whitespace-nowrap">
            Produto principal
          </span>
          <Handle
            type="source"
            id="checkout:primary"
            position={Position.Top}
            className="!h-3 !w-3 !border-2 !border-[#0a0a0b] !bg-amber-400 hover:!scale-150"
            title="Conectar produto principal"
          />
          <span className="absolute -bottom-8 left-1/2 z-30 -translate-x-1/2 rounded-md border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-amber-200 pointer-events-none whitespace-nowrap">
            Order bump
          </span>
          <Handle
            type="source"
            id="checkout:order_bump"
            position={Position.Bottom}
            className="!h-3 !w-3 !border-2 !border-[#0a0a0b] !bg-amber-400 hover:!scale-150"
            title="Conectar order bump"
          />
        </>
      )}
      
      {visibleOutcomes.length === 1 ? (
        <Handle
          type="source"
          id={`outcome:${visibleOutcomes[0]}`}
          position={Position.Right}
          className={cn(
            "!w-8 !h-16 !border-none !bg-transparent -right-4 !top-1/2 !-translate-y-1/2 flex items-center justify-center group/handle",
            "hover:!bg-[#27CBEF]/5 transition-colors rounded-full"
          )}
        >
          <div className="w-1.5 h-1.5 rounded-full bg-[#27CBEF]/0 group-hover/handle:bg-[#27CBEF] transition-all scale-0 group-hover/handle:scale-100 shadow-[0_0_10px_rgba(39,203,239,0.8)]" />
        </Handle>
      ) : visibleOutcomes.map((outcome, index) => {
        const isPositive = index === 0;
        const top = isPositive ? '34%' : '66%';
        const color = isPositive ? '#10b981' : '#f43f5e';

        return (
          <React.Fragment key={outcome}>
            <span
              className={cn(
                'absolute -right-20 z-30 -translate-y-1/2 rounded-md border px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider pointer-events-none',
                isPositive
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300',
              )}
              style={{ top }}
            >
              {getFunnelEventLabel(outcome)}
            </span>
            <Handle
              type="source"
              id={`outcome:${outcome}`}
              position={Position.Right}
              style={{ top, background: color }}
              className="!h-3 !w-3 !border-2 !border-[#0a0a0b] !transition-transform hover:!scale-150"
              title={getFunnelEventLabel(outcome)}
            />
          </React.Fragment>
        );
      })}
    </div>
  );
};
