import { useMemo, useState, type ComponentType } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle,
  DollarSign,
  Eye,
  ShoppingCart,
  Target,
  Users,
  X,
} from 'lucide-react';
import { useFunnelStore } from '../store/useFunnelStore';
import { calculateFunnelProjection, resolveTrafficCostMode } from '../lib/projectionEngine';
import { getFunnelProfileDefinition, inferFlowRole, type TrafficCostMode } from '../types';
import { cn } from '../lib/utils';
import { useTranslation } from 'react-i18next';

const formatNumber = (value: number) => Math.round(value).toLocaleString('pt-BR');
const formatMoney = (value: number) => `R$ ${value.toLocaleString('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;
const formatMoneyWithCents = (value: number) => `R$ ${value.toLocaleString('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const offerTypeLabel = (type?: string) => {
  if (type === 'orderbump') return 'Order bump';
  if (type === 'upsell') return 'Upsell';
  if (type === 'downsell') return 'Downsell';
  return 'Oferta adicional';
};

export const SimulationPanel = () => {
  const { t } = useTranslation('admin');
  const {
    nodes,
    edges,
    isSimulationPanelOpen,
    setIsSimulationPanelOpen,
    updateNodeData,
  } = useFunnelStore();
  const [isConfigurationOpen, setIsConfigurationOpen] = useState(false);

  const simulation = useMemo(() => {
    const projection = calculateFunnelProjection(nodes, edges);
    const trafficSources = nodes.filter((node) => inferFlowRole(node.data) === 'traffic_source');
    const checkoutNodes = nodes.filter((node) => inferFlowRole(node.data) === 'checkout');
    const primaryNodes = nodes.filter((node) => inferFlowRole(node.data) === 'purchase');
    const pageAccesses = nodes
      .filter((node) => inferFlowRole(node.data) === 'page')
      .reduce((total, node) => total + (projection.nodeMetrics[node.id]?.volume || 0), 0);
    const primaryProducts = primaryNodes.map((node) => ({
      id: node.id,
      label: node.data.label,
      buyers: projection.nodeMetrics[node.id]?.monetizedVolume || 0,
      eligible: projection.nodeMetrics[node.id]?.eligibleVolume || 0,
      revenue: projection.nodeMetrics[node.id]?.revenue || 0,
    }));
    const offers = nodes
      .filter((node) => inferFlowRole(node.data) === 'offer')
      .map((node) => ({
        id: node.id,
        label: node.data.label,
        type: node.data.productType,
        eligible: projection.nodeMetrics[node.id]?.eligibleVolume || 0,
        accepted: projection.nodeMetrics[node.id]?.monetizedVolume || 0,
        revenue: projection.nodeMetrics[node.id]?.revenue || 0,
        conversionRate: projection.nodeMetrics[node.id]?.eligibleVolume
          ? ((projection.nodeMetrics[node.id]?.monetizedVolume || 0) / projection.nodeMetrics[node.id].eligibleVolume) * 100
          : 0,
      }));
    const finalNodes = nodes
      .filter((node) => ['thank_you', 'delivery'].includes(inferFlowRole(node.data)))
      .map((node) => ({
        id: node.id,
        label: node.data.label,
        role: inferFlowRole(node.data),
        clients: projection.nodeMetrics[node.id]?.volume || 0,
      }));
    const flowSteps = nodes
      .filter((node) => inferFlowRole(node.data) !== 'note')
      .map((node) => {
        const role = inferFlowRole(node.data);
        const metrics = projection.nodeMetrics[node.id];
        const isCommercial = role === 'purchase' || role === 'offer';
        return {
          id: node.id,
          label: node.data.label,
          role,
          value: isCommercial ? metrics?.monetizedVolume || 0 : metrics?.volume || 0,
          metricLabel: role === 'purchase'
            ? 'clientes'
            : role === 'offer'
              ? 'aceites'
              : getFunnelProfileDefinition(node.data).metricLabel || 'pessoas',
          revenue: metrics?.revenue || 0,
        };
      });
    const hasCostBasis = trafficSources.some((node) => resolveTrafficCostMode(node.data) !== 'none');

    return {
      projection,
      trafficSources,
      checkoutVisitors: checkoutNodes.reduce((total, node) => total + (projection.nodeMetrics[node.id]?.volume || 0), 0),
      primaryBuyers: primaryNodes.reduce((total, node) => total + (projection.nodeMetrics[node.id]?.monetizedVolume || 0), 0),
      pageAccesses,
      primaryProducts,
      offers,
      finalNodes,
      flowSteps,
      hasCostBasis,
    };
  }, [nodes, edges]);

  const {
    projection,
    trafficSources,
    checkoutVisitors,
    primaryBuyers,
    pageAccesses,
    primaryProducts,
    offers,
    finalNodes,
    flowSteps,
    hasCostBasis,
  } = simulation;
  const { totals } = projection;
  const costPerLead = hasCostBasis && totals.leads > 0 ? totals.cost / totals.leads : null;

  const updateSourceNumber = (nodeId: string, key: 'volume' | 'cpc' | 'campaignBudget', value: string) => {
    updateNodeData(nodeId, { [key]: value === '' ? 0 : Number(value) });
  };

  return (
    <div className="fixed right-6 top-1/2 z-[110] flex h-[90vh] -translate-y-1/2 items-center pointer-events-none">
      {!isSimulationPanelOpen && (
        <button
          onClick={() => setIsSimulationPanelOpen(true)}
          className="pointer-events-auto flex h-24 w-12 flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#0c1018] text-cyan-400 shadow-2xl transition-all hover:scale-105 hover:text-white active:scale-95"
          aria-label="Abrir resumo da simulação"
        >
          <BarChart3 size={20} />
          <span className="text-[7px] font-black uppercase tracking-widest [writing-mode:vertical-rl]">Resumo</span>
        </button>
      )}

      <AnimatePresence>
        {isSimulationPanelOpen && (
          <motion.aside
            initial={{ x: 40, opacity: 0, scale: 0.98 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={{ x: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 26, stiffness: 240 }}
            className="pointer-events-auto relative flex h-[min(880px,95vh)] w-[500px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[32px] border border-white/15 bg-[#0b1018] shadow-[0_30px_100px_rgba(0,0,0,0.85)]"
          >
            <header className="flex items-center justify-between border-b border-white/10 bg-[#111926] px-6 py-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#27CBEF] text-slate-950 shadow-[0_0_18px_rgba(39,203,239,0.35)]">
                  <BarChart3 size={20} />
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-[0.16em] text-white">
                    {isConfigurationOpen ? 'Configurar simulação' : t('flow.simulation.title')}
                  </h2>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    {isConfigurationOpen
                      ? 'Defina só as visitas e o investimento. O restante vem do fluxo.'
                      : 'Estimativa baseada nas taxas e preços do seu fluxo.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSimulationPanelOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-red-500/25 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500 hover:text-white"
                aria-label="Fechar resumo da simulação"
              >
                <X size={16} />
              </button>
            </header>

            {isConfigurationOpen ? (
              <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                <div className="mb-5 rounded-2xl border border-cyan-400/15 bg-cyan-400/5 p-4 text-[11px] leading-relaxed text-slate-300">
                  Comece pelo tráfego. Preços ficam nos produtos e percentuais ficam nas conexões do canvas.
                </div>

                <div className="space-y-4">
                  {trafficSources.map((source) => {
                    const mode = resolveTrafficCostMode(source.data);
                    return (
                      <section key={source.id} className="rounded-2xl border border-white/10 bg-[#111926] p-4">
                        <p className="mb-4 text-[11px] font-black uppercase tracking-widest text-white">{source.data.label}</p>
                        <label className="block text-[9px] font-black uppercase tracking-widest text-slate-500">
                          Visitas de origem
                          <input
                            type="number"
                            min="0"
                            value={source.data.volume || 0}
                            onChange={(event) => updateSourceNumber(source.id, 'volume', event.target.value)}
                            className="mt-2 w-full rounded-xl border border-white/10 bg-[#0b1018] px-4 py-3 text-base font-black text-white outline-none transition-colors focus:border-[#27CBEF]/60"
                          />
                        </label>
                        <label className="mt-4 block text-[9px] font-black uppercase tracking-widest text-slate-500">
                          Investimento em tráfego
                          <select
                            value={mode}
                            onChange={(event) => updateNodeData(source.id, { costMode: event.target.value as TrafficCostMode })}
                            className="mt-2 w-full rounded-xl border border-white/10 bg-[#0b1018] px-4 py-3 text-sm font-bold text-white outline-none transition-colors focus:border-[#27CBEF]/60"
                          >
                            <option value="none">Ainda não vou informar</option>
                            <option value="cpc">CPC por visita</option>
                            <option value="budget">Orçamento total</option>
                          </select>
                        </label>
                        {mode === 'cpc' && (
                          <label className="mt-4 block text-[9px] font-black uppercase tracking-widest text-slate-500">
                            CPC (R$)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={source.data.cpc || 0}
                              onChange={(event) => updateSourceNumber(source.id, 'cpc', event.target.value)}
                              className="mt-2 w-full rounded-xl border border-white/10 bg-[#0b1018] px-4 py-3 text-base font-black text-white outline-none transition-colors focus:border-[#27CBEF]/60"
                            />
                          </label>
                        )}
                        {mode === 'budget' && (
                          <label className="mt-4 block text-[9px] font-black uppercase tracking-widest text-slate-500">
                            Orçamento total (R$)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={source.data.campaignBudget || 0}
                              onChange={(event) => updateSourceNumber(source.id, 'campaignBudget', event.target.value)}
                              className="mt-2 w-full rounded-xl border border-white/10 bg-[#0b1018] px-4 py-3 text-base font-black text-white outline-none transition-colors focus:border-[#27CBEF]/60"
                            />
                          </label>
                        )}
                      </section>
                    );
                  })}

                  {trafficSources.length === 0 && (
                    <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
                      Adicione uma origem de tráfego para definir a audiência da simulação.
                    </div>
                  )}
                </div>

                <button
                  onClick={() => setIsConfigurationOpen(false)}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#27CBEF] px-4 py-4 text-xs font-black uppercase tracking-widest text-slate-950 transition-colors hover:bg-cyan-300"
                >
                  Ver resumo <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#111926] p-4">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Premissas</p>
                    <p className="mt-1 text-xs font-bold text-slate-200">
                      {formatNumber(totals.leads)} visitas {hasCostBasis ? `• custo ${formatMoney(totals.cost)}` : '• investimento não informado'}
                    </p>
                  </div>
                  <button
                    onClick={() => setIsConfigurationOpen(true)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#27CBEF]/30 bg-[#27CBEF]/10 px-3 py-2 text-[9px] font-black uppercase tracking-widest text-[#27CBEF] transition-colors hover:bg-[#27CBEF]/20"
                  >
                    <Target size={13} /> Configurar
                  </button>
                </div>

                {!projection.valid && (
                  <div className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-400/20 bg-rose-400/10 p-4 text-rose-100">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <p className="text-xs leading-relaxed">O fluxo tem uma conexão inválida. Corrija-a antes de usar esta estimativa.</p>
                  </div>
                )}

                <section className="rounded-[28px] border border-emerald-400/25 bg-gradient-to-br from-emerald-500/20 via-[#14261f] to-[#111926] p-6 shadow-[0_16px_45px_rgba(16,185,129,0.10)]">
                  <p className="text-[9px] font-black uppercase tracking-[0.24em] text-emerald-300">Resultado estimado</p>
                  <div className="mt-3 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-4xl font-black tracking-tight text-white">
                        {formatMoney(hasCostBasis ? totals.netProfit : totals.revenue)}
                      </p>
                      <p className="mt-1 text-[10px] font-bold text-slate-300">
                        {hasCostBasis ? 'lucro líquido projetado' : 'receita projetada antes do tráfego'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-right">
                      <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">ROI</p>
                      <p className={cn('mt-1 text-sm font-black', hasCostBasis ? 'text-emerald-300' : 'text-amber-300')}>
                        {hasCostBasis ? `${totals.roi.toFixed(1)}%` : 'N/D'}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    { label: 'Receita', value: formatMoney(totals.revenue), icon: DollarSign, color: 'text-emerald-400' },
                    { label: 'Custo de tráfego', value: hasCostBasis ? formatMoney(totals.cost) : 'N/D', icon: Target, color: 'text-rose-300' },
                    { label: 'Custo por visita', value: costPerLead === null ? 'N/D' : formatMoneyWithCents(costPerLead), icon: Activity, color: 'text-cyan-300' },
                    { label: 'Ticket médio', value: formatMoney(totals.averageOrderValue), icon: ShoppingCart, color: 'text-amber-300' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl border border-white/10 bg-[#111926] p-4">
                      <item.icon size={15} className={item.color} />
                      <p className="mt-3 text-[8px] font-black uppercase tracking-widest text-slate-500">{item.label}</p>
                      <p className="mt-1 text-base font-black text-white">{item.value}</p>
                    </div>
                  ))}
                </section>

                <section className="mt-6 hidden">
                  <div className="mb-3 flex items-center gap-2">
                    <BarChart3 size={15} className="text-[#27CBEF]" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-white">Caminho da estratégia</h3>
                  </div>
                  <div className="space-y-2">
                    <MetricRow label="Visitas de origem" value={formatNumber(totals.leads)} tone="cyan" />
                    <MetricRow label="Chegaram ao checkout" value={formatNumber(checkoutVisitors)} tone="blue" />
                    <MetricRow label="Compraram o produto principal" value={formatNumber(primaryBuyers)} tone="emerald" />
                    {offers.map((offer) => (
                      <div key={offer.id}>
                        <MetricRow
                          label={`${offerTypeLabel(offer.type)} • ${offer.label}`}
                          value={`${formatNumber(offer.accepted)} aceites`}
                          detail={`mesma base: ${formatNumber(offer.eligible)} compradores elegíveis`}
                          tone="amber"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                <section className="mt-6">
                  <div className="mb-3 flex items-center gap-2">
                    <BarChart3 size={15} className="text-[#27CBEF]" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-white">Resumo do funil</h3>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <SummaryStat label="Pessoas impactadas" value={formatNumber(totals.leads)} hint="origens do fluxo" icon={Users} tone="cyan" />
                    <SummaryStat label="Acessos estimados" value={formatNumber(pageAccesses)} hint="páginas e canais" icon={Eye} tone="blue" />
                    <SummaryStat label="Checkouts iniciados" value={formatNumber(checkoutVisitors)} hint="acessos ao checkout" icon={ShoppingCart} tone="amber" />
                    <SummaryStat label="Clientes" value={formatNumber(primaryBuyers)} hint="produto principal" icon={CheckCircle} tone="emerald" />
                  </div>
                </section>

                <section className="mt-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ShoppingCart size={15} className="text-emerald-300" />
                      <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-white">Produtos e ofertas</h3>
                    </div>
                    <span className="text-[9px] font-bold text-slate-500">resultado por nó</span>
                  </div>
                  <div className="space-y-2">
                    {primaryProducts.map((product) => (
                      <div key={product.id}>
                        <MetricRow
                          label={product.label}
                          value={`${formatNumber(product.buyers)} clientes`}
                          detail={`${formatNumber(product.eligible)} elegíveis · ${formatMoney(product.revenue)}`}
                          tone="emerald"
                        />
                      </div>
                    ))}
                    {offers.map((offer) => (
                      <div key={offer.id}>
                        <MetricRow
                          label={`${offerTypeLabel(offer.type)} · ${offer.label}`}
                          value={`${formatNumber(offer.accepted)} aceites`}
                          detail={`${offer.conversionRate.toFixed(1)}% · ${formatNumber(offer.eligible)} elegíveis · ${formatMoney(offer.revenue)}`}
                          tone="amber"
                        />
                      </div>
                    ))}
                    {primaryProducts.length === 0 && offers.length === 0 && (
                      <EmptyReportState message="Adicione um produto ou uma oferta para ver os resultados comerciais." />
                    )}
                  </div>
                </section>

                {finalNodes.length > 0 && (
                  <section className="mt-6">
                    <div className="mb-3 flex items-center gap-2">
                      <CheckCircle size={15} className="text-emerald-300" />
                      <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-white">Clientes no final do fluxo</h3>
                    </div>
                    <div className="space-y-2">
                      {finalNodes.map((node) => (
                        <div key={node.id}>
                          <MetricRow
                            label={node.label}
                            value={`${formatNumber(node.clients)} clientes`}
                            detail={node.role === 'thank_you' ? 'compra concluída' : 'entrega disponível'}
                            tone="emerald"
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="mt-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Activity size={15} className="text-[#27CBEF]" />
                      <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-white">Todas as etapas</h3>
                    </div>
                    <span className="text-[9px] font-bold text-slate-500">{flowSteps.length} nós calculados</span>
                  </div>
                  <div className="space-y-2">
                    {flowSteps.map((step) => (
                      <div key={step.id}>
                        <MetricRow
                          label={step.label}
                          value={`${formatNumber(step.value)} ${step.metricLabel}`}
                          detail={step.revenue > 0 ? `receita: ${formatMoney(step.revenue)}` : undefined}
                          tone={step.role === 'purchase' || step.role === 'thank_you' ? 'emerald' : step.role === 'offer' ? 'amber' : 'cyan'}
                        />
                      </div>
                    ))}
                    {flowSteps.length === 0 && <EmptyReportState message="Monte o fluxo para gerar o resumo." />}
                  </div>
                </section>

                {offers.length > 0 && (
                  <div className="mt-5 flex gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4">
                    <CheckCircle size={16} className="mt-0.5 shrink-0 text-amber-300" />
                    <p className="text-[11px] leading-relaxed text-amber-100/90">
                      Bumps e upsells são itens adicionais. Os aceites podem vir das mesmas pessoas que compraram o produto principal, por isso não aumentam a audiência do funil.
                    </p>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};

const MetricRow = ({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail?: string;
  tone: 'cyan' | 'blue' | 'emerald' | 'amber';
}) => (
  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#111926] px-4 py-3">
    <div className="min-w-0">
      <p className="truncate text-[11px] font-bold text-slate-200">{label}</p>
      {detail && <p className="mt-1 text-[9px] font-medium text-slate-500">{detail}</p>}
    </div>
    <span className={cn(
      'shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-black',
      tone === 'cyan' && 'bg-cyan-400/10 text-cyan-300',
      tone === 'blue' && 'bg-blue-400/10 text-blue-300',
      tone === 'emerald' && 'bg-emerald-400/10 text-emerald-300',
      tone === 'amber' && 'bg-amber-400/10 text-amber-300',
    )}>
      {value}
    </span>
  </div>
  );

const SummaryStat = ({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  tone: 'cyan' | 'blue' | 'amber' | 'emerald';
}) => {
  const styles = {
    cyan: { icon: 'text-cyan-300', value: 'text-cyan-100', border: 'border-cyan-400/15' },
    blue: { icon: 'text-blue-300', value: 'text-blue-100', border: 'border-blue-400/15' },
    amber: { icon: 'text-amber-300', value: 'text-amber-100', border: 'border-amber-400/15' },
    emerald: { icon: 'text-emerald-300', value: 'text-emerald-100', border: 'border-emerald-400/20' },
  }[tone];

  return (
    <div className={cn('rounded-2xl border bg-[#111926] p-4', styles.border)}>
      <Icon size={16} className={styles.icon} />
      <p className="mt-3 text-[8px] font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className={cn('mt-1 text-xl font-black', styles.value)}>{value}</p>
      <p className="mt-1 text-[9px] font-medium text-slate-500">{hint}</p>
    </div>
  );
};

const EmptyReportState = ({ message }: { message: string }) => (
  <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-3 text-[10px] leading-relaxed text-slate-500">
    {message}
  </div>
);
