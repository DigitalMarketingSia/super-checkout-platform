import { FunnelNode, FunnelEdge } from '../types';

export interface FunnelTemplate {
  id: string;
  name: string;
  description: string;
  nodes: FunnelNode[];
  edges: FunnelEdge[];
}

const RAW_FUNNEL_TEMPLATES: FunnelTemplate[] = [
  {
    id: 'low-ticket',
    name: 'Infoproduto Low Ticket',
    description: 'Funil clássico para produtos de baixo ticket com foco em volume.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Facebook Ads', type: 'facebook', category: 'Rede Social', volume: 1000, cpc: 0.5, color: 'bg-blue-600', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Página de Vendas', type: 'landing', category: 'Página', color: 'bg-purple-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Checkout', type: 'checkout', category: 'Página', color: 'bg-emerald-600', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Página de Obrigado', type: 'thankyou', category: 'Página', color: 'bg-blue-500', status: 'ativo' } },
      { id: '5', type: 'funnelNode', position: { x: 700, y: 40 }, data: { label: 'Ebook Low Ticket', type: 'product_main', category: 'Produto', price: 47, color: 'bg-purple-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 10 } },
      { id: 'e5-4', source: '5', target: '4', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
      { id: 'e3-5', source: '3', target: '5', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 30, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
    ]
  },
  {
    id: 'high-ticket',
    name: 'Funil High Ticket',
    description: 'Focado em qualificação e fechamento via chamada de vendas.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'LinkedIn Ads', type: 'linkedin', category: 'Rede Social', volume: 500, cpc: 2.5, color: 'bg-blue-700', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Landing Page VSL', type: 'vsl', category: 'Página', color: 'bg-red-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Agendamento', type: 'sales_call', category: 'Página', color: 'bg-amber-600', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Mentoria High Ticket', type: 'product_main', category: 'Produto', price: 5000, color: 'bg-purple-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 5 } },
      { id: 'e3-4', source: '3', target: '4', type: 'conversion', data: { conversionRate: 20 } },
    ]
  },
  {
    id: 'saas',
    name: 'Funil SaaS',
    description: 'Modelo de trial gratuito para conversão em assinatura.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Google Ads', type: 'google', category: 'Rede Social', volume: 2000, cpc: 1.2, color: 'bg-blue-500', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Home Page', type: 'landing', category: 'Página', color: 'bg-indigo-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Trial Grátis', type: 'trial', category: 'Página', color: 'bg-emerald-500', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Assinatura Mensal', type: 'subscription', category: 'Produto', price: 97, color: 'bg-purple-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 15 } },
      { id: 'e3-4', source: '3', target: '4', type: 'conversion', data: { conversionRate: 10 } },
    ]
  },
  {
    id: 'lancamento',
    name: 'Lançamento',
    description: 'Estrutura completa de lançamento com CPLs e antecipação.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Tráfego Pago', type: 'facebook', category: 'Rede Social', volume: 5000, cpc: 0.8, color: 'bg-blue-600', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 350, y: 200 }, data: { label: 'Captura (Opt-in)', type: 'landing', category: 'Página', color: 'bg-purple-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 600, y: 200 }, data: { label: 'CPL 1', type: 'vsl', category: 'Página', color: 'bg-red-500', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 850, y: 200 }, data: { label: 'CPL 2', type: 'vsl', category: 'Página', color: 'bg-red-500', status: 'ativo' } },
      { id: '5', type: 'funnelNode', position: { x: 1100, y: 200 }, data: { label: 'CPL 3', type: 'vsl', category: 'Página', color: 'bg-red-500', status: 'ativo' } },
      { id: '6', type: 'funnelNode', position: { x: 1350, y: 200 }, data: { label: 'Página de Vendas', type: 'landing', category: 'Página', color: 'bg-purple-700', status: 'ativo' } },
      { id: '7', type: 'funnelNode', position: { x: 1600, y: 200 }, data: { label: 'Checkout', type: 'checkout', category: 'Página', color: 'bg-emerald-600', status: 'ativo' } },
      { id: '8', type: 'funnelNode', position: { x: 1600, y: 40 }, data: { label: 'Curso Completo', type: 'product_main', category: 'Produto', price: 997, color: 'bg-purple-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 70 } },
      { id: 'e3-4', source: '3', target: '4', type: 'conversion', data: { conversionRate: 80 } },
      { id: 'e4-5', source: '4', target: '5', type: 'conversion', data: { conversionRate: 80 } },
      { id: 'e5-6', source: '5', target: '6', type: 'conversion', data: { conversionRate: 90 } },
      { id: 'e6-7', source: '6', target: '7', type: 'conversion', data: { conversionRate: 5 } },
      { id: 'e7-8', source: '7', target: '8', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 20, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
    ]
  },
  {
    id: 'perpetuo',
    name: 'Funil Perpétuo',
    description: 'Vendas automáticas rodando 24/7 com VSL direto.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Instagram Ads', type: 'instagram', category: 'Rede Social', volume: 2000, cpc: 0.6, color: 'bg-pink-600', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Página VSL', type: 'vsl', category: 'Página', color: 'bg-red-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Checkout', type: 'checkout', category: 'Página', color: 'bg-emerald-600', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Obrigado', type: 'thankyou', category: 'Página', color: 'bg-blue-500', status: 'ativo' } },
      { id: '5', type: 'funnelNode', position: { x: 700, y: 40 }, data: { label: 'Produto Perpétuo', type: 'product_main', category: 'Produto', price: 197, color: 'bg-purple-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 8 } },
      { id: 'e5-4', source: '5', target: '4', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
      { id: 'e3-5', source: '3', target: '5', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 40, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
    ]
  },
  {
    id: 'afiliados',
    name: 'Estrutura para Afiliados',
    description: 'Pre-sell para aquecimento antes da página do produtor.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Tráfego Afiliado', type: 'facebook', category: 'Rede Social', volume: 1000, cpc: 0.7, color: 'bg-blue-600', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Pre-sell (Quiz/Artigo)', type: 'landing', category: 'Página', color: 'bg-indigo-500', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Página do Produtor', type: 'landing', category: 'Página', color: 'bg-purple-600', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Checkout Hotmart', type: 'checkout', category: 'Página', color: 'bg-orange-600', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 30 } },
      { id: 'e3-4', source: '3', target: '4', type: 'conversion', data: { conversionRate: 5 } },
    ]
  },
  {
    id: 'bump-upsell',
    name: 'Simulador: 3 Bumps + 1 Upsell',
    description: 'Cenário de checkout com três itens adicionais e uma oferta pós-compra.',
    nodes: [
      { id: '1', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Anúncios', type: 'facebook', category: 'Rede Social', volume: 1500, cpc: 0.5, color: 'bg-blue-600', status: 'ativo' } },
      { id: '2', type: 'funnelNode', position: { x: 400, y: 200 }, data: { label: 'Página de Vendas', type: 'landing', category: 'Página', color: 'bg-purple-600', status: 'ativo' } },
      { id: '3', type: 'funnelNode', position: { x: 700, y: 200 }, data: { label: 'Checkout + Bump', type: 'checkout', category: 'Página', color: 'bg-emerald-600', status: 'ativo' } },
      { id: '4', type: 'funnelNode', position: { x: 1000, y: 200 }, data: { label: 'Upsell pós-compra', type: 'upsell', category: 'Página', color: 'bg-orange-500', status: 'ativo' } },
      { id: '5', type: 'funnelNode', position: { x: 1300, y: 200 }, data: { label: 'Obrigado', type: 'thankyou', category: 'Página', color: 'bg-blue-500', status: 'ativo' } },
      { id: '6', type: 'funnelNode', position: { x: 700, y: 400 }, data: { label: 'Produto Principal', type: 'product_main', category: 'Produto', price: 97, color: 'bg-purple-500', status: 'ativo' } },
      { id: '7', type: 'funnelNode', position: { x: 1000, y: 400 }, data: { label: 'Upsell Oferta', type: 'product_upsell', category: 'Produto', price: 197, color: 'bg-orange-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 12 } },
      { id: 'e3-4', source: '3', target: '4', type: 'conversion', data: { conversionRate: 100 } },
      { id: 'e4-5', source: '4', target: '5', type: 'conversion', data: { conversionRate: 20 } },
      { id: 'e6-3', source: '6', target: '3', type: 'conversion', data: { conversionRate: 0 } },
      { id: 'e7-4', source: '7', target: '4', type: 'conversion', data: { conversionRate: 0 } },
    ]
  },
  {
    id: 'flow-reference',
    name: 'Reference Funnel - Leads to Upsell',
    description: 'Canonical test funnel with checkout, primary purchase, order bump and upsell.',
    nodes: [
      { id: 'source', type: 'funnelNode', position: { x: 100, y: 200 }, data: { label: 'Leads', type: 'facebook', category: 'Rede Social', flowRole: 'traffic_source', volume: 10000, cpc: 1, color: 'bg-blue-600', status: 'ativo' } },
      { id: 'landing', type: 'funnelNode', position: { x: 350, y: 200 }, data: { label: 'Landing Page', type: 'landing', category: 'Página', flowRole: 'page', color: 'bg-purple-600', status: 'ativo' } },
      { id: 'sales', type: 'funnelNode', position: { x: 600, y: 200 }, data: { label: 'Sales Page', type: 'landing', category: 'Página', flowRole: 'page', color: 'bg-indigo-600', status: 'ativo' } },
      { id: 'checkout', type: 'funnelNode', position: { x: 850, y: 200 }, data: { label: 'Checkout', type: 'checkout', category: 'Página', flowRole: 'checkout', color: 'bg-emerald-600', status: 'ativo' } },
      { id: 'main', type: 'funnelNode', position: { x: 850, y: 40 }, data: { label: 'Primary Product', type: 'product', category: 'Produto', flowRole: 'purchase', productType: 'principal', price: 97, color: 'bg-purple-500', status: 'ativo' } },
      { id: 'bump', type: 'funnelNode', position: { x: 850, y: 480 }, data: { label: 'Order Bump', type: 'product', category: 'Produto', flowRole: 'offer', productType: 'orderbump', price: 27, color: 'bg-yellow-500', status: 'ativo' } },
      { id: 'upsell-page', type: 'funnelNode', position: { x: 1350, y: 200 }, data: { label: 'Upsell Page', type: 'upsell', category: 'Página', flowRole: 'page', color: 'bg-orange-500', status: 'ativo' } },
      { id: 'upsell', type: 'funnelNode', position: { x: 1600, y: 200 }, data: { label: 'Upsell Product', type: 'product', category: 'Produto', flowRole: 'offer', productType: 'upsell', price: 197, color: 'bg-orange-500', status: 'ativo' } },
      { id: 'thankyou', type: 'funnelNode', position: { x: 1850, y: 200 }, data: { label: 'Thank You', type: 'thankyou', category: 'Página', flowRole: 'thank_you', color: 'bg-blue-500', status: 'ativo' } },
    ],
    edges: [
      { id: 'source-landing', source: 'source', target: 'landing', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
      { id: 'landing-sales', source: 'landing', target: 'sales', type: 'conversion', data: { conversionRate: 40, event: 'transition' } },
      { id: 'sales-checkout', source: 'sales', target: 'checkout', type: 'conversion', data: { conversionRate: 50, event: 'checkout_started' } },
      { id: 'checkout-main', source: 'checkout', target: 'main', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 5, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
      { id: 'checkout-bump', source: 'checkout', target: 'bump', sourceHandle: 'checkout:order_bump', targetHandle: 'checkout:order_bump', type: 'conversion', data: { conversionRate: 20, event: 'offer_accepted', rateBase: 'buyers', baseNodeId: 'main', commercialConnection: 'checkout_order_bump' } },
      { id: 'main-upsell-page', source: 'main', target: 'upsell-page', type: 'conversion', data: { conversionRate: 100, event: 'offer_viewed' } },
      { id: 'upsell-page-offer', source: 'upsell-page', target: 'upsell', type: 'conversion', data: { conversionRate: 30, event: 'offer_accepted', rateBase: 'eligible_buyers', baseNodeId: 'main' } },
      { id: 'upsell-thankyou', source: 'upsell-page', target: 'thankyou', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
    ]
  },
  {
    id: 'lead-nurture-recovery',
    name: 'Estrategia: Captura + E-mail + Recuperacao',
    description: 'Mapa de captacao, nutricao por e-mail, venda e recuperacao de checkout abandonado.',
    nodes: [
      { id: 'traffic', type: 'funnelNode', position: { x: 80, y: 300 }, data: { label: 'Facebook Ads', type: 'facebook', category: 'Rede Social', flowRole: 'traffic_source', simulationProfile: 'traffic', volume: 1000, costMode: 'none', color: 'bg-blue-600', status: 'ativo' } },
      { id: 'capture', type: 'funnelNode', position: { x: 330, y: 300 }, data: { label: 'Pagina de captura', type: 'landing', category: 'Pagina', flowRole: 'page', simulationProfile: 'page', defaultOutcome: 'lead_captured', color: 'bg-purple-600', status: 'ativo' } },
      { id: 'email', type: 'funnelNode', position: { x: 590, y: 300 }, data: { label: 'E-mail de oferta', type: 'email', category: 'Canal', flowRole: 'page', simulationProfile: 'email', defaultOutcome: 'email_opened', color: 'bg-sky-600', status: 'ativo' } },
      { id: 'sales', type: 'funnelNode', position: { x: 860, y: 180 }, data: { label: 'Pagina de vendas', type: 'landing', category: 'Pagina', flowRole: 'page', simulationProfile: 'page', color: 'bg-indigo-600', status: 'ativo' } },
      { id: 'checkout', type: 'funnelNode', position: { x: 1130, y: 180 }, data: { label: 'Checkout', type: 'checkout', category: 'Pagina', flowRole: 'checkout', simulationProfile: 'checkout', color: 'bg-emerald-600', status: 'ativo' } },
      { id: 'product', type: 'funnelNode', position: { x: 1400, y: 80 }, data: { label: 'Produto principal', type: 'product', category: 'Produto', flowRole: 'purchase', simulationProfile: 'product', productType: 'principal', price: 97, color: 'bg-purple-500', status: 'ativo' } },
      { id: 'thankyou', type: 'funnelNode', position: { x: 1660, y: 80 }, data: { label: 'Pagina de obrigado', type: 'thankyou', category: 'Pagina', flowRole: 'thank_you', simulationProfile: 'thank_you', color: 'bg-blue-500', status: 'ativo' } },
      { id: 'recovery', type: 'funnelNode', position: { x: 1410, y: 310 }, data: { label: 'Recuperacao de abandono', type: 'abandonment', category: 'Conversao', flowRole: 'page', simulationProfile: 'recovery', color: 'bg-rose-500', status: 'ativo' } },
      { id: 'unopened', type: 'funnelNode', position: { x: 860, y: 470 }, data: { label: 'Reenvio para nao abertos', type: 'email', category: 'Canal', flowRole: 'page', simulationProfile: 'email', color: 'bg-sky-600', status: 'ativo' } },
    ],
    edges: [
      { id: 'traffic-capture', source: 'traffic', target: 'capture', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
      { id: 'capture-email', source: 'capture', target: 'email', type: 'conversion', data: { conversionRate: 40, event: 'lead_captured' } },
      { id: 'email-sales', source: 'email', target: 'sales', type: 'conversion', data: { conversionRate: 50, event: 'email_opened' } },
      { id: 'email-unopened', source: 'email', target: 'unopened', type: 'conversion', data: { conversionRate: 0, event: 'email_not_opened', branchMode: 'complementary' } },
      { id: 'sales-checkout', source: 'sales', target: 'checkout', type: 'conversion', data: { conversionRate: 20, event: 'checkout_started' } },
      { id: 'checkout-product', source: 'checkout', target: 'product', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 10, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
      { id: 'checkout-recovery', source: 'checkout', target: 'recovery', type: 'conversion', data: { conversionRate: 0, event: 'checkout_abandoned', branchMode: 'complementary' } },
      { id: 'product-thankyou', source: 'product', target: 'thankyou', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
    ],
  },
];

const SEMANTIC_BUMP_UPSELL_TEMPLATE: Pick<FunnelTemplate, 'nodes' | 'edges'> = {
  nodes: [
    { id: '1', type: 'funnelNode', position: { x: 80, y: 280 }, data: { label: 'Tráfego de teste', type: 'facebook', category: 'Rede Social', flowRole: 'traffic_source', volume: 1000, costMode: 'none', color: 'bg-blue-600', status: 'ativo' } },
    { id: '2', type: 'funnelNode', position: { x: 360, y: 280 }, data: { label: 'Página de vendas', type: 'landing', category: 'Página', flowRole: 'page', color: 'bg-purple-600', status: 'ativo' } },
    { id: '3', type: 'funnelNode', position: { x: 640, y: 320 }, data: { label: 'Checkout', type: 'checkout', category: 'Página', flowRole: 'checkout', color: 'bg-emerald-600', status: 'ativo' } },
    { id: '4', type: 'funnelNode', position: { x: 1160, y: 100 }, data: { label: 'Página de upsell', type: 'upsell', category: 'Página', flowRole: 'page', color: 'bg-orange-500', status: 'ativo' } },
    { id: '5', type: 'funnelNode', position: { x: 1720, y: 100 }, data: { label: 'Obrigado', type: 'thankyou', category: 'Página', flowRole: 'thank_you', color: 'bg-blue-500', status: 'ativo' } },
    { id: '6', type: 'funnelNode', position: { x: 640, y: 70 }, data: { label: 'Produto principal', type: 'product_main', category: 'Produto', flowRole: 'purchase', productType: 'principal', price: 97, color: 'bg-purple-500', status: 'ativo' } },
    { id: '7', type: 'funnelNode', position: { x: 1450, y: 100 }, data: { label: 'Upsell premium', type: 'product_upsell', category: 'Produto', flowRole: 'offer', productType: 'upsell', price: 197, color: 'bg-orange-500', status: 'ativo' } },
    { id: '8', type: 'funnelNode', position: { x: 640, y: 560 }, data: { label: 'Order bump 1', type: 'product_orderbump', category: 'Produto', flowRole: 'offer', productType: 'orderbump', price: 27, color: 'bg-yellow-500', status: 'ativo' } },
    { id: '9', type: 'funnelNode', position: { x: 920, y: 560 }, data: { label: 'Order bump 2', type: 'product_orderbump', category: 'Produto', flowRole: 'offer', productType: 'orderbump', price: 37, color: 'bg-yellow-500', status: 'ativo' } },
    { id: '10', type: 'funnelNode', position: { x: 1200, y: 560 }, data: { label: 'Order bump 3', type: 'product_orderbump', category: 'Produto', flowRole: 'offer', productType: 'orderbump', price: 47, color: 'bg-yellow-500', status: 'ativo' } },
  ],
  edges: [
    { id: 'e1-2', source: '1', target: '2', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
    { id: 'e2-3', source: '2', target: '3', type: 'conversion', data: { conversionRate: 10, event: 'checkout_started' } },
    { id: 'e3-6', source: '3', target: '6', sourceHandle: 'checkout:primary', targetHandle: 'checkout:primary', type: 'conversion', data: { conversionRate: 10, event: 'purchase_approved', commercialConnection: 'checkout_primary' } },
    { id: 'e6-4', source: '6', target: '4', type: 'conversion', data: { conversionRate: 100, event: 'offer_viewed' } },
    { id: 'e3-8', source: '3', target: '8', sourceHandle: 'checkout:order_bump', targetHandle: 'checkout:order_bump', type: 'conversion', data: { conversionRate: 30, event: 'offer_accepted', rateBase: 'eligible_buyers', baseNodeId: '6', branchMode: 'complementary', commercialConnection: 'checkout_order_bump' } },
    { id: 'e3-9', source: '3', target: '9', sourceHandle: 'checkout:order_bump', targetHandle: 'checkout:order_bump', type: 'conversion', data: { conversionRate: 30, event: 'offer_accepted', rateBase: 'eligible_buyers', baseNodeId: '6', branchMode: 'complementary', commercialConnection: 'checkout_order_bump' } },
    { id: 'e3-10', source: '3', target: '10', sourceHandle: 'checkout:order_bump', targetHandle: 'checkout:order_bump', type: 'conversion', data: { conversionRate: 30, event: 'offer_accepted', rateBase: 'eligible_buyers', baseNodeId: '6', branchMode: 'complementary', commercialConnection: 'checkout_order_bump' } },
    { id: 'e4-7', source: '4', target: '7', type: 'conversion', data: { conversionRate: 20, event: 'offer_accepted', rateBase: 'eligible_buyers', baseNodeId: '6', branchMode: 'complementary' } },
    { id: 'e4-5', source: '4', target: '5', type: 'conversion', data: { conversionRate: 100, event: 'transition' } },
  ],
};

export const FUNNEL_TEMPLATES: FunnelTemplate[] = RAW_FUNNEL_TEMPLATES.map((template) => (
  template.id === 'bump-upsell'
    ? { ...template, ...SEMANTIC_BUMP_UPSELL_TEMPLATE }
    : template
));
