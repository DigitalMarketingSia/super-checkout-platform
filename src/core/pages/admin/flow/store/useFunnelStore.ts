import { create } from 'zustand';
import {
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type Connection,
  type Viewport,
} from '@xyflow/react';
import {
  inferFlowRole,
  inferFunnelNodeProfile,
  getFunnelProfileDefinition,
  isRemainingOutcome,
  type FunnelEdgeEvent,
  type FunnelNode,
  type FunnelEdge,
  type FunnelState,
  type NodeStatus,
} from '../types';
import { calculateFunnelProjection, inferEdgeEvent } from '../lib/projectionEngine';
import { migrateLegacyFunnelState } from '../lib/legacyMigration';

interface FunnelStore {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  viewport: Viewport;
  compactMode: boolean;
  currentFunnelId: string | null;
  funnelName: string;
  selectedNodeId: string | null;
  isConfigModalOpen: boolean;
  activeCategory: string | null;
  contextMenu: { x: number; y: number; nodeId: string } | null;
  isSimulationPanelOpen: boolean;
  isSidebarOpen: boolean;
  activeSidebarTab: string | null;
  
  setNodes: (nodes: FunnelNode[]) => void;
  setEdges: (edges: FunnelEdge[]) => void;
  setViewport: (viewport: Viewport) => void;
  setCompactMode: (compact: boolean) => void;
  setCurrentFunnelId: (id: string | null) => void;
  setFunnelName: (name: string) => void;
  setSelectedNodeId: (id: string | null) => void;
  setIsConfigModalOpen: (open: boolean) => void;
  setActiveCategory: (category: string | null) => void;
  setContextMenu: (menu: { x: number; y: number; nodeId: string } | null) => void;
  setIsSimulationPanelOpen: (open: boolean) => void;
  setIsSidebarOpen: (open: boolean) => void;
  setActiveSidebarTab: (tab: string | null) => void;
  
  onNodesChange: OnNodesChange<FunnelNode>;
  onEdgesChange: OnEdgesChange<FunnelEdge>;
  onConnect: OnConnect;
  
  addNode: (node: FunnelNode) => void;
  duplicateNode: (nodeId: string) => void;
  updateNodeData: (nodeId: string, data: Partial<any>) => void;
  deleteNode: (nodeId: string) => void;
  deleteEdge: (edgeId: string) => void;
  updateEdgeData: (edgeId: string, data: Partial<any>) => void;
  updateEdgeByVolume: (edgeId: string, targetVolume: number) => void;
  calculateProjections: () => void;
  loadTemplate: (nodes: FunnelNode[], edges: FunnelEdge[]) => void;
  undo: () => void;
  redo: () => void;
  unlinkNote: (nodeId: string) => void;
  onNodeDragStop: () => void;
}

const MAX_HISTORY = 50;

/**
 * Finds the primary-purchase node that makes an offer eligible. This is used
 * when the user draws a connection to an Order Bump or Upsell, so the edge is
 * born with the correct base instead of using checkout visitors by accident.
 */
const findEligibleBuyerNodeId = (nodes: FunnelNode[], edges: FunnelEdge[], sourceId: string) => {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const visited = new Set<string>();
  const queue = [sourceId];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || visited.has(currentId)) continue;
    visited.add(currentId);

    const currentNode = nodeById.get(currentId);
    if (currentNode && inferFlowRole(currentNode.data) === 'purchase') return currentId;

    // A bump may be drawn directly from checkout. Prefer the main purchase
    // connected to that checkout as its calculation base.
    const directPurchase = edges.find((edge) => {
      if (edge.source !== currentId) return false;
      const target = nodeById.get(edge.target);
      return target && inferFlowRole(target.data) === 'purchase';
    });
    if (directPurchase) return directPurchase.target;

    edges
      .filter((edge) => edge.target === currentId)
      .forEach((edge) => queue.push(edge.source));
  }

  return undefined;
};

export const useFunnelStore = create<FunnelStore>((set, get) => {
  const saveToHistory = () => {
    const { nodes, edges, past } = get() as any;
    const currentState = JSON.stringify({ nodes, edges });
    
    // Only save if different from last state
    if (past.length > 0 && past[past.length - 1] === currentState) return;

    set({
      past: [...(past || []).slice(-MAX_HISTORY + 1), currentState],
      future: [],
    } as any);
  };

  return {
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    compactMode: false,
    currentFunnelId: null,
    funnelName: 'Meu Projeto',
    selectedNodeId: null,
    isConfigModalOpen: false,
    activeCategory: null,
    contextMenu: null,
    isSimulationPanelOpen: false,
    isSidebarOpen: false,
    activeSidebarTab: null,
    past: [],
    future: [],

    setNodes: (nodes) => set({ nodes }),
    setEdges: (edges) => set({ edges }),
    setViewport: (viewport) => set({ viewport }),
    setCompactMode: (compactMode) => {
      saveToHistory();
      set({ compactMode });
      set((state) => ({
        nodes: state.nodes.map((node) => ({
          ...node,
          data: { ...node.data, compactMode },
        })),
      }));
    },
    setCurrentFunnelId: (currentFunnelId) => set({ currentFunnelId }),
    setFunnelName: (funnelName) => set({ funnelName }),
    setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
    setIsConfigModalOpen: (isConfigModalOpen) => set({ isConfigModalOpen }),
    setActiveCategory: (activeCategory) => set({ activeCategory }),
    setContextMenu: (contextMenu) => set({ contextMenu }),
    setIsSimulationPanelOpen: (isSimulationPanelOpen) => set({ isSimulationPanelOpen }),
    setIsSidebarOpen: (isSidebarOpen) => set({ isSidebarOpen }),
    setActiveSidebarTab: (activeSidebarTab) => set({ activeSidebarTab }),

    onNodesChange: (changes) => {
      // Save history if nodes are removed
      if (changes.some(c => c.type === 'remove')) {
        saveToHistory();
      }
      set({
        nodes: applyNodeChanges(changes, get().nodes),
      });
    },

    onEdgesChange: (changes) => {
      if (changes.some(c => c.type === 'remove')) {
        saveToHistory();
      }
      set({
        edges: applyEdgeChanges(changes, get().edges),
      });
    },

    onNodeDragStop: () => {
      saveToHistory();
    },

    onConnect: (connection: Connection) => {
      const sourceNode = get().nodes.find((node) => node.id === connection.source);
      const targetNode = get().nodes.find((node) => node.id === connection.target);
      const outcomeFromHandle = connection.sourceHandle?.startsWith('outcome:')
        ? connection.sourceHandle.slice('outcome:'.length) as FunnelEdgeEvent
        : undefined;
      const isSupportedSourceOutcome = Boolean(
        sourceNode
        && outcomeFromHandle
        && getFunnelProfileDefinition(sourceNode.data).outcomes.some((outcome) => outcome.event === outcomeFromHandle),
      );
      const isPrimaryCheckoutConnection = connection.sourceHandle === 'checkout:primary'
        || connection.targetHandle === 'checkout:primary';
      const isOrderBumpCheckoutConnection = connection.sourceHandle === 'checkout:order_bump'
        || connection.targetHandle === 'checkout:order_bump';
      const isOfferToThankYou = Boolean(
        sourceNode
        && targetNode
        && inferFlowRole(sourceNode.data) === 'offer'
        && inferFlowRole(targetNode.data) === 'thank_you'
        && (outcomeFromHandle === 'offer_accepted' || !connection.sourceHandle),
      );
      const event = isPrimaryCheckoutConnection
        ? 'purchase_approved'
        : isOrderBumpCheckoutConnection
          ? 'offer_accepted'
          : isSupportedSourceOutcome && outcomeFromHandle
        ? outcomeFromHandle
        : sourceNode && targetNode
        ? inferEdgeEvent(sourceNode.data, targetNode.data)
        : 'transition';
      const eligibleBuyerNodeId = event === 'offer_accepted' && connection.source
        ? findEligibleBuyerNodeId(get().nodes, get().edges, connection.source)
        : undefined;
      saveToHistory();
      set({
        edges: addEdge(
          {
            ...connection,
            type: 'conversion',
            data: {
              conversionRate: 0,
              event,
              rateBase: event === 'offer_accepted' ? 'eligible_buyers' : 'source_volume',
              ...(eligibleBuyerNodeId ? { baseNodeId: eligibleBuyerNodeId } : {}),
              branchMode: isRemainingOutcome(event) ? 'complementary' : 'sequential',
              ...(isPrimaryCheckoutConnection ? { commercialConnection: 'checkout_primary' } : {}),
              ...(isOrderBumpCheckoutConnection ? { commercialConnection: 'checkout_order_bump' } : {}),
              ...(isOfferToThankYou ? { audienceMerge: 'deduplicate', commercialConnection: 'post_purchase_merge' } : {}),
            },
          },
          get().edges
        ),
      });
      get().calculateProjections();
    },

    addNode: (node) => {
      saveToHistory();
      set({
        nodes: [...get().nodes, {
          ...node,
          data: {
            ...node.data,
            compactMode: get().compactMode,
            flowRole: node.data.flowRole || inferFlowRole(node.data),
            simulationProfile: node.data.simulationProfile || inferFunnelNodeProfile(node.data),
          },
        }],
      });
    },

    duplicateNode: (nodeId) => {
      const original = get().nodes.find((node) => node.id === nodeId);
      if (!original) return;

      const existingIds = new Set(get().nodes.map((node) => node.id));
      let duplicateId = `${original.id}-copy`;
      let copyNumber = 2;
      while (existingIds.has(duplicateId)) {
        duplicateId = `${original.id}-copy-${copyNumber}`;
        copyNumber += 1;
      }

      const duplicate: FunnelNode = {
        ...original,
        id: duplicateId,
        position: {
          x: original.position.x + 90,
          y: original.position.y + 90,
        },
        data: {
          ...original.data,
          label: `${original.data.label} (cópia)`,
        },
        selected: true,
      };

      saveToHistory();
      set({
        nodes: [
          ...get().nodes.map((node) => ({ ...node, selected: false })),
          duplicate,
        ],
        selectedNodeId: duplicateId,
      });
      get().calculateProjections();
    },

    updateNodeData: (nodeId, data) => {
      saveToHistory();
      set({
        nodes: get().nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  ...data,
                  ...(Object.prototype.hasOwnProperty.call(data, 'productType') && !Object.prototype.hasOwnProperty.call(data, 'flowRole')
                    ? { flowRole: inferFlowRole({ ...node.data, ...data }) }
                    : {}),
                },
              }
            : node
        ),
      });
      get().calculateProjections();
    },

    deleteNode: (nodeId) => {
      saveToHistory();
      set({
        nodes: get().nodes.filter((node) => node.id !== nodeId),
        edges: get().edges.filter(
          (edge) => edge.source !== nodeId && edge.target !== nodeId
        ),
      });
      get().calculateProjections();
    },

    deleteEdge: (edgeId) => {
      saveToHistory();
      set({
        edges: get().edges.filter((edge) => edge.id !== edgeId),
      });
      get().calculateProjections();
    },

    updateEdgeData: (edgeId, data) => {
      saveToHistory();
      set({
        edges: get().edges.map((edge) =>
          edge.id === edgeId ? { ...edge, data: { ...edge.data, ...data } } : edge
        ),
      });
      get().calculateProjections();
    },

    updateEdgeByVolume: (edgeId, targetVolume) => {
      const { edges, nodes } = get();
      const edge = edges.find(e => e.id === edgeId);
      if (!edge) return;

      const sourceNode = nodes.find(n => n.id === edge.source);
      if (!sourceNode) return;

      const projection = calculateFunnelProjection(nodes, edges);
      const baseVolume = projection.edgeBaseVolumes[edgeId] || sourceNode.data.volume;
      if (!baseVolume) return;

      const newRate = (targetVolume / baseVolume) * 100;
      get().updateEdgeData(edgeId, { conversionRate: Math.round(newRate * 100) / 100 });
    },

    unlinkNote: (nodeId) => {
      saveToHistory();
      set({
        edges: get().edges.filter(e => e.source !== nodeId && e.target !== nodeId)
      });
    },

    loadTemplate: (nodes, edges) => {
      const migration = migrateLegacyFunnelState({
        nodes,
        edges,
        viewport: { x: 0, y: 0, zoom: 1 },
      });
      if (migration.warnings.length > 0) {
        console.warn('[Flow] Avisos de compatibilidade do template:', migration.warnings);
      }

      saveToHistory();
      set({ 
        nodes: migration.state.nodes.map((node) => ({
          ...node,
          data: {
            ...node.data,
            flowRole: node.data.flowRole || inferFlowRole(node.data),
            simulationProfile: node.data.simulationProfile || inferFunnelNodeProfile(node.data),
          },
        })),
        edges: migration.state.edges,
        viewport: { x: 0, y: 0, zoom: 1 },
        selectedNodeId: null,
        contextMenu: null
      });
      setTimeout(() => get().calculateProjections(), 100);
    },

    undo: () => {
      const { past, future, nodes, edges } = get() as any;
      if (past.length === 0) return;

      const previous = JSON.parse(past[past.length - 1]);
      const newPast = past.slice(0, past.length - 1);

      set({
        nodes: previous.nodes,
        edges: previous.edges,
        past: newPast,
        future: [JSON.stringify({ nodes, edges }), ...future],
      } as any);
    },

    redo: () => {
      const { past, future, nodes, edges } = get() as any;
      if (future.length === 0) return;

      const next = JSON.parse(future[0]);
      const newFuture = future.slice(1);

      set({
        nodes: next.nodes,
        edges: next.edges,
        past: [...past, JSON.stringify({ nodes, edges })],
        future: newFuture,
      } as any);
    },

    calculateProjections: () => {
      set((state) => {
        const { nodes, edges } = state;
        if (nodes.length === 0) return state;

        const projection = calculateFunnelProjection(nodes, edges);
        if (!projection.valid) return state;

        return {
          nodes: nodes.map((node) => {
            const metrics = projection.nodeMetrics[node.id];
            if (!metrics || metrics.role === 'note') return node;

            return {
              ...node,
              data: {
                ...node.data,
                flowRole: node.data.flowRole || metrics.role,
                volume: metrics.volume,
                eligibleVolume: metrics.eligibleVolume,
                monetizedVolume: metrics.monetizedVolume,
                price: metrics.price,
                revenue: metrics.revenue,
                cost: metrics.cost,
                roi: metrics.roi,
              },
            };
          }),
        };
      });
    },
};
});
