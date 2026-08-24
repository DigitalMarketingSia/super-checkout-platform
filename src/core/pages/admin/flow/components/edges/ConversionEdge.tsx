import { useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from '@xyflow/react';
import { X, RefreshCw } from 'lucide-react';
import { useFunnelStore } from '../../store/useFunnelStore';
import { getFunnelEventLabel, isRemainingOutcome, type FunnelEdge } from '../../types';
import { cn } from '../../lib/utils';
import { calculateFunnelProjection, inferEdgeEvent } from '../../lib/projectionEngine';
import { useTranslation } from 'react-i18next';

export const ConversionEdge = ({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}: EdgeProps<FunnelEdge>) => {
  const { t } = useTranslation('admin');
  const { deleteEdge, updateEdgeData, updateEdgeByVolume, nodes, edges } = useFunnelStore();
  const [mode, setMode] = useState<'percent' | 'volume'>('percent');

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const conversionRate = data?.conversionRate ?? 0;

  const sourceNode = nodes.find(n => n.id === source);
  const targetNode = nodes.find(n => n.id === target);

  // If either node is a note, we hide the edge line and labels entirely.
  if (sourceNode?.data.isNote || targetNode?.data.isNote || sourceNode?.data.type === 'note' || targetNode?.data.type === 'note') {
    return null;
  }

  const sourceVolume = sourceNode?.data.volume || 0;
  const projection = calculateFunnelProjection(nodes, edges);
  const event = data?.event || (sourceNode && targetNode
    ? inferEdgeEvent(sourceNode.data, targetNode.data, data)
    : 'transition');
  const rateBase = data?.rateBase || (event === 'offer_accepted' ? 'eligible_buyers' : 'source_volume');
  const eventLabel = t(`flow.simulation.edge.events.${event}`, { defaultValue: getFunnelEventLabel(event) });
  const baseLabel = t(`flow.simulation.edge.bases.${rateBase}`, { defaultValue: rateBase });
  const baseVolume = Math.round(projection.edgeBaseVolumes[id] ?? sourceVolume);
  const absoluteVolume = Math.round(
    projection.edgeMetrics[id]?.volume ?? (sourceVolume * conversionRate) / 100,
  );
  const isAutoRemaining = isRemainingOutcome(event);
  const effectiveRate = baseVolume > 0 ? Math.round((absoluteVolume / baseVolume) * 10000) / 100 : conversionRate;
  const isOfferAcceptance = event === 'offer_accepted' || event === 'downsell_accepted';
  const isCheckoutCommercialConnection = data?.commercialConnection === 'checkout_primary'
    || data?.commercialConnection === 'checkout_order_bump';
  const edgeStroke = isCheckoutCommercialConnection ? '#fbbf24' : '#1e293b';
  const outputLabel = isOfferAcceptance ? 'aceites' : 'pessoas';

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          strokeWidth: isCheckoutCommercialConnection ? 3 : 2,
          stroke: edgeStroke,
        }}
      />

      {/* Energy Flow Effect */}
      <path
        d={edgePath}
        fill="none"
        stroke={isCheckoutCommercialConnection ? '#fbbf24' : 'url(#energy-gradient)'}
        strokeWidth={isCheckoutCommercialConnection ? 4 : 3}
        strokeLinecap="round"
        strokeDasharray="10, 100"
        className="animate-energy-flow pointer-events-none"
        style={{ filter: 'blur(1px)' }}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan flex items-center gap-1"
        >
          <div
            className={cn(
              'flex items-center bg-[#0c1018] rounded-xl px-1.5 py-1 shadow-2xl group transition-all scale-110',
              isCheckoutCommercialConnection ? 'border border-amber-400/50 hover:border-amber-300' : 'border border-white/15 hover:border-[#27CBEF]/50',
            )}
            title={`${eventLabel} | ${baseLabel}: ${baseVolume} | resultado: ${absoluteVolume} ${outputLabel}`}
          >
            <button
              onClick={() => !isAutoRemaining && setMode(mode === 'percent' ? 'volume' : 'percent')}
              className={cn(
                'mr-1 rounded-md bg-white/5 p-1 transition-colors',
                isAutoRemaining ? 'cursor-not-allowed text-slate-700' : 'text-slate-500 hover:text-[#27CBEF]',
              )}
              title={mode === 'percent'
                ? (isAutoRemaining
                  ? `${eventLabel}: calculado como o restante da base`
                  : `${t('flow.simulation.edge.fixed_volume', { defaultValue: 'Volume fixo' })} | ${baseLabel}: ${baseVolume}`)
                : t('flow.simulation.edge.percentage', { defaultValue: 'Porcentagem' })}
              aria-label={mode === 'percent' ? 'Alternar para volume' : 'Alternar para porcentagem'}
            >
              <RefreshCw size={10} className={cn('transition-transform', mode === 'volume' ? 'rotate-180' : '')} />
            </button>

            {mode === 'percent' ? (
              <div className="flex items-center">
                <input
                  type="number"
                  value={isAutoRemaining ? effectiveRate : conversionRate}
                  disabled={isAutoRemaining}
                  onChange={(e) => updateEdgeData(id, { conversionRate: Number(e.target.value) })}
                  onDoubleClick={(e) => e.stopPropagation()}
                  aria-label="Taxa de conversão"
                  className="w-9 text-[11px] font-black text-center bg-transparent border-none focus:ring-0 p-0 text-white hide-spin-buttons disabled:cursor-not-allowed disabled:text-slate-400"
                />
                <span className="text-[9px] font-black text-[#27CBEF]">%</span>
              </div>
            ) : (
              <div className="flex items-center">
                <input
                  type="number"
                  value={absoluteVolume}
                  disabled={isAutoRemaining}
                  onChange={(e) => updateEdgeByVolume(id, Number(e.target.value))}
                  onDoubleClick={(e) => e.stopPropagation()}
                  aria-label={`Volume em ${outputLabel}`}
                  className="w-12 text-[11px] font-black text-center bg-transparent border-none focus:ring-0 p-0 text-white hide-spin-buttons disabled:cursor-not-allowed disabled:text-slate-400"
                />
                <span className="text-[8px] font-black text-slate-500 ml-1 uppercase tracking-widest">{outputLabel}</span>
              </div>
            )}

            <button
              onClick={() => deleteEdge(id)}
              aria-label="Excluir conexão"
              className="ml-1 rounded-full bg-white/5 p-0.5 text-slate-500 hover:bg-red-500 hover:text-white transition-all opacity-0 group-hover:opacity-100"
            >
              <X size={8} />
            </button>
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
