// ============================================================================
// Camada de Comunicação (WhatsApp wa.me v1 + Arquitetura para API Oficial Futura)
// REGRA ESTRITA LGPD: NUNCA incluir dados clínicos sensíveis em mensagens ou URLs.
// ============================================================================

import { formatInClinicTz } from './timezone';
import type { Appointment, BookingModality, ClinicSettings, MessageTemplate, Patient } from '../types/domain';

export function formatModalityLabel(modality: BookingModality | string): string {
  switch (modality) {
    case 'online':
      return 'Consulta Online (Videochamada)';
    case 'presencial':
      return 'Consulta Presencial (Dourados-MS)';
    case 'a_definir':
      return 'Formato a ser avaliado pela Dra. Laís';
    default:
      return 'Consulta Médica';
  }
}

export function formatReasonLabel(reason: string): string {
  const labels: Record<string, string> = {
    emagrecimento: 'Emagrecimento com saúde',
    hormonal_menopausa: 'Saúde hormonal e menopausa',
    checkup_exames: 'Check-up e exames',
    medicamentos_suplementos: 'Medicamentos e suplementos',
    clinica_geral: 'Clínica geral',
    retorno: 'Retorno de acompanhamento',
    outro: 'Avaliação clínica individual',
  };
  return labels[reason] ?? 'Avaliação clínica';
}

export function formatStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    solicitada: 'Aguardando confirmação',
    confirmada: 'Confirmada',
    realizada: 'Realizada',
    cancelada: 'Cancelada',
    faltou: 'Não compareceu',
    remarcada: 'Remarcada',
  };
  return labels[status] ?? status;
}

export function getCrmFooterText(settings?: Pick<ClinicSettings, 'crm_uf' | 'crm_numero'> | null): string {
  if (!settings?.crm_numero || !settings.crm_numero.trim()) {
    return 'CRM-MS em emissão';
  }
  return `CRM-${settings.crm_uf || 'MS'} ${settings.crm_numero.trim()}`;
}

export function sanitizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function buildManageAppointmentUrl(manageToken: string): string {
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : (import.meta.env.VITE_APP_URL as string) || 'https://dra-laisjokacia.gestaoestronda.com.br';
  return `${origin}/consulta/${manageToken}`;
}

/**
 * Renderiza um template editável substituindo apenas variáveis administrativas seguras.
 * Nunca injeta anamnese, diagnóstico, exames ou prontuário.
 */
export function renderSafeMessageTemplate(
  templateBody: string,
  context: {
    patientName: string;
    startsAtUtc: string;
    modality: BookingModality;
    manageToken: string;
    videoLink?: string | null;
  }
): string {
  const firstName = context.patientName.trim().split(/\s+/)[0] || context.patientName;
  const dateStr = formatInClinicTz(context.startsAtUtc, 'dd/MM/yyyy');
  const timeStr = formatInClinicTz(context.startsAtUtc, 'HH:mm');
  const manageUrl = buildManageAppointmentUrl(context.manageToken);

  return templateBody
    .replace(/\{\{nome\}\}/g, firstName)
    .replace(/\{\{nome_completo\}\}/g, context.patientName)
    .replace(/\{\{data\}\}/g, dateStr)
    .replace(/\{\{hora\}\}/g, timeStr)
    .replace(/\{\{modalidade\}\}/g, formatModalityLabel(context.modality))
    .replace(/\{\{link_gerenciar\}\}/g, manageUrl)
    .replace(/\{\{link_video\}\}/g, context.videoLink || 'será enviado antes do atendimento');
}

/**
 * Interface desacoplada para provedores de WhatsApp:
 * - Versão 1: `WaMeLinkProvider` (abre `https://wa.me/...` sem custo de API)
 * - Futuro: `WhatsAppCloudApiProvider` (Meta Cloud API / Z-API via Edge Function)
 */
export interface WhatsAppDispatchAdapter {
  readonly mode: 'wa_me_link' | 'official_api';
  buildDirectLink(recipientPhone: string, message: string): string;
}

export const whatsAppAdapter: WhatsAppDispatchAdapter = {
  mode: 'wa_me_link',
  buildDirectLink(recipientPhone: string, message: string): string {
    const clean = sanitizePhoneDigits(recipientPhone);
    return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
  },
};

export function buildClinicWhatsAppLink(clinicWhatsapp: string, message: string): string {
  return whatsAppAdapter.buildDirectLink(clinicWhatsapp, message);
}

export function buildPatientNotificationWhatsAppUrl(params: {
  patient: Pick<Patient, 'full_name' | 'whatsapp'>;
  appointment: Pick<Appointment, 'starts_at' | 'modality' | 'manage_token' | 'video_link'>;
  template?: Pick<MessageTemplate, 'body'> | null;
  fallbackText?: string;
}): string {
  const body = params.template
    ? renderSafeMessageTemplate(params.template.body, {
        patientName: params.patient.full_name,
        startsAtUtc: params.appointment.starts_at,
        modality: params.appointment.modality,
        manageToken: params.appointment.manage_token,
        videoLink: params.appointment.video_link,
      })
    : params.fallbackText ||
      `Olá, ${params.patient.full_name.split(' ')[0]}! Aqui é do consultório da Dra. Laís Jokácia. Sua consulta está agendada para ${formatInClinicTz(params.appointment.starts_at, "dd/MM/yyyy 'às' HH:mm")} (horário MS). Detalhes: ${buildManageAppointmentUrl(params.appointment.manage_token)}`;

  return whatsAppAdapter.buildDirectLink(params.patient.whatsapp, body);
}

/**
 * Cálculo automático de IMC = peso (kg) / altura (m)^2
 */
export function calculateBmi(weightKg?: number | null, heightCm?: number | null): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  return Number((weightKg / (heightM * heightM)).toFixed(2));
}

export function classifyBmi(bmi: number | null): string {
  if (bmi === null) return 'Informe peso e altura';
  if (bmi < 18.5) return 'Baixo peso';
  if (bmi < 25) return 'Eutrofia';
  if (bmi < 30) return 'Sobrepeso';
  if (bmi < 35) return 'Obesidade grau I';
  if (bmi < 40) return 'Obesidade grau II';
  return 'Obesidade grau III';
}
