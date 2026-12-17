export type ModoLancamento = 'prelancamento' | 'ativo';

export interface SiteConfig {
  /**
   * Altere apenas este campo para alternar toda a página entre:
   * - 'prelancamento': lista de espera e "CRM-MS em emissão"
   * - 'ativo': agendamento aberto e "CRM-MS {CRM_NUMERO}"
   */
  MODO: ModoLancamento;
  CRM_NUMERO: string;
  WHATSAPP_NUMBER: string;
  INSTAGRAM_URL: string;
  INSTAGRAM_HANDLE: string;
}

export const SITE_CONFIG: SiteConfig = {
  MODO: 'prelancamento',
  CRM_NUMERO: '00000',
  WHATSAPP_NUMBER: '5567996256393',
  INSTAGRAM_URL: 'https://www.instagram.com/laisjokacia/',
  INSTAGRAM_HANDLE: '@laisjokacia',
};

export const isPreLancamento = (): boolean => SITE_CONFIG.MODO === 'prelancamento';

export const getCrmDisplay = (): string =>
  isPreLancamento() ? 'CRM-MS em emissão' : `CRM-MS ${SITE_CONFIG.CRM_NUMERO}`;

export const getPrimaryCtaLabel = (variant: 'long' | 'short' = 'long'): string => {
  if (isPreLancamento()) {
    return variant === 'short'
      ? 'Entrar na lista de espera'
      : 'Quero ser avisada quando as consultas abrirem';
  }
  return 'Agendar minha consulta';
};

export const getHeroBadgeLabel = (): string =>
  isPreLancamento() ? 'Em breve: agenda de consultas' : 'Atendimento online e presencial';

export const getWhatsAppUrl = (customContext?: {
  nome?: string;
  whatsapp?: string;
  objetivo?: string;
  assunto?: string;
}): string => {
  const base = `https://wa.me/${SITE_CONFIG.WHATSAPP_NUMBER}`;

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
