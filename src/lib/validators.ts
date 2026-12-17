// ============================================================================
// Validação Zod (Cliente + Servidor/Repositório) — Dra. Laís Jokácia
// ============================================================================

import { z } from 'zod';

const brazilPhoneRegex = /^\+?[\d\s()-]{10,20}$/;

export const waitlistSubmissionSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(3, 'Informe seu nome completo (mínimo de 3 caracteres).')
    .max(120, 'Nome muito longo.'),
  whatsapp: z
    .string()
    .trim()
    .regex(brazilPhoneRegex, 'Informe um número de WhatsApp válido com DDD (ex.: 67 99999-9999).'),
  email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .optional()
    .or(z.literal('')),
  seeking_care: z
    .string()
    .trim()
    .min(3, 'Conte brevemente o que você busca cuidar.')
    .max(240, 'Use até 240 caracteres (sem incluir dados clínicos sensíveis detalhados).'),
  consent_accepted: z.literal(true, {
    errorMap: () => ({
      message: 'É necessário concordar com a Política de Privacidade (LGPD) para prosseguir.',
    }),
  }),
});

export type WaitlistSubmissionInput = z.infer<typeof waitlistSubmissionSchema>;

export const publicBookingSchema = z.object({
  modality: z.enum(['online', 'presencial', 'a_definir'], {
    required_error: 'Escolha o formato de atendimento.',
  }),
  reason_category: z.enum(
    [
      'emagrecimento',
      'hormonal_menopausa',
      'checkup_exames',
      'medicamentos_suplementos',
      'outro',
    ],
    { required_error: 'Selecione o motivo principal da consulta.' }
  ),
  reason_notes: z
    .string()
    .trim()
    .max(200, 'Resuma em até 200 caracteres (os detalhes clínicos serão conversados em consulta).')
    .optional()
    .or(z.literal('')),
  starts_at: z.string().datetime({ message: 'Selecione um dia e horário válidos.' }),
  full_name: z
    .string()
    .trim()
    .min(3, 'Informe seu nome completo.')
    .max(120, 'Nome muito longo.'),
  whatsapp: z
    .string()
    .trim()
    .regex(brazilPhoneRegex, 'Informe um WhatsApp válido com DDD (ex.: 67 99999-9999).'),
  email: z.string().trim().email('Informe um e-mail válido para receber a confirmação e o link.'),
  birth_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe sua data de nascimento válida.'),
  consent_accepted: z.literal(true, {
    errorMap: () => ({
      message: 'Para solicitar o agendamento, confirme o consentimento de privacidade (LGPD).',
    }),
  }),
});

export type PublicBookingInput = z.infer<typeof publicBookingSchema>;

export const clinicSettingsUpdateSchema = z
  .object({
    doctor_name: z.string().trim().min(3),
    doctor_title: z.string().trim().min(3),
    city_state: z.string().trim().min(3),
    clinic_address: z.string().trim().min(3),
    whatsapp_number: z.string().trim().min(10),
    contact_email: z.string().trim().email(),
    crm_uf: z.string().trim().length(2),
    crm_numero: z.string().trim().nullable(),
    agenda_aberta: z.boolean(),
    modo_confirmacao: z.enum(['aprovacao', 'confirmacao_automatica']),
    min_advance_hours: z.coerce.number().int().min(0).max(168),
    max_horizon_days: z.coerce.number().int().min(1).max(365),
    daily_limit: z.coerce.number().int().min(1).max(50),
    buffer_minutes: z.coerce.number().int().min(0).max(120),
    cancellation_deadline_hours: z.coerce.number().int().min(0).max(168),
    presencial_return_days: z.coerce.number().int().min(1).max(60),
    cancellation_policy_text: z.string().trim().min(10),
    consent_text: z.string().trim().min(20),
  })
  .refine(
    (data) => !data.agenda_aberta || (data.crm_numero !== null && data.crm_numero.trim().length > 0),
    {
      message: 'Para abrir a agenda pública, preencha primeiro o número do CRM-MS.',
      path: ['agenda_aberta'],
    }
  );
