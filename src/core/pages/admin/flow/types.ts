import { type Node, type Edge, type Viewport } from '@xyflow/react';

export type NodeStatus = 'ativo' | 'em_teste' | 'pausado';

export type ProductType = 'principal' | 'gratis' | 'upsell' | 'orderbump' | 'downsell';

export type TrafficCostMode = 'cpc' | 'budget' | 'none';

export type AcquisitionType = 'paid' | 'organic' | 'owned' | 'referral' | 'affiliate';
export type AudienceStrategy = 'remarketing';

export type FunnelFlowNodeRole =
  | 'traffic_source'
  | 'page'
  | 'checkout'
  | 'purchase'
  | 'offer'
  | 'thank_you'
  | 'delivery'
  | 'recovery'
  | 'remarketing'
  | 'referral'
  | 'owned_audience'
  | 'note';

export type FunnelEdgeEvent =
  | 'transition'
  | 'checkout_started'
  | 'purchase_approved'
  | 'offer_viewed'
  | 'offer_accepted'
  | 'offer_declined'
  | 'offer_fulfilled'
  | 'downsell_accepted'
  | 'page_advanced'
  | 'page_exited'
  | 'lead_captured'
  | 'email_opened'
  | 'email_not_opened'
  | 'email_clicked'
  | 'email_not_clicked'
  | 'message_replied'
  | 'message_not_replied'
  | 'message_clicked'
  | 'message_not_clicked'
  | 'community_engaged'
  | 'community_not_engaged'
  | 'checkout_abandoned'
  | 'trial_activated'
  | 'trial_not_activated'
  | 'trial_converted'
  | 'trial_cancelled'
  | 'call_booked'
  | 'call_not_booked'
  | 'call_closed'
  | 'call_not_closed'
  | 'recovered'
  | 'not_recovered'
  | 'subscription_started'
  | 'subscription_not_started'
  | 'remarketing_reached'
  | 'remarketing_not_reached'
  | 'referral_generated'
  | 'referral_not_generated'
  | 'owned_activated'
  | 'owned_not_activated'
  | 'delivery_accessed'
  | 'delivery_not_accessed'
  | 'site_navigated'
  | 'site_exited'
  | 'blog_cta_clicked'
  | 'blog_exited'
  | 'member_area_accessed'
  | 'member_area_not_accessed'
  | 'group_joined'
  | 'group_not_joined'
  | 'direct_link_opened'
  | 'direct_link_not_opened'
  | 'pdf_downloaded'
  | 'pdf_not_downloaded';

export type FunnelRateBase = 'source_volume' | 'buyers' | 'eligible_buyers';

export type FunnelBranchMode = 'sequential' | 'alternative' | 'complementary';

export type FunnelCommercialConnection =
  | 'checkout_primary'
  | 'checkout_order_bump'
  | 'post_purchase_merge';

/**
 * The strategic profile controls the vocabulary and outputs exposed by a node.
 * It deliberately stays separate from `flowRole`, which remains responsible
 * for financial calculation and legacy compatibility.
 */
export type FunnelSimulationProfile =
  | 'traffic'
  | 'page'
  | 'website'
  | 'blog'
  | 'vsl'
  | 'webinar'
  | 'bio'
  | 'email'
  | 'messaging'
  | 'community'
  | 'checkout'
  | 'product'
  | 'offer'
  | 'recovery'
  | 'subscription'
  | 'trial'
  | 'sales_call'
  | 'thank_you'
  | 'delivery'
  | 'community_delivery'
  | 'member_area_delivery'
  | 'group_delivery'
  | 'link_delivery'
  | 'pdf_delivery'
  | 'remarketing'
  | 'referral'
  | 'owned_audience'
  | 'note';

export interface FunnelOutcomeDefinition {
  event: FunnelEdgeEvent;
  label: string;
  /** A negative result is derived from the positive paired outcome. */
  remainingFromPair?: boolean;
}

export interface FunnelSimulationProfileDefinition {
  id: FunnelSimulationProfile;
  label: string;
  metricLabel: string;
  outcomes: FunnelOutcomeDefinition[];
}

export interface FunnelNodeData extends Record<string, unknown> {
  label: string;
  type: string;
  icon?: string;
  color: string;
  category: string;
  notes?: string;
  status: NodeStatus;
  compactMode?: boolean;
  url?: string;
  volume?: number;
  /** Pessoas elegíveis para a conversão comercial deste nó. Calculado pelo simulador. */
  eligibleVolume?: number;
  /** Compras/aceites confirmados neste nó. Calculado pelo simulador. */
  monetizedVolume?: number;
  price?: number;
  productType?: ProductType;
  flowRole?: FunnelFlowNodeRole;
  /** Optional explicit profile; older flows obtain the same profile by inference. */
  simulationProfile?: FunnelSimulationProfile;
  /** Outcome used automatically when the user creates the next connection. */
  defaultOutcome?: FunnelEdgeEvent;
  productId?: string;
  checkoutId?: string;
  offerId?: string;
  isNote?: boolean;
  // Simulation Metrics
  cpc?: number;
  costMode?: TrafficCostMode;
  campaignBudget?: number;
  /** Visual/source classification. It does not replace the node role. */
  acquisitionType?: AcquisitionType;
  audienceStrategy?: AudienceStrategy;
  /** Platform where an external delivery is made available. */
  deliveryPlatform?: string;
  ctr?: number;
  recompra?: number;
  commissionRate?: number;
}

export interface FunnelEdgeData extends Record<string, unknown> {
  conversionRate: number;
  event?: FunnelEdgeEvent;
  commercialConnection?: FunnelCommercialConnection;
  /** Merge this path into the existing buyer population instead of adding people. */
  audienceMerge?: 'deduplicate';
  rateBase?: FunnelRateBase;
  baseNodeId?: string;
  branchMode?: FunnelBranchMode;
  upsellRate?: number;
}

export type FunnelNode = Node<FunnelNodeData>;
export type FunnelEdge = Edge<FunnelEdgeData>;

export interface FunnelState {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  viewport: Viewport;
}

export interface Funnel {
  id: string;
  name: string;
  data: FunnelState;
  user_id: string;
  created_at: string;
  updated_at: string;
}

type FlowRoleInput = Pick<FunnelNodeData, 'flowRole' | 'type' | 'category' | 'productType' | 'isNote'>;

const normalizedType = (data: FlowRoleInput) => String(data.type || '').toLowerCase();
const normalizedCategory = (data: FlowRoleInput) => String(data.category || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

export const inferOfferType = (data: FlowRoleInput): ProductType | undefined => {
  if (data.productType) return data.productType;

  const type = normalizedType(data);
  if (type.includes('orderbump') || type.includes('bump')) return 'orderbump';
  if (type.includes('downsell')) return 'downsell';
  if (type.includes('upsell')) return 'upsell';
  if (type === 'product' || type.includes('product_main')) return 'principal';
  if (type.includes('gratis') || type.includes('free')) return 'gratis';

  return undefined;
};

export const inferFlowRole = (data: FlowRoleInput): FunnelFlowNodeRole => {
  if (data.flowRole) return data.flowRole;
  const category = normalizedCategory(data);
  if (data.isNote || normalizedType(data) === 'note' || category === 'nota' || category === 'note') return 'note';

  const type = normalizedType(data);
  const offerType = inferOfferType(data);

  if (['rede social', 'red social', 'social network', 'social'].includes(category)) return 'traffic_source';
  if (type === 'remarketing') return 'remarketing';
  if (['referral', 'affiliate'].includes(type)) return 'referral';
  if (['owned_audience', 'base_owned', 'base_propria'].includes(type)) return 'owned_audience';
  if (type === 'checkout') return 'checkout';
  if (type === 'thankyou') return 'thank_you';
  if (['abandonment', 'cart_recovery'].includes(type)) return 'recovery';
  if (['community_delivery', 'group_delivery', 'direct_link', 'pdf_delivery'].includes(type)) return 'delivery';
  if (type === 'delivery' || type === 'member_area' || type === 'members' || type === 'membership') return 'delivery';

  if (offerType && ['upsell', 'orderbump', 'downsell'].includes(offerType)) return 'offer';
  if (offerType && (type === 'product' || type.includes('product_') || ['produto', 'product'].includes(category))) {
    return 'purchase';
  }
  if (['subscription', 'bundle'].includes(type)) return 'purchase';
  if (['produto', 'product'].includes(category)) return 'purchase';

  return 'page';
};

const SOCIAL_TYPES = new Set([
  'instagram', 'tiktok', 'youtube', 'youtube_short', 'facebook', 'google',
  'kwai', 'linkedin', 'x', 'pinterest', 'twitch', 'discord', 'threads',
]);

const PROFILE_DEFINITIONS: Record<FunnelSimulationProfile, FunnelSimulationProfileDefinition> = {
  traffic: { id: 'traffic', label: 'Origem de trafego', metricLabel: 'visitas', outcomes: [{ event: 'transition', label: 'Chegou a proxima etapa' }] },
  page: { id: 'page', label: 'Pagina', metricLabel: 'acessos', outcomes: [{ event: 'page_advanced', label: 'Avancou' }, { event: 'page_exited', label: 'Saiu', remainingFromPair: true }, { event: 'lead_captured', label: 'Captou lead' }] },
  website: { id: 'website', label: 'Site', metricLabel: 'visitas', outcomes: [{ event: 'site_navigated', label: 'Navegou para a proxima etapa' }, { event: 'site_exited', label: 'Saiu do site', remainingFromPair: true }] },
  blog: { id: 'blog', label: 'Blog', metricLabel: 'leitores', outcomes: [{ event: 'blog_cta_clicked', label: 'Clicou no CTA' }, { event: 'blog_exited', label: 'Nao continuou', remainingFromPair: true }] },
  vsl: { id: 'vsl', label: 'VSL', metricLabel: 'visualizacoes', outcomes: [{ event: 'page_advanced', label: 'Assistiu ate a oferta' }, { event: 'page_exited', label: 'Abandonou', remainingFromPair: true }] },
  webinar: { id: 'webinar', label: 'Webinar', metricLabel: 'inscritos', outcomes: [{ event: 'page_advanced', label: 'Compareceu' }, { event: 'page_exited', label: 'Nao compareceu', remainingFromPair: true }] },
  bio: { id: 'bio', label: 'Link da bio', metricLabel: 'acessos', outcomes: [{ event: 'page_advanced', label: 'Clicou' }, { event: 'page_exited', label: 'Nao clicou', remainingFromPair: true }] },
  email: { id: 'email', label: 'E-mail', metricLabel: 'destinatarios', outcomes: [{ event: 'email_opened', label: 'Abriu' }, { event: 'email_not_opened', label: 'Nao abriu', remainingFromPair: true }, { event: 'email_clicked', label: 'Clicou' }, { event: 'email_not_clicked', label: 'Nao clicou', remainingFromPair: true }] },
  messaging: { id: 'messaging', label: 'Mensagem', metricLabel: 'contatos alcancados', outcomes: [{ event: 'message_replied', label: 'Respondeu' }, { event: 'message_not_replied', label: 'Nao respondeu', remainingFromPair: true }, { event: 'message_clicked', label: 'Clicou' }, { event: 'message_not_clicked', label: 'Nao clicou', remainingFromPair: true }] },
  community: { id: 'community', label: 'Comunidade', metricLabel: 'membros alcancados', outcomes: [{ event: 'community_engaged', label: 'Engajou' }, { event: 'community_not_engaged', label: 'Nao engajou', remainingFromPair: true }] },
  checkout: { id: 'checkout', label: 'Checkout', metricLabel: 'acessos', outcomes: [{ event: 'purchase_approved', label: 'Comprou' }, { event: 'checkout_abandoned', label: 'Nao comprou', remainingFromPair: true }] },
  product: { id: 'product', label: 'Produto', metricLabel: 'compradores', outcomes: [{ event: 'transition', label: 'Compra concluida' }] },
  offer: { id: 'offer', label: 'Oferta adicional', metricLabel: 'aceites', outcomes: [{ event: 'offer_accepted', label: 'Aceitou' }, { event: 'offer_declined', label: 'Recusou', remainingFromPair: true }] },
  recovery: { id: 'recovery', label: 'Recuperacao', metricLabel: 'abandonos', outcomes: [{ event: 'recovered', label: 'Recuperou' }, { event: 'not_recovered', label: 'Nao recuperou', remainingFromPair: true }] },
  remarketing: { id: 'remarketing', label: 'Remarketing', metricLabel: 'publico reimpactado', outcomes: [{ event: 'remarketing_reached', label: 'Retornou' }, { event: 'remarketing_not_reached', label: 'Nao retornou', remainingFromPair: true }] },
  referral: { id: 'referral', label: 'Indicacao / Afiliado', metricLabel: 'visitas indicadas', outcomes: [{ event: 'referral_generated', label: 'Gerou visita' }, { event: 'referral_not_generated', label: 'Nao gerou visita', remainingFromPair: true }] },
  owned_audience: { id: 'owned_audience', label: 'Base propria', metricLabel: 'contatos ativados', outcomes: [{ event: 'owned_activated', label: 'Ativou' }, { event: 'owned_not_activated', label: 'Nao ativou', remainingFromPair: true }] },
  subscription: { id: 'subscription', label: 'Assinatura', metricLabel: 'assinantes', outcomes: [{ event: 'subscription_started', label: 'Iniciou assinatura' }, { event: 'subscription_not_started', label: 'Nao assinou', remainingFromPair: true }] },
  trial: { id: 'trial', label: 'Teste gratuito', metricLabel: 'elegiveis', outcomes: [{ event: 'trial_activated', label: 'Ativou o teste' }, { event: 'trial_not_activated', label: 'Nao ativou', remainingFromPair: true }, { event: 'trial_converted', label: 'Converteu em assinante' }, { event: 'trial_cancelled', label: 'Cancelou' }] },
  sales_call: { id: 'sales_call', label: 'Call de vendas', metricLabel: 'interessados', outcomes: [{ event: 'call_booked', label: 'Agendou' }, { event: 'call_not_booked', label: 'Nao agendou', remainingFromPair: true }, { event: 'call_closed', label: 'Fechou' }, { event: 'call_not_closed', label: 'Nao fechou', remainingFromPair: true }] },
  thank_you: { id: 'thank_you', label: 'Pagina de obrigado', metricLabel: 'clientes', outcomes: [{ event: 'transition', label: 'Compra concluida' }] },
  delivery: { id: 'delivery', label: 'Entrega', metricLabel: 'clientes entregues', outcomes: [{ event: 'transition', label: 'Acessou' }] },
  community_delivery: { id: 'community_delivery', label: 'Comunidade', metricLabel: 'membros entregues', outcomes: [{ event: 'delivery_accessed', label: 'Entrou' }, { event: 'delivery_not_accessed', label: 'Nao entrou', remainingFromPair: true }] },
  member_area_delivery: { id: 'member_area_delivery', label: 'Area de membros', metricLabel: 'alunos com acesso', outcomes: [{ event: 'member_area_accessed', label: 'Acessou a area' }, { event: 'member_area_not_accessed', label: 'Nao acessou', remainingFromPair: true }] },
  group_delivery: { id: 'group_delivery', label: 'Grupo', metricLabel: 'membros convidados', outcomes: [{ event: 'group_joined', label: 'Entrou no grupo' }, { event: 'group_not_joined', label: 'Nao entrou', remainingFromPair: true }] },
  link_delivery: { id: 'link_delivery', label: 'Link direto', metricLabel: 'acessos liberados', outcomes: [{ event: 'direct_link_opened', label: 'Abriu o link' }, { event: 'direct_link_not_opened', label: 'Nao abriu', remainingFromPair: true }] },
  pdf_delivery: { id: 'pdf_delivery', label: 'PDF', metricLabel: 'downloads liberados', outcomes: [{ event: 'pdf_downloaded', label: 'Baixou o PDF' }, { event: 'pdf_not_downloaded', label: 'Nao baixou', remainingFromPair: true }] },
  note: { id: 'note', label: 'Nota estrategica', metricLabel: '', outcomes: [] },
};

const EVENT_LABELS: Record<FunnelEdgeEvent, string> = {
  transition: 'Avancou', checkout_started: 'Iniciou checkout', purchase_approved: 'Comprou',
  offer_viewed: 'Viu a oferta', offer_accepted: 'Aceitou', offer_declined: 'Recusou', offer_fulfilled: 'Oferta concluida', downsell_accepted: 'Aceitou downsell',
  page_advanced: 'Avancou', page_exited: 'Saiu', lead_captured: 'Captou lead',
  email_opened: 'Abriu', email_not_opened: 'Nao abriu', email_clicked: 'Clicou', email_not_clicked: 'Nao clicou',
  message_replied: 'Respondeu', message_not_replied: 'Nao respondeu', message_clicked: 'Clicou', message_not_clicked: 'Nao clicou',
  community_engaged: 'Engajou', community_not_engaged: 'Nao engajou', checkout_abandoned: 'Nao comprou',
  trial_activated: 'Ativou o teste', trial_not_activated: 'Nao ativou o teste', trial_converted: 'Converteu em assinante', trial_cancelled: 'Cancelou',
  call_booked: 'Agendou', call_not_booked: 'Nao agendou', call_closed: 'Fechou', call_not_closed: 'Nao fechou',
  recovered: 'Recuperou', not_recovered: 'Nao recuperou', subscription_started: 'Iniciou assinatura', subscription_not_started: 'Nao assinou',
  remarketing_reached: 'Retornou', remarketing_not_reached: 'Nao retornou', referral_generated: 'Gerou visita', referral_not_generated: 'Nao gerou visita',
  owned_activated: 'Ativou', owned_not_activated: 'Nao ativou', delivery_accessed: 'Entrou', delivery_not_accessed: 'Nao entrou',
  site_navigated: 'Navegou para a proxima etapa', site_exited: 'Saiu do site',
  blog_cta_clicked: 'Clicou no CTA', blog_exited: 'Nao continuou',
  member_area_accessed: 'Acessou a area', member_area_not_accessed: 'Nao acessou',
  group_joined: 'Entrou no grupo', group_not_joined: 'Nao entrou',
  direct_link_opened: 'Abriu o link', direct_link_not_opened: 'Nao abriu',
  pdf_downloaded: 'Baixou o PDF', pdf_not_downloaded: 'Nao baixou',
};

const COMPLEMENTARY_EVENTS: Partial<Record<FunnelEdgeEvent, FunnelEdgeEvent>> = {
  page_advanced: 'page_exited', page_exited: 'page_advanced',
  email_opened: 'email_not_opened', email_not_opened: 'email_opened',
  email_clicked: 'email_not_clicked', email_not_clicked: 'email_clicked',
  message_replied: 'message_not_replied', message_not_replied: 'message_replied',
  message_clicked: 'message_not_clicked', message_not_clicked: 'message_clicked',
  community_engaged: 'community_not_engaged', community_not_engaged: 'community_engaged',
  purchase_approved: 'checkout_abandoned', checkout_abandoned: 'purchase_approved',
  offer_accepted: 'offer_declined', offer_declined: 'offer_accepted',
  trial_activated: 'trial_not_activated', trial_not_activated: 'trial_activated',
  trial_converted: 'trial_cancelled', trial_cancelled: 'trial_converted',
  call_booked: 'call_not_booked', call_not_booked: 'call_booked',
  call_closed: 'call_not_closed', call_not_closed: 'call_closed',
  recovered: 'not_recovered', not_recovered: 'recovered',
  subscription_started: 'subscription_not_started', subscription_not_started: 'subscription_started',
  remarketing_reached: 'remarketing_not_reached', remarketing_not_reached: 'remarketing_reached',
  referral_generated: 'referral_not_generated', referral_not_generated: 'referral_generated',
  owned_activated: 'owned_not_activated', owned_not_activated: 'owned_activated',
  delivery_accessed: 'delivery_not_accessed', delivery_not_accessed: 'delivery_accessed',
  site_navigated: 'site_exited', site_exited: 'site_navigated',
  blog_cta_clicked: 'blog_exited', blog_exited: 'blog_cta_clicked',
  member_area_accessed: 'member_area_not_accessed', member_area_not_accessed: 'member_area_accessed',
  group_joined: 'group_not_joined', group_not_joined: 'group_joined',
  direct_link_opened: 'direct_link_not_opened', direct_link_not_opened: 'direct_link_opened',
  pdf_downloaded: 'pdf_not_downloaded', pdf_not_downloaded: 'pdf_downloaded',
};

export const inferAcquisitionType = (data: FunnelNodeData): AcquisitionType | undefined => {
  if (data.acquisitionType) return data.acquisitionType;

  const type = normalizedType(data);
  if (type === 'affiliate') return 'affiliate';
  if (type === 'referral') return 'referral';
  if (['owned_audience', 'base_owned', 'base_propria'].includes(type)) return 'owned';
  if (data.costMode === 'cpc' || data.costMode === 'budget' || Number(data.cpc) > 0 || Number(data.campaignBudget) > 0) return 'paid';

  return undefined;
};

export const inferFunnelNodeProfile = (data: FunnelNodeData): FunnelSimulationProfile => {
  if (data.simulationProfile) return data.simulationProfile;

  const type = normalizedType(data);
  const role = inferFlowRole(data);
  if (role === 'note') return 'note';
  if (role === 'remarketing' || type === 'remarketing') return 'remarketing';
  if (role === 'referral' || ['referral', 'affiliate'].includes(type)) return 'referral';
  if (role === 'owned_audience' || ['owned_audience', 'base_owned', 'base_propria'].includes(type)) return 'owned_audience';
  if (type === 'community_delivery') return 'community_delivery';
  if (type === 'membership' || ['member_area', 'members'].includes(type)) return 'member_area_delivery';
  if (type === 'group_delivery') return 'group_delivery';
  if (type === 'direct_link') return 'link_delivery';
  if (type === 'pdf_delivery') return 'pdf_delivery';
  if (role === 'traffic_source' || SOCIAL_TYPES.has(type)) return 'traffic';
  if (role === 'checkout' || type === 'checkout') return 'checkout';
  if (role === 'thank_you' || type === 'thankyou') return 'thank_you';
  if (role === 'delivery' || ['delivery', 'member_area', 'members', 'membership'].includes(type)) return 'delivery';
  if (role === 'offer') return 'offer';
  if (role === 'purchase' && type !== 'subscription') return 'product';
  if (type === 'email') return 'email';
  if (['whatsapp', 'telegram'].includes(type)) return 'messaging';
  if (type === 'grupo') return 'community';
  if (type === 'vsl') return 'vsl';
  if (type === 'webinar') return 'webinar';
  if (type === 'bio') return 'bio';
  if (type === 'website') return 'website';
  if (type === 'blog') return 'blog';
  if (role === 'recovery' || ['abandonment', 'cart_recovery'].includes(type)) return 'recovery';
  if (type === 'subscription') return 'subscription';
  if (type === 'trial') return 'trial';
  if (type === 'sales_call') return 'sales_call';
  return 'page';
};

export const getFunnelProfileDefinition = (dataOrProfile: FunnelNodeData | FunnelSimulationProfile) => {
  const profile = typeof dataOrProfile === 'string'
    ? dataOrProfile
    : inferFunnelNodeProfile(dataOrProfile);
  return PROFILE_DEFINITIONS[profile];
};

export const getFunnelEventLabel = (event: FunnelEdgeEvent) => EVENT_LABELS[event];

export const getComplementaryEvent = (event: FunnelEdgeEvent) => COMPLEMENTARY_EVENTS[event];

export const isRemainingOutcome = (event: FunnelEdgeEvent) => {
  const definition = Object.values(PROFILE_DEFINITIONS)
    .flatMap((profile) => profile.outcomes)
    .find((outcome) => outcome.event === event);
  return Boolean(definition?.remainingFromPair);
};

export const getDefaultOutcome = (data: FunnelNodeData) => {
  if (data.defaultOutcome) return data.defaultOutcome;
  return getFunnelProfileDefinition(data).outcomes[0]?.event || 'transition';
};
