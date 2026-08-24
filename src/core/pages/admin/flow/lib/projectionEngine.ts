import {
  inferAcquisitionType,
  inferFlowRole,
  inferOfferType,
  getComplementaryEvent,
  getDefaultOutcome,
  isRemainingOutcome,
  type FunnelEdge,
  type FunnelEdgeData,
  type FunnelEdgeEvent,
  type FunnelFlowNodeRole,
  type FunnelNode,
  type FunnelNodeData,
  type FunnelRateBase,
  type FunnelState,
  type ProductType,
  type TrafficCostMode,
} from '../types';

export interface ProjectionNodeMetrics {
  role: FunnelFlowNodeRole;
  offerType?: ProductType;
  volume: number;
  eligibleVolume: number;
  monetizedVolume: number;
  price: number;
  cost: number;
  revenue: number;
  roi: number;
}

export interface FunnelProjectionTotals {
  leads: number;
  checkoutVisitors: number;
  primaryBuyers: number;
  acceptedOffers: number;
  revenue: number;
  cost: number;
  netProfit: number;
  roi: number;
  averageOrderValue: number;
}

export interface FunnelProjection {
  valid: boolean;
  nodeMetrics: Record<string, ProjectionNodeMetrics>;
  edgeMetrics: Record<string, { volume: number; cost: number }>;
  edgeBaseVolumes: Record<string, number>;
  totals: FunnelProjectionTotals;
  warnings: string[];
  errors: string[];
}

interface NormalizedEdge {
  edge: FunnelEdge;
  event: FunnelEdgeEvent;
  rateBase: FunnelRateBase;
  baseNodeId?: string;
  audienceMerge: boolean;
  rate: number;
}

const EPSILON = 0.000001;

const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const numeric = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const resolveTrafficCostMode = (data: FunnelNodeData): TrafficCostMode => {
  if (data.costMode) return data.costMode;
  if (data.campaignBudget !== undefined && data.campaignBudget !== null && Number.isFinite(Number(data.campaignBudget))) return 'budget';
  if (Number.isFinite(Number(data.cpc)) && Number(data.cpc) > 0) return 'cpc';
  return 'none';
};

export const calculateTrafficCost = (data: FunnelNodeData, volume: number) => {
  const acquisitionType = inferAcquisitionType(data);
  if (acquisitionType && acquisitionType !== 'paid') return 0;

  const mode = resolveTrafficCostMode(data);
  if (mode === 'budget') return Math.max(0, numeric(data.campaignBudget));
  if (mode === 'cpc') return Math.max(0, volume) * Math.max(0, numeric(data.cpc));
  return 0;
};

const isNote = (data: FunnelNodeData) => inferFlowRole(data) === 'note';

export const inferEdgeEvent = (
  source: FunnelNodeData,
  target: FunnelNodeData,
  data?: FunnelEdgeData,
): FunnelEdgeEvent => {
  if (data?.event) return data.event;

  const sourceProfileOutcome = getDefaultOutcome(source);
  const sourceRole = inferFlowRole(source);
  const targetRole = inferFlowRole(target);
  if (targetRole === 'checkout') return 'checkout_started';
  if (['remarketing', 'referral', 'owned_audience'].includes(targetRole)) return 'transition';
  if (targetRole === 'purchase') {
    if (sourceProfileOutcome === 'recovered') return 'recovered';
    if (sourceProfileOutcome === 'trial_activated') return 'trial_converted';
    if (sourceProfileOutcome === 'call_booked') return 'call_closed';
    if (sourceProfileOutcome === 'subscription_started') return 'subscription_started';
    return 'purchase_approved';
  }
  if (targetRole === 'offer') return 'offer_accepted';
  if (targetRole === 'thank_you' && sourceRole === 'offer') return 'offer_fulfilled';
  if (sourceRole === 'checkout') return 'checkout_abandoned';
  return sourceProfileOutcome;
};

const isCommercialRole = (role: FunnelFlowNodeRole) => role === 'purchase' || role === 'offer';
const isAcquisitionRole = (role: FunnelFlowNodeRole) => ['traffic_source', 'referral', 'owned_audience', 'remarketing'].includes(role);

const isCommercialAcceptanceEvent = (event: FunnelEdgeEvent) => (
  event === 'purchase_approved'
  || event === 'offer_accepted'
  || event === 'downsell_accepted'
  || event === 'trial_converted'
  || event === 'subscription_started'
  || event === 'call_closed'
  || event === 'recovered'
);

const getDefaultRateBase = (event: FunnelEdgeEvent): FunnelRateBase => (
  event === 'offer_accepted' || event === 'downsell_accepted'
    ? 'eligible_buyers'
    : 'source_volume'
);

const isLegacyBackwardCommercialEdge = (
  source: FunnelNodeData,
  target: FunnelNodeData,
  data?: FunnelEdgeData,
) => {
  if (data?.event) return false;

  const sourceRole = inferFlowRole(source);
  const targetRole = inferFlowRole(target);
  return isCommercialRole(sourceRole) && ['page', 'checkout', 'thank_you', 'delivery'].includes(targetRole);
};

const createEmptyMetrics = (role: FunnelFlowNodeRole, offerType?: ProductType): ProjectionNodeMetrics => ({
  role,
  offerType,
  volume: 0,
  eligibleVolume: 0,
  monetizedVolume: 0,
  price: 0,
  cost: 0,
  revenue: 0,
  roi: 0,
});

const emptyTotals = (): FunnelProjectionTotals => ({
  leads: 0,
  checkoutVisitors: 0,
  primaryBuyers: 0,
  acceptedOffers: 0,
  revenue: 0,
  cost: 0,
  netProfit: 0,
  roi: 0,
  averageOrderValue: 0,
});

const topologicalOrder = (nodeIds: string[], edges: NormalizedEdge[]) => {
  const indegree = new Map(nodeIds.map((id) => [id, 0]));
  const outgoing = new Map<string, string[]>();

  edges.forEach(({ edge, baseNodeId }) => {
    indegree.set(edge.target, (indegree.get(edge.target) || 0) + 1);
    outgoing.set(edge.source, [...(outgoing.get(edge.source) || []), edge.target]);

    if (baseNodeId && baseNodeId !== edge.target) {
      indegree.set(edge.target, (indegree.get(edge.target) || 0) + 1);
      outgoing.set(baseNodeId, [
        ...(outgoing.get(baseNodeId) || []),
        edge.target,
      ]);
    }
  });

  const queue = nodeIds.filter((id) => indegree.get(id) === 0);
  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    order.push(current);

    (outgoing.get(current) || []).forEach((target) => {
      const nextDegree = (indegree.get(target) || 0) - 1;
      indegree.set(target, nextDegree);
      if (nextDegree === 0) queue.push(target);
    });
  }

  return { order, hasCycle: order.length !== nodeIds.length };
};

export const calculateFunnelProjection = (
  nodes: FunnelNode[],
  edges: FunnelEdge[],
): FunnelProjection => {
  const warnings: string[] = [];
  const errors: string[] = [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const nodeMetrics: Record<string, ProjectionNodeMetrics> = {};
  const edgeMetrics: Record<string, { volume: number; cost: number }> = {};
  const edgeBaseVolumes: Record<string, number> = {};
  const totals = emptyTotals();

  nodes.forEach((node) => {
    const role = inferFlowRole(node.data);
    nodeMetrics[node.id] = createEmptyMetrics(role, inferOfferType(node.data));
  });

  const normalizedEdges: NormalizedEdge[] = [];
  const seenEdgeKeys = new Set<string>();

  edges.forEach((edge) => {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);

    if (!source || !target) {
      errors.push(`Conexao ${edge.id} referencia um no inexistente.`);
      return;
    }

    if (edge.data?.baseNodeId && !nodeById.has(edge.data.baseNodeId)) {
      errors.push(`A conexao ${edge.id} referencia uma base de calculo inexistente.`);
    }

    if (isNote(source.data) || isNote(target.data)) return;

    const edgeKey = `${edge.source}->${edge.target}`;
    if (seenEdgeKeys.has(edgeKey)) {
      warnings.push(`Existem conexoes duplicadas entre ${edge.source} e ${edge.target}.`);
    }
    seenEdgeKeys.add(edgeKey);

    const rate = numeric(edge.data?.conversionRate, 0);
    if (rate < 0 || rate > 100) {
      errors.push(`A conexao ${edge.id} possui percentual fora do intervalo de 0 a 100.`);
    }

    if (isLegacyBackwardCommercialEdge(source.data, target.data, edge.data)) {
      warnings.push(`A conexao legada ${edge.id} foi ignorada porque aponta de uma oferta para uma etapa anterior.`);
      return;
    }

    const event = inferEdgeEvent(source.data, target.data, edge.data);
    normalizedEdges.push({
      edge,
      event,
      rateBase: edge.data?.rateBase || getDefaultRateBase(event),
      baseNodeId: edge.data?.baseNodeId,
      audienceMerge: edge.data?.audienceMerge === 'deduplicate' || event === 'offer_fulfilled',
      rate: Math.max(0, Math.min(100, rate)),
    });
  });

  normalizedEdges.forEach((normalizedEdge) => {
    if (normalizedEdge.baseNodeId || normalizedEdge.rateBase === 'source_volume') return;

    const candidatePurchaseEdges = normalizedEdges.filter((candidate) =>
      candidate.edge.source === normalizedEdge.edge.source
      && candidate.event === 'purchase_approved'
    );

    if (candidatePurchaseEdges.length > 0) {
      normalizedEdge.baseNodeId = candidatePurchaseEdges[0].edge.target;
      if (candidatePurchaseEdges.length > 1) {
        warnings.push(`A conexao ${normalizedEdge.edge.id} encontrou mais de uma compra base; a primeira foi usada.`);
      }
    }
  });

  // A negative branch is not a second manual percentage. When the paired
  // positive outcome exists (e.g. bought/abandoned), it receives the
  // remainder of the same population. This avoids totals above 100%.
  normalizedEdges.forEach((normalizedEdge) => {
    if (!isRemainingOutcome(normalizedEdge.event)) return;

    const counterpart = getComplementaryEvent(normalizedEdge.event);
    if (!counterpart) return;

    const matchingPositiveEdges = normalizedEdges.filter((candidate) => (
      candidate.edge.source === normalizedEdge.edge.source
      && candidate.event === counterpart
      && candidate.rateBase === normalizedEdge.rateBase
      && candidate.baseNodeId === normalizedEdge.baseNodeId
    ));

    if (matchingPositiveEdges.length === 0) return;

    const positiveRate = matchingPositiveEdges.reduce((total, candidate) => total + candidate.rate, 0);
    normalizedEdge.rate = Math.max(0, Math.min(100, 100 - positiveRate));
  });

  const nodeIds = nodes.filter((node) => !isNote(node.data)).map((node) => node.id);
  const graph = topologicalOrder(nodeIds, normalizedEdges);
  if (graph.hasCycle) {
    errors.push('O fluxo possui um ciclo e nao pode ser projetado com seguranca.');
  }

  const incoming = new Map<string, NormalizedEdge[]>();
  normalizedEdges.forEach((normalizedEdge) => {
    incoming.set(normalizedEdge.edge.target, [
      ...(incoming.get(normalizedEdge.edge.target) || []),
      normalizedEdge,
    ]);
  });

  incoming.forEach((incomingEdges, targetId) => {
    const sum = incomingEdges
      .filter(({ event }) => event === 'transition' || event === 'checkout_started')
      .reduce((total, { rate }) => total + rate, 0);
    if (sum > 100 + EPSILON) {
      warnings.push(`As transicoes que chegam ao no ${targetId} somam mais de 100%.`);
    }
  });

  const sourceNodes = nodes.filter((node) => {
    if (isNote(node.data)) return false;
    return isAcquisitionRole(inferFlowRole(node.data)) && (incoming.get(node.id) || []).length === 0;
  });

  sourceNodes.forEach((node) => {
    const volume = Math.max(0, numeric(node.data.volume));
    const cost = calculateTrafficCost(node.data, volume);
    nodeMetrics[node.id].volume = volume;
    nodeMetrics[node.id].cost = cost;
    totals.leads += volume;
    totals.cost += cost;
  });

  graph.order.forEach((nodeId) => {
    const node = nodeById.get(nodeId);
    if (!node || isNote(node.data)) return;

    const metrics = nodeMetrics[nodeId];
    const incomingEdges = incoming.get(nodeId) || [];

    incomingEdges.forEach(({ edge, event, rate, rateBase, baseNodeId, audienceMerge }) => {
      const sourceMetrics = nodeMetrics[edge.source];
      if (!sourceMetrics) return;

      const baseMetrics = baseNodeId
        ? nodeMetrics[baseNodeId]
        : sourceMetrics;
      const baseVolume = rateBase === 'source_volume'
        ? sourceMetrics.volume
        : (baseMetrics?.monetizedVolume || 0);
      const propagatedVolume = baseVolume * rate / 100;
      const propagatedCost = (baseMetrics?.cost || 0) * rate / 100;
      edgeBaseVolumes[edge.id] = baseVolume;
      edgeMetrics[edge.id] = {
        volume: round(propagatedVolume),
        cost: round(propagatedCost),
      };
      if (audienceMerge) {
        // An accepted bump is a subset of the primary buyer population. A
        // thank-you page must keep the largest known population instead of
        // counting those same people a second time.
        metrics.volume = Math.max(metrics.volume, propagatedVolume);
        metrics.cost = Math.max(metrics.cost, propagatedCost);
      } else {
        metrics.volume += propagatedVolume;
        metrics.cost += propagatedCost;
      }

      if (isCommercialAcceptanceEvent(event)) {
        // A oferta não cria uma nova pessoa no funil. Esta é a base de
        // compradores que podia aceitar a oferta; o volume monetizado abaixo
        // representa apenas os itens que eles adicionaram.
        metrics.eligibleVolume += baseVolume;
        metrics.monetizedVolume += propagatedVolume;
      }
    });

    // A paid acquisition node can also appear after another stage (for
    // example, an affiliate or referral campaign created from an existing
    // audience). Its own media investment is added to the propagated cost;
    // the audience is never added a second time to the volume.
    if (isAcquisitionRole(metrics.role) && incomingEdges.length > 0) {
      const directCost = calculateTrafficCost(node.data, metrics.volume);
      if (directCost > EPSILON) {
        metrics.cost += directCost;
        totals.cost += directCost;
      }
    }

    if (metrics.role === 'purchase' || metrics.role === 'offer') {
      metrics.price = Math.max(0, numeric(node.data.price));
    }

    const hasRevenueEvent = metrics.monetizedVolume > EPSILON;
    if (hasRevenueEvent && (metrics.role === 'purchase' || metrics.role === 'offer')) {
      const repurchaseMultiplier = 1 + Math.max(0, numeric(node.data.recompra)) / 100;
      metrics.revenue = metrics.monetizedVolume * metrics.price * repurchaseMultiplier;
    }

    if (metrics.cost > EPSILON) {
      metrics.roi = ((metrics.revenue - metrics.cost) / metrics.cost) * 100;
    }

    if (metrics.role === 'checkout') totals.checkoutVisitors += metrics.volume;
    if (metrics.role === 'purchase') totals.primaryBuyers += metrics.monetizedVolume;
    if (metrics.role === 'offer') totals.acceptedOffers += metrics.monetizedVolume;
  });

  Object.values(nodeMetrics).forEach((metrics) => {
    metrics.volume = round(metrics.volume);
    metrics.eligibleVolume = round(metrics.eligibleVolume);
    metrics.monetizedVolume = round(metrics.monetizedVolume);
    metrics.price = round(metrics.price);
    metrics.cost = round(metrics.cost);
    metrics.revenue = round(metrics.revenue);
    metrics.roi = round(metrics.roi);
  });

  totals.leads = round(totals.leads);
  totals.checkoutVisitors = round(totals.checkoutVisitors);
  totals.primaryBuyers = round(totals.primaryBuyers);
  totals.acceptedOffers = round(totals.acceptedOffers);
  totals.cost = round(totals.cost);
  totals.revenue = round(Object.values(nodeMetrics).reduce((total, metrics) => total + metrics.revenue, 0));
  totals.netProfit = round(totals.revenue - totals.cost);
  totals.roi = totals.cost > EPSILON ? round((totals.netProfit / totals.cost) * 100) : 0;
  totals.averageOrderValue = totals.primaryBuyers > EPSILON
    ? round(totals.revenue / totals.primaryBuyers)
    : 0;

  return {
    valid: errors.length === 0,
    nodeMetrics,
    edgeMetrics,
    edgeBaseVolumes,
    totals,
    warnings,
    errors,
  };
};

export const calculateFunnelStateProjection = (state: FunnelState) =>
  calculateFunnelProjection(state.nodes, state.edges);
