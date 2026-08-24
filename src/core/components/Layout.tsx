
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  ShoppingBag,
  Tag,
  CreditCard,
  Settings,
  ShoppingCart,
  Activity,
  Menu,
  X,
  Sun,
  Moon,
  Bell,
  ChevronRight,
  ChevronLeft,
  Globe,
  LogOut,
  Mail,
  Shield,
  Plug,
  Users,
  BookOpen,
  Key,
  Eye,
  EyeOff,
  ShieldCheck,
  Crown,
  RefreshCw,
  Download,
  Terminal,
  Cpu,
  Link2,
  Plus
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useFeatures } from '../hooks/useFeatures';
import { ComplianceBanner } from './admin/ComplianceBanner';
import { LanguageSelector } from './ui/LanguageSelector';
import { Modal } from './ui/Modal';
import { PwaInstallBanner } from './ui/PwaInstallBanner';
import { useTranslation } from 'react-i18next';
import { APP_VERSION } from '../config/version';
import { getRuntimeMode } from '../config/runtimeMode';
import { platformUrls } from '../config/platformUrls';
import { demoWorkspaceService } from '../services/demoWorkspaceService';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { AdminNotificationInbox } from './ui/AdminNotificationInbox';

const getHostnameFromUrl = (url?: string) => {
  if (!url) return null;

  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
};

const CONTROL_PLANE_HOSTNAMES = new Set(
  [
    'app.supercheckout.app',
    'super-checkout.vercel.app',
    getHostnameFromUrl(import.meta.env.VITE_SUPER_CHECKOUT_APP_URL),
    getHostnameFromUrl(import.meta.env.VITE_APP_URL),
  ].filter(Boolean) as string[]
);

const isControlPlaneHost = () => {
  if (typeof window === 'undefined') return false;
  const hostname = window.location.hostname.toLowerCase();
  return hostname.includes('localhost') || hostname.includes('127.0.0.1') || CONTROL_PLANE_HOSTNAMES.has(hostname);
};

export const Layout: React.FC<{ children: React.ReactNode; maxWidth?: string }> = ({ children, maxWidth = 'max-w-[1600px]' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, session, signOut, compliance, isWhiteLabel, profile } = useAuth(); // Destructure compliance, isWhiteLabel, and profile
  const { isOwner } = useFeatures(); // replaces useEntitlements and useFeatureFlags
  const { t } = useTranslation('admin');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFlowBetaModalOpen, setIsFlowBetaModalOpen] = useState(false);
  const [showEmail, setShowEmail] = useState(() => {
    return localStorage.getItem('show_admin_email') !== 'false';
  });
  const isDemoMode = getRuntimeMode() === 'demo';
  const demoWorkspace = isDemoMode ? demoWorkspaceService.getCachedWorkspace()?.workspace : null;

  useBodyScrollLock(mobileMenuOpen);

  const navItems = [
    { path: '/admin', icon: LayoutDashboard, label: t('nav.overview', 'Visão Geral') },
    { path: '/admin/business-settings', icon: Settings, label: t('nav.business_config', 'Meu Negócio') },
    { path: '/admin/products', icon: ShoppingBag, label: t('nav.products', 'Produtos') },
    { path: '/admin/gateways', icon: CreditCard, label: t('nav.gateways', 'Gateways') },
    { path: '/admin/domains', icon: Globe, label: t('nav.domains', 'Domínios') },
    { path: '/admin/checkouts', icon: ShoppingCart, label: t('nav.checkouts', 'Checkouts') },
    { path: '/admin/orders', icon: Tag, label: t('nav.orders', 'Pedidos') },
    { path: '/admin/integrations', icon: Plug, label: t('nav.integrations', 'Integrações') },
    { path: '/admin/notifications', icon: Bell, label: t('nav.notifications', 'Notificações') },
  ];

  // PERMISSION CHECK: Only show Licenses menu for Commercial plans
  const isCommercial = localStorage.getItem('license_usage_type') === 'commercial';

  const effectiveRole = profile?.effective_role || profile?.role;
  const isSystemOwner = effectiveRole === 'master_admin' && isControlPlaneHost();
  const isAdmin = effectiveRole === 'master_admin';
  const canAccessSystemUpdates = isSystemOwner || isOwner || isAdmin || effectiveRole === 'admin' || effectiveRole === 'owner';
  const canAccessClientAccountPages = isCommercial || canAccessSystemUpdates;
  const canAccessOwnerConsoleModules = !isDemoMode && isSystemOwner;
  const canAccessUpgradeIntents = isSystemOwner && isControlPlaneHost();
  const canAccessAccountSettings = Boolean(user);

  const currentPageLabel = navItems.find((item) => location.pathname === item.path)?.label
    || (location.pathname === '/admin/settings' ? t('nav.account_settings', 'Configurações') : null)
    || (location.pathname === '/admin/licenses' ? t('nav.my_license', 'Minha Licença') : null)
    || (location.pathname === '/admin/installations' ? t('nav.installations', 'Instalações') : null)
    || (location.pathname === '/admin/system-licenses' ? t('nav.global_management', 'Gestão Global') : null)
    || (location.pathname === '/admin/security-events' ? t('nav.security_auditory', 'Auditoria Segurança') : null)
    || (location.pathname === '/admin/updates' ? t('nav.updates', 'Atualizações') : null)
    || (location.pathname === '/admin/upgrade-intents' ? t('nav.upgrade_intents', 'Upgrade Intents') : null)
    || (location.pathname === '/admin/activation-content' ? t('nav.activation_portal', 'Conteúdo do Portal') : null)
    || (location.pathname === '/admin/privacy' ? t('coverage.layout.privacy') : null)
    || (location.pathname === '/admin/partner-dashboard' ? t('nav.service_provider', 'Prestador de Serviços') : null)
    || (location.pathname.startsWith('/admin/free-users') ? t('nav.leads_crm', 'Leads CRM') : null)
    || (location.pathname === '/admin/flow' ? t('coverage.layout.flow_builder') : t('coverage.layout.system'));

  const handleFlowCtaClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);

    if (isDemoMode) {
      event.preventDefault();
      setIsFlowBetaModalOpen(true);
      return;
    }

    // Keep the Flow CTA inside the SPA. Relying on the anchor's default
    // navigation can update the address bar before the route tree rerenders.
    event.preventDefault();
    navigate('/admin/flow');
  };

  return (
    <div className="flex h-screen bg-[#05050A] text-gray-900 dark:text-dark-textMain overflow-hidden font-sans flex-col">
      {isDemoMode && (
        <div className="shrink-0 border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-amber-100">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-2 text-[10px] font-black uppercase tracking-[0.22em] md:flex-row md:items-center md:justify-between">
            <span>
              {t('coverage.layout.demo_active')}
              {demoWorkspace?.expires_at ? ` - expira em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(demoWorkspace.expires_at))}` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/demo?launchpad=1" className="text-white underline-offset-4 hover:underline">
                {t('coverage.layout.demo_details')}
              </Link>
              <a href={`${platformUrls.portal}/activate`} className="text-white underline-offset-4 hover:underline">
                {t('coverage.layout.install_environment')}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Top Compliance Banner (Fixed at top, pushes everything down) */}
      <ComplianceBanner complianceStatus={compliance?.status} isReady={compliance?.is_ready} />

      <div className="flex flex-1 overflow-hidden relative">

        {/* Global Aurora Background Effect */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

        {/* Mobile Overlay */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 bg-black/80 z-40 lg:hidden backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside className={`
        fixed lg:static inset-y-0 left-0 z-50 h-full
        bg-[#05050A]
        border-r border-white/5
        transition-all duration-300 ease-in-out flex flex-col
        
        // Mobile Logic (Default)
        w-64
        ${mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
        
        // Desktop Logic (lg breakpoint)
        lg:translate-x-0
        ${sidebarOpen ? 'lg:w-64' : 'lg:w-20'}
      `}>

          {/* Toggle Button (Desktop Only - Centered vertically on the border) */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden lg:flex absolute -right-4 top-1/2 -translate-y-1/2 w-8 h-8 bg-[#1A1A2E] border border-white/10 rounded-full items-center justify-center z-50 shadow-[0_0_15px_rgba(138,43,226,0.3)] hover:shadow-[0_0_20px_rgba(138,43,226,0.6)] hover:border-primary/50 transition-all duration-300 group"
          >
            {sidebarOpen ? (
              <ChevronLeft className="w-4 h-4 text-white" />
            ) : (
              <ChevronRight className="w-4 h-4 text-white" />
            )}
          </button>

          {/* Logo Section */}
          <div className="h-20 flex items-center px-6 shrink-0 border-b border-white/5 bg-black/20">
            {/* Show full logo if sidebar is open OR if we are on mobile (menu open) */}
            {(sidebarOpen || mobileMenuOpen) ? (
              <div className="flex items-center gap-3 animate-in fade-in duration-500 whitespace-nowrap">
                <div className="relative group">
                  <div className="absolute inset-0 bg-primary/20 blur-lg rounded-full group-hover:bg-primary/40 transition-all duration-500"></div>
                  <img src="/logo-light.png" alt="Super Checkout" className="relative w-9 h-9 object-contain rounded-xl shrink-0" />
                </div>
                <div className="flex flex-col -space-y-2.5 py-1">
                  <span className="font-portal-display text-lg text-white italic tracking-tighter">SUPER</span>
                  <span className="font-portal-display text-lg text-primary italic tracking-tighter flex items-baseline">
                    CHECKOUT
                    <span className="text-[10px] text-gray-600 font-sans not-italic ml-1 lowercase">.app</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="w-full flex justify-center">
                <div className="relative group">
                  <div className="absolute inset-0 bg-primary/20 blur-lg rounded-full"></div>
                  <img src="/logo-light.png" alt="Super Checkout" className="relative w-9 h-9 object-contain rounded-xl" />
                </div>
              </div>
            )}

            {/* Mobile Close Button */}
            <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-gray-500 ml-auto p-2">
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Navigation */}
          <nav className={`flex-1 overflow-y-auto py-6 custom-scrollbar transition-all duration-300 ${(sidebarOpen || mobileMenuOpen) ? 'px-4 pr-10' : 'px-3'}`}>

            {/* SECTION: MEU NEGÓCIO (Business Console) */}
            <div className="mb-6">
              {(sidebarOpen || mobileMenuOpen) && (
                <h3 className="text-[10px] font-black text-gray-700 uppercase tracking-[0.3em] px-3 mb-4 animate-in fade-in flex items-center gap-2 not-italic">
                  {t('nav.settings', 'Meu Negócio')}
                </h3>
              )}
              <div className="space-y-1">
                {navItems.map((item) => {
                  const isActive = location.pathname === item.path;
                  const showTooltip = !sidebarOpen && !mobileMenuOpen;

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      title={!sidebarOpen ? item.label : ''}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${isActive
                        ? 'text-white bg-primary/20 shadow-[0_0_20px_rgba(138,43,226,0.2)] border border-white/10'
                        : 'text-gray-500 hover:text-white hover:bg-white/[0.03]'
                        }`}
                    >
                      {isActive && <div className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-0.5 bg-primary rounded-r-full" />}
                      <item.icon className={`w-5 h-5 flex-shrink-0 transition-colors ${isActive ? 'text-primary' : 'text-gray-600 group-hover:text-gray-300'}`} />

                      <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                        {item.label}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* SECTION: SISTEMA / CONFIGURAÇÕES */}
            <div className="mt-2 pt-4 border-t border-white/5">
              {(sidebarOpen || mobileMenuOpen) && (
                <h3 className="text-[10px] font-black text-gray-700 uppercase tracking-[0.3em] px-3 mb-4 animate-in fade-in flex items-center gap-2 not-italic">
                  {t('nav.system_settings', 'Sistema')}
                </h3>
              )}

              <div className="space-y-1">

                {canAccessAccountSettings && (
                  <Link
                    to="/admin/settings"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/settings'
                      ? 'text-white bg-primary/10 border border-primary/20'
                      : 'text-gray-600 hover:text-white hover:bg-white/5'
                      }`}
                    title={t('nav.account_settings', 'Configurações')}
                  >
                    <Settings className={`w-5 h-5 flex-shrink-0 ${location.pathname === '/admin/settings' ? 'text-primary' : ''}`} />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.account_settings', 'Configurações')}
                    </div>
                  </Link>
                )}

                {/* OWNER/MASTER/ADMIN: Lead CRM */}
                {!isWhiteLabel && canAccessOwnerConsoleModules && (
                    <Link
                      to="/admin/free-users"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname.startsWith('/admin/free-users')
                        ? 'text-white bg-white/10 border border-white/5'
                        : 'text-gray-600 hover:text-white hover:bg-white/5'
                        }`}
                      title={t('nav.leads_crm')}
                    >
                      <Users className="w-5 h-5 flex-shrink-0" />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.leads_crm', 'Leads CRM')}
                    </div>
                  </Link>
                )}

                {/* CLIENT VIEW: Minha Licença */}
                {canAccessClientAccountPages && (
                    <Link
                      to="/admin/licenses"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/licenses'
                        ? 'text-white bg-white/10 border border-white/5'
                        : 'text-gray-600 hover:text-white hover:bg-white/5'
                        }`}
                      title={t('nav.my_license')}
                    >
                      <Key className="w-5 h-5 flex-shrink-0" />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.my_license', 'Minha Licença')}
                    </div>
                  </Link>
                )}

                {/* CLIENT VIEW: Minhas Instalações */}
                {canAccessClientAccountPages && (
                    <Link
                      to="/admin/installations"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/installations'
                        ? 'text-white bg-white/10 border border-white/5'
                        : 'text-gray-600 hover:text-white hover:bg-white/5'
                        }`}
                      title={t('nav.installations')}
                    >
                      <Terminal className="w-5 h-5 flex-shrink-0" />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.installations', 'Instalações')}
                    </div>
                  </Link>
                )}

                {/* OWNER ONLY: Gestão Global & Webhooks */}
                {isSystemOwner && (
                  <>
                    <Link
                      to="/admin/system-licenses"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/system-licenses'
                        ? 'text-yellow-400 bg-yellow-400/10 border border-yellow-400/20'
                        : 'text-gray-600 hover:text-yellow-400 hover:bg-white/5'
                        }`}
                      title={t('nav.global_management')}
                    >
                      <ShieldCheck className="w-5 h-5 flex-shrink-0" />
                      <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                        {t('nav.global_management', 'Gestão Global')}
                      </div>
                    </Link>

                    {canAccessUpgradeIntents && (
                      <Link
                        to="/admin/upgrade-intents"
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/upgrade-intents'
                          ? 'text-emerald-400 bg-emerald-400/10 border border-emerald-400/20'
                          : 'text-gray-600 hover:text-emerald-400 hover:bg-white/5'
                          }`}
                        title={t('nav.upgrade_intents')}
                      >
                        <Link2 className="w-5 h-5 flex-shrink-0" />
                        <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                          {t('nav.upgrade_intents', 'Upgrade Intents')}
                        </div>
                      </Link>
                    )}

                    <Link
                      to="/admin/security-events"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/security-events'
                        ? 'text-red-400 bg-red-400/10 border border-red-400/20'
                        : 'text-gray-600 hover:text-red-400 hover:bg-white/5'
                        }`}
                      title={t('nav.security_auditory')}
                    >
                      <Activity className="w-5 h-5 flex-shrink-0" />
                      <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                        {t('nav.security_auditory', 'Auditoria Segurança')}
                      </div>
                    </Link>

                    {/* ACTIVATION PORTAL CONTENT (Owner Only) */}
                    <Link
                      to="/admin/activation-content"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/activation-content'
                        ? 'text-green-400 bg-green-400/10 border border-green-400/20'
                        : 'text-gray-600 hover:text-green-400 hover:bg-white/5'
                        }`}
                      title={t('nav.activation_portal')}
                    >
                      <BookOpen className="w-5 h-5 flex-shrink-0" />
                      <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                        {t('nav.activation_portal', 'Conteúdo do Portal')}
                      </div>
                    </Link>

                    {/* OWNER ONLY: System Updates */}
                    <Link
                      to="/admin/updates"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/updates'
                        ? 'text-primary bg-primary/10 border border-primary/20'
                        : 'text-gray-600 hover:text-white hover:bg-white/5'
                        }`}
                      title={t('nav.updates')}
                    >
                      <RefreshCw className={`w-5 h-5 flex-shrink-0 ${location.pathname === '/admin/updates' ? 'animate-spin-slow text-primary' : ''}`} />
                      <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                        {t('nav.updates', 'Atualizações')}
                      </div>
                    </Link>
                  </>
                )}

                {/* PARTNER MODULE: Prestador de Serviços */}
                {canAccessSystemUpdates && !isSystemOwner && (
                  <Link
                    to="/admin/updates"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/updates'
                      ? 'text-primary bg-primary/10 border border-primary/20'
                      : 'text-gray-600 hover:text-white hover:bg-white/5'
                      }`}
                    title={t('nav.updates')}
                  >
                    <RefreshCw className={`w-5 h-5 flex-shrink-0 ${location.pathname === '/admin/updates' ? 'animate-spin-slow text-primary' : ''}`} />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.updates', 'Atualizações')}
                    </div>
                  </Link>
                )}

                {canAccessOwnerConsoleModules && (
                  <Link
                    to="/admin/privacy"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/privacy'
                      ? 'text-emerald-300 bg-emerald-400/10 border border-emerald-400/20'
                      : 'text-gray-600 hover:text-emerald-300 hover:bg-white/5'
                      }`}
                    title={t('coverage.layout.privacy')}
                  >
                    <Shield className="w-5 h-5 flex-shrink-0" />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      Privacidade
                    </div>
                  </Link>
                )}

                {canAccessOwnerConsoleModules && (
                  <Link
                    to="/admin/partner-dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center rounded-xl transition-all duration-300 group relative overflow-hidden ${(!sidebarOpen && !mobileMenuOpen) ? 'justify-center px-0 py-3' : 'px-3 py-2'} text-[10px] font-black uppercase tracking-[0.2em] ${location.pathname === '/admin/partner-dashboard'
                      ? 'text-orange-400 bg-orange-400/10 border border-orange-400/20'
                      : 'text-gray-600 hover:text-orange-400 hover:bg-white/5'
                      }`}
                    title={t('nav.service_provider')}
                  >
                    <Crown className="w-5 h-5 flex-shrink-0" />
                    <div className={`ml-3 truncate transition-all duration-300 ${(!sidebarOpen && !mobileMenuOpen) ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                      {t('nav.service_provider', 'Prestador de Serviços')}
                    </div>
                  </Link>
                )}
              </div>
            </div>

            {/* Language Selector in Sidebar */}
            <div className="mt-4 pt-4 border-t border-white/5">
              <LanguageSelector variant="sidebar" sidebarOpen={sidebarOpen || mobileMenuOpen} />
            </div>
          </nav>

          {/* Bottom CTAs: Member Area & Flow Builder */}
          <div className="shrink-0 border-t border-white/5 bg-black/40 overflow-hidden">
            <div className="p-4 pb-2">
              <Link to="/admin/members" className={`block rounded-[1.5rem] p-3 bg-gradient-to-br from-purple-600 to-indigo-800 text-white shadow-lg shadow-purple-500/20 group relative overflow-hidden transition-all hover:shadow-purple-500/40 hover:-translate-y-0.5 ${!sidebarOpen && !mobileMenuOpen ? 'p-1.5 flex justify-center' : ''}`}>

                {/* Background Pattern */}
                <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10 blur-xl"></div>
                <div className="absolute bottom-0 left-0 w-16 h-16 bg-black/10 rounded-full -ml-8 -mb-8 blur-xl"></div>

                <div className={`flex items-center gap-3 ${!sidebarOpen && !mobileMenuOpen ? 'justify-center' : ''}`}>
                  <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0 backdrop-blur-sm border border-white/10 group-hover:bg-white/20 transition-all">
                    <Users className="w-5 h-5 text-white" />
                  </div>

                  {(sidebarOpen || mobileMenuOpen) && (
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[11px] truncate uppercase tracking-tighter italic">{t('nav.member_area', 'Área de Membros')}</p>
                      <p className="text-[9px] text-white/50 truncate uppercase font-black tracking-widest mt-0.5">{t('nav.manage_members', 'Gerenciar alunos')}</p>
                    </div>
                  )}
                </div>
              </Link>
            </div>

            {/* FLOW BUILDER CTA — Neon Glow Border Style (Inspired by Image) */}
            <div className="p-4 pt-2">
              <Link 
                to="/admin/flow" 
                className="block group relative"
                title={t('coverage.layout.flow_builder_beta')}
                onClick={handleFlowCtaClick}
              >
                {/* Outer Glow Effects - Using #27CBEF Gradient - Active by Default */}
                <div className="absolute -inset-[1px] bg-gradient-to-br from-[#27CBEF] via-transparent to-[#27CBEF]/40 rounded-2xl blur-[2px] opacity-60 transition-opacity duration-500" />
                <div className="absolute -inset-[1px] bg-gradient-to-br from-[#27CBEF] via-transparent to-[#27CBEF]/40 rounded-2xl opacity-30 transition-opacity duration-500" />

                <div className={`
                  relative flex items-center justify-between gap-4 p-3 rounded-2xl
                  bg-[#0A0A0B] border border-white/5 overflow-hidden
                  ${!sidebarOpen && !mobileMenuOpen ? 'px-2' : 'px-5'}
                `}>
                  {/* Content */}
                  <div className={`flex items-center gap-4 ${!sidebarOpen && !mobileMenuOpen ? 'w-full justify-center' : ''}`}>
                    <Cpu className="w-5 h-5 text-[#27CBEF] transition-colors" />
                    
                    {(sidebarOpen || mobileMenuOpen) && (
                      <div className="flex min-w-0 flex-col items-start gap-1.5">
                        <span className="inline-flex rounded-full border border-[#27CBEF]/30 bg-[#27CBEF]/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.24em] text-[#7EE7F8]">
                          Beta
                        </span>
                        <span className="font-black text-[11px] uppercase tracking-tighter italic text-white transition-all">
                          {t('nav.create_funnels', 'CRIAR FLOW')}
                        </span>
                      </div>
                    )}
                  </div>

                  {(sidebarOpen || mobileMenuOpen) && (
                    <div className="w-8 h-8 rounded-xl glass border border-white/10 flex items-center justify-center opacity-80 transition-all">
                      <Plus className="w-4 h-4 text-[#27CBEF]" />
                    </div>
                  )}

                  {/* Shimmer Effect - Continuous */}
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#27CBEF]/20 to-transparent -translate-x-full animate-shimmer duration-2000" />
                  
                  {/* Internal Attention Strip - Continuous */}
                  <div className="absolute inset-0 opacity-100">
                    <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#27CBEF] to-transparent animate-shimmer" />
                    <div className="absolute bottom-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#27CBEF] to-transparent animate-shimmer" />
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col h-screen overflow-hidden relative bg-[#05050A]">

          {/* Header */}
          <header className="h-20 flex items-center justify-between px-4 lg:px-8 z-10 shrink-0 border-b border-white/5 backdrop-blur-xl bg-black/40">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              >
                <Menu className="w-6 h-6" />
              </button>
              
              <div className="hidden lg:flex flex-col">
                <h2 className="text-white font-black uppercase tracking-[0.2em] text-xs opacity-50">
                  {currentPageLabel}
                </h2>
                <div className="text-[9px] text-primary/60 font-black uppercase tracking-[0.3em] mt-0.5 animate-in fade-in">
                  <span className="text-[7px] lowercase opacity-40 mr-1">{t('coverage.layout.version')}</span> v{APP_VERSION}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">


              <AdminNotificationInbox accessToken={session?.access_token || null} />

              <div className="h-8 w-px bg-white/10 mx-2 hidden md:block"></div>

              <div className="flex items-center gap-3 pl-1">
                <Link to="/admin/settings" className="flex items-center gap-4 group">
                  <div className="hidden md:flex flex-col items-end">
                    <p className="text-sm font-black uppercase tracking-wider text-white group-hover:text-primary transition-colors">
                      {user?.user_metadata?.name || 'Admin'}
                    </p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] font-mono text-gray-600">
                        {showEmail ? (user?.email || 'admin@super.com') : '******@******.com'}
                      </p>
                    </div>
                  </div>

                  <div className="w-10 h-10 rounded-[1rem] bg-gradient-to-br from-primary to-indigo-600 flex items-center justify-center text-white font-black text-xs shadow-[0_0_15px_rgba(138,43,226,0.2)] ring-1 ring-white/10 group-hover:ring-primary/50 group-hover:scale-105 transition-all duration-300">
                    {user?.user_metadata?.name ? user.user_metadata.name.substring(0, 2).toUpperCase() : 'AD'}
                  </div>
                </Link>

                <button
                  onClick={signOut}
                  className="p-2.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl border border-transparent hover:border-red-500/20 transition-all ml-2"
                  title={t('common.logout', 'Sair')}
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </div>
          </header>

          {/* Content Scrollable Area */}
          <div className="flex-1 overflow-auto p-4 lg:p-10 lg:pt-6 scroll-smooth custom-scrollbar">
            <div className={`${maxWidth} mx-auto pb-20 lg:pb-0`}>
              <PwaInstallBanner />
              {children}
            </div>
          </div>
        </main>
      </div>

      <Modal
        isOpen={isFlowBetaModalOpen}
        onClose={() => setIsFlowBetaModalOpen(false)}
        title={
          <div className="flex items-center gap-3">
            <span className="text-lg font-black uppercase tracking-[0.12em] text-white">{t('coverage.layout.flow_builder')}</span>
            <span className="inline-flex rounded-full border border-[#27CBEF]/30 bg-[#27CBEF]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.24em] text-[#7EE7F8]">
              Beta
            </span>
          </div>
        }
        className="max-w-4xl"
      >
        <div className="space-y-6">
          <div className="overflow-hidden rounded-[2rem] border border-[#27CBEF]/20 bg-[#06070A] shadow-[0_0_40px_rgba(39,203,239,0.08)]">
            <div className="relative">
              <img
                src={`${import.meta.env.BASE_URL}print-flow.png`}
                alt={t('coverage.layout.flow_preview')}
                className="block h-auto w-full object-cover opacity-60 saturate-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#05050A] via-[#05050A]/40 to-[#05050A]/25" />
              <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px]" />
            </div>
          </div>

          <div className="space-y-4 text-center">
            <p className="text-lg font-black uppercase tracking-[0.32em] text-white">
              {t('coverage.layout.coming_soon')}
            </p>
            <p className="mx-auto max-w-2xl text-sm text-gray-400">
              {t('coverage.layout.flow_coming_soon_description')}
            </p>
          </div>

          <div className="flex justify-center">
            <button
              onClick={() => setIsFlowBetaModalOpen(false)}
              className="rounded-xl bg-primary px-6 py-3 text-[10px] font-black uppercase tracking-[0.2em] text-white transition-colors hover:bg-rose-600"
            >
              Fechar
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
