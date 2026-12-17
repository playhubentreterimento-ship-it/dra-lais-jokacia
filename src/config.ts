// ============================================================================
// Sincronização em tempo real da Landing Page com `clinic_settings`
// Todos os CTAs principais da landing passam a levar para `/agendar`, e o CRM
// + estado `agenda_aberta` refletem a configuração salva no painel da médica.
// ============================================================================

import { loadLocalDb } from './lib/clinicApi';

export type ModoLancamento = 'prelancamento' | 'ativo';

export interface SiteConfig {
  MODO: ModoLancamento;
  CRM_NUMERO: string;
  WHATSAPP_NUMBER: string;
  INSTAGRAM_URL: string;
  INSTAGRAM_HANDLE: string;
}

function readLiveSettings() {
  try {
    return loadLocalDb().settings;
  } catch {
    return null;
  }
}

export const SITE_CONFIG: SiteConfig = {
  MODO: 'prelancamento',
  CRM_NUMERO: '',
  WHATSAPP_NUMBER: '5567996256393',
  INSTAGRAM_URL: 'https://www.instagram.com/laisjokacia/',
  INSTAGRAM_HANDLE: '@laisjokacia',
};

export const isPreLancamento = (): boolean => {
  const live = readLiveSettings();
  if (live) return !live.agenda_aberta;
  return SITE_CONFIG.MODO === 'prelancamento';
};

export const getCrmDisplay = (): string => {
  const live = readLiveSettings();
  const crm = live?.crm_numero?.trim() || SITE_CONFIG.CRM_NUMERO.trim();
  const uf = live?.crm_uf || 'MS';
  if (!crm || crm === '00000') return `CRM-${uf} em emissão`;
  return `CRM-${uf} ${crm}`;
};

export const getPrimaryCtaLabel = (variant: 'long' | 'short' = 'long'): string => {
  if (isPreLancamento()) {
    return variant === 'short'
      ? 'Entrar na lista de espera'
      : 'Entrar na lista de espera';
  }
  return 'Agendar minha consulta';
};

export const getPrimaryBookingHref = (topic?: string): string => {
  if (topic) {
    return `/agendar?motivo=${encodeURIComponent(topic)}`;
  }
  return '/agendar';
};

export const getHeroBadgeLabel = (): string =>
  isPreLancamento() ? 'Em breve: agenda de consultas' : 'Atendimento online e presencial';

export const getWhatsAppUrl = (customContext?: {
  nome?: string;
  whatsapp?: string;
  objetivo?: string;
  assunto?: string;
}): string => {
  const live = readLiveSettings();
  const phone = live?.whatsapp_number || SITE_CONFIG.WHATSAPP_NUMBER;
  const base = `https://wa.me/${phone.replace(/\D/g, '')}`;

  if (customContext?.nome) {
    const linhas = [
      isPreLancamento()
        ? 'Olá, Dra. Laís! Gostaria de entrar na lista de espera para ser avisada quando a agenda abrir.'
        : 'Olá, Dra. Laís! Gostaria de conversar sobre o agendamento de uma consulta.',
      `Nome: ${customContext.nome}`,
      customContext.whatsapp ? `WhatsApp: ${customContext.whatsapp}` : '',
      customContext.objetivo ? `O que busco cuidar: ${customContext.objetivo}` : '',
    ].filter(Boolean);

    return `${base}?text=${encodeURIComponent(linhas.join('\n'))}`;
  }

  if (customContext?.assunto) {
    const msg = isPreLancamento()
      ? `Olá, Dra. Laís! Vi seu site e gostaria de entrar na lista de espera para quando as consultas abrirem (${customContext.assunto}).`
      : `Olá, Dra. Laís! Vi seu site e gostaria de conversar sobre consulta (${customContext.assunto}).`;
    return `${base}?text=${encodeURIComponent(msg)}`;
  }

  const defaultMessage = isPreLancamento()
    ? 'Olá, Dra. Laís! Vi seu site e gostaria de entrar na lista de espera para ser avisada quando as consultas abrirem.'
    : 'Olá, Dra. Laís! Vi seu site e gostaria de agendar minha consulta.';

  return `${base}?text=${encodeURIComponent(defaultMessage)}`;
};
