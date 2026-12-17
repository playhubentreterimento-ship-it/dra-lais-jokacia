// ============================================================================
// Página Pública `/agendar` — Mobile-first, Dark Noir + Champagne Gold
// Comportamento dinâmico obrigatório:
//   - Se `agenda_aberta = false`: NÃO mostra horários; exibe Lista de Espera oficial
//     com consentimento LGPD, gravação no banco e botão opcional de WhatsApp.
//   - Se `agenda_aberta = true`: exibe o Wizard fluido em 4 passos:
//       1) Tipo de atendimento (Online, Presencial ou Avaliar formato) + resumo dos dias/turnos
//       2) Motivo da consulta (opções + campo livre curto, sem dados clínicos detalhados)
//       3) Data e horário (calendário mensal + lista de slots em America/Campo_Grande + reserva 10 min)
//       4) Seus dados + consentimento LGPD + resumo + confirmação animada + WhatsApp + link gerenciar
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Video,
  MapPin,
  Sparkles,
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { PublicShell } from '../../components/public/PublicShell';
import { StarOrnament } from '../../components/StarOrnament';
import { Skeleton, useToast } from '../../components/ui/primitives';
import { Link, useRouter } from '../../lib/router';
import { clinicApi } from '../../lib/clinicApi';
import {
  CLINIC_TIMEZONE_LABEL,
  addCalendarDays,
  formatInClinicTz,
  getClinicDateString,
  getClinicDayOfWeek,
} from '../../lib/timezone';
import {
  buildClinicWhatsAppLink,
  buildManageAppointmentUrl,
  formatModalityLabel,
  formatReasonLabel,
  getCrmFooterText,
} from '../../lib/messaging';
import {
  waitlistSubmissionSchema,
  type WaitlistSubmissionInput,
} from '../../lib/validators';
import type {
  AppointmentStatus,
  AvailabilityRule,
  AvailableSlot,
  BookingModality,
  ClinicSettings,
} from '../../types/domain';

const DAY_NAMES_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const REASON_OPTIONS = [
  {
    id: 'emagrecimento' as const,
    title: 'Emagrecimento com saúde',
    subtitle: 'Metabolismo, saciedade, rotina alimentar e acompanhamento próximo.',
  },
  {
    id: 'hormonal_menopausa' as const,
    title: 'Saúde hormonal e menopausa',
    subtitle: 'Oscilações de energia, calorões, sono, humor e transição hormonal.',
  },
  {
    id: 'checkup_exames' as const,
    title: 'Check-up e exames',
    subtitle: 'Investigação preventiva, cansaço persistente e leitura integrada de exames.',
  },
  {
    id: 'medicamentos_suplementos' as const,
    title: 'Medicamentos e suplementos',
    subtitle: 'Revisão de uso contínuo, depleção de nutrientes e organização de horários.',
  },
  {
    id: 'outro' as const,
    title: 'Outro motivo em Clínica Geral',
    subtitle: 'Queixas gerais, segunda opinião ou acompanhamento clínico individual.',
  },
];

function summarizeScheduleForModality(
  rules: AvailabilityRule[],
  modality: 'online' | 'presencial' | 'a_definir'
): string {
  const matching = rules.filter(
    (r) =>
      r.is_active &&
      (modality === 'a_definir' || r.modality === 'ambos' || r.modality === modality)
  );
  if (matching.length === 0) return 'Horários sob consulta na agenda';

  const byDay = new Map<number, string[]>();
  for (const r of matching) {
    const arr = byDay.get(r.day_of_week) ?? [];
    arr.push(`${r.start_time.slice(0, 5)}–${r.end_time.slice(0, 5)}`);
    byDay.set(r.day_of_week, arr);
  }

  return Array.from(byDay.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(0, 4)
    .map(([dow, times]) => `${DAY_NAMES_SHORT[dow]} (${times.join(', ')})`)
    .join(' · ');
}

function getBookingSessionToken(): string {
  if (typeof window === 'undefined') return 'srv-session';
  const existing = window.sessionStorage.getItem('dra_lais_hold_session');
  if (existing) return existing;
  const fresh = 'sess-' + Math.random().toString(36).slice(2, 12);
  window.sessionStorage.setItem('dra_lais_hold_session', fresh);
  return fresh;
}

// ----------------------------------------------------------------------------
// SUBCOMPONENTE: LISTA DE ESPERA (Exibido quando `agenda_aberta = false`)
// ----------------------------------------------------------------------------
const WaitlistClosedView: React.FC<{ settings: ClinicSettings }> = ({ settings }) => {
  const { toast } = useToast();
  const [submittedEntry, setSubmittedEntry] = useState<WaitlistSubmissionInput | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WaitlistSubmissionInput>({
    resolver: zodResolver(waitlistSubmissionSchema),
    defaultValues: {
      full_name: '',
      whatsapp: '',
      email: '',
      seeking_care: '',
      consent_accepted: undefined as unknown as true,
    },
  });

  const onSubmit = async (values: WaitlistSubmissionInput) => {
    try {
      await clinicApi.submitWaitlist(values);
      setSubmittedEntry(values);
      toast({
        title: 'Inscrição confirmada na lista de espera',
        description: 'Avisaremos você em primeira mão assim que a agenda abrir.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível concluir',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-noir-elevated/85 px-4 py-1.5">
          <StarOrnament size={12} className="text-gold-light" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">
            Lista de Espera Oficial · Pré-Lançamento
          </span>
        </div>

        <h1 className="mt-5 font-serif text-4xl sm:text-6xl leading-[1.06] text-ink-light">
          As consultas abrem em{' '}
          <span className="font-script text-[1.18em] text-gold-gradient">breve.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-ink-mutedDark">
          O registro {getCrmFooterText(settings)} encontra-se em etapa final de emissão. Deixe seu
          contato abaixo para receber prioridade de escolha de horários presenciais em Dourados-MS
          e online assim que a agenda abrir.
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mt-8 rounded-[28px] border border-gold/25 bg-noir-elevated/90 p-6 sm:p-9 shadow-[0_30px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        {submittedEntry ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold-light">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-serif text-3xl text-ink-light">
              Seu nome já está na lista prioritária.
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-mutedDark">
              Obrigada, <strong className="text-ink-light">{submittedEntry.full_name}</strong>. Nossa
              equipe entrará em contato pelo WhatsApp assim que os agendamentos forem liberados.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={buildClinicWhatsAppLink(
                  settings.whatsapp_number,
                  `Olá, Dra. Laís! Acabei de me cadastrar na lista de espera do site.\nNome: ${submittedEntry.full_name}\nO que busco cuidar: ${submittedEntry.seeking_care}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-gold-shimmer px-7 py-3.5 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enviar mensagem no WhatsApp</span>
              </a>
              <Link
                to="/"
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-full border border-gold/30 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-gold-light hover:bg-gold/10"
              >
                Voltar para o site
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="wl-full-name"
                  className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
                >
                  Nome completo *
                </label>
                <input
                  id="wl-full-name"
                  type="text"
                  {...register('full_name')}
                  placeholder="Como prefere ser chamada(o)?"
                  className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                />
                {errors.full_name && (
                  <p className="mt-1.5 text-xs text-rose-soft">{errors.full_name.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="wl-whatsapp"
                  className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
                >
                  WhatsApp com DDD *
                </label>
                <input
                  id="wl-whatsapp"
                  type="tel"
                  {...register('whatsapp')}
                  placeholder="(67) 99999-9999"
                  className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                />
                {errors.whatsapp && (
                  <p className="mt-1.5 text-xs text-rose-soft">{errors.whatsapp.message}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="wl-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
              >
                E-mail (opcional)
              </label>
              <input
                id="wl-email"
                type="email"
                {...register('email')}
                placeholder="seuemail@exemplo.com.br"
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1.5 text-xs text-rose-soft">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="wl-seeking"
                className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light mb-2"
              >
                O que você busca cuidar? *
              </label>
              <textarea
                id="wl-seeking"
                rows={2}
                {...register('seeking_care')}
                placeholder="Ex.: check-up e exames, menopausa, emagrecimento com saúde, revisão de suplementos..."
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none resize-none"
              />
              {errors.seeking_care && (
                <p className="mt-1.5 text-xs text-rose-soft">{errors.seeking_care.message}</p>
              )}
            </div>

            <div className="rounded-2xl border border-gold/15 bg-noir/60 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('consent_accepted')}
                  className="mt-1 h-4 w-4 accent-[#D4B98A] rounded"
                />
                <span className="text-xs leading-relaxed text-ink-mutedDark">
                  Concordo em compartilhar meus dados de contato para receber o aviso de abertura da
                  agenda da Dra. Laís Jokácia, conforme a{' '}
                  <Link to="/privacidade" className="text-gold-light underline">
                    Política de Privacidade (LGPD)
                  </Link>
                  .
                </span>
              </label>
              {errors.consent_accepted && (
                <p className="mt-1.5 text-xs text-rose-soft">{errors.consent_accepted.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-full bg-gold-shimmer px-7 py-3.5 text-xs sm:text-[13px] font-semibold uppercase tracking-cta text-noir shadow-gold-glow hover:shadow-gold-glow-strong transition-all disabled:opacity-60"
            >
              <span>{isSubmitting ? 'Salvando...' : 'Entrar na lista de espera'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
};

// ----------------------------------------------------------------------------
// PÁGINA PRINCIPAL `/agendar`
// ----------------------------------------------------------------------------
export const PublicBookingPage: React.FC = () => {
  const { search } = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const sessionToken = useMemo(() => getBookingSessionToken(), []);

  const { data: bundle, isLoading } = useQuery({
    queryKey: ['public-availability-bundle'],
    queryFn: () => clinicApi.getAvailabilityBundle(),
  });

  // Pré-seleção de motivo vindo de card da landing (?motivo=emagrecimento)
  const initialReason = useMemo(() => {
    const params = new URLSearchParams(search);
    const m = params.get('motivo');
    if (m === 'hormonal') return 'hormonal_menopausa';
    if (m === 'checkup') return 'checkup_exames';
    if (m === 'medicamentos') return 'medicamentos_suplementos';
    if (m === 'emagrecimento') return 'emagrecimento';
    return 'emagrecimento';
  }, [search]);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [modality, setModality] = useState<BookingModality>('online');
  const [reasonCategory, setReasonCategory] = useState<
    'emagrecimento' | 'hormonal_menopausa' | 'checkup_exames' | 'medicamentos_suplementos' | 'outro'
  >(initialReason);
  const [reasonNotes, setReasonNotes] = useState('');

  const todayClinic = getClinicDateString();
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const [y, m] = todayClinic.split('-').map(Number);
    return { year: y, month: m }; // 1..12
  });

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(0);

  // Campos do passo 4
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [completedBooking, setCompletedBooking] = useState<{
    booking_code: string;
    manage_token: string;
    status: AppointmentStatus;
    modality: BookingModality;
    starts_at: string;
    ends_at: string;
    patient_name: string;
  } | null>(null);

  // Calcula intervalo do mês visível para buscar slots disponíveis
  const monthStart = `${visibleMonth.year}-${String(visibleMonth.month).padStart(2, '0')}-01`;
  const lastDayOfMonth = new Date(Date.UTC(visibleMonth.year, visibleMonth.month, 0)).getUTCDate();
  const monthEnd = `${visibleMonth.year}-${String(visibleMonth.month).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;

  const { data: monthSlots = [], isFetching: loadingSlots } = useQuery({
    queryKey: ['public-slots', monthStart, monthEnd, modality, sessionToken, bundle?.settings.agenda_aberta],
    queryFn: () =>
      clinicApi.getAvailableSlots({
        startDate: monthStart,
        endDate: monthEnd,
        modality,
        sessionToken,
      }),
    enabled: Boolean(bundle?.settings.agenda_aberta),
  });

  const slotsByDate = useMemo(() => {
    const map = new Map<string, AvailableSlot[]>();
    for (const s of monthSlots) {
      const list = map.get(s.local_date) ?? [];
      list.push(s);
      map.set(s.local_date, list);
    }
    return map;
  }, [monthSlots]);

  // Seleciona automaticamente o primeiro dia com vagas no mês
  useEffect(() => {
    if (!selectedDate || !slotsByDate.has(selectedDate)) {
      const firstAvailable = monthSlots[0]?.local_date || '';
      if (firstAvailable) setSelectedDate(firstAvailable);
    }
  }, [monthSlots, selectedDate, slotsByDate]);

  // Contador regressivo da reserva temporária de 10 minutos
  useEffect(() => {
    if (!holdExpiresAt) {
      setHoldSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000));
      setHoldSecondsLeft(diff);
      if (diff === 0) {
        setHoldExpiresAt(null);
        setSelectedSlot(null);
        toast({
          variant: 'info',
          title: 'Reserva temporária expirada',
          description: 'Os 10 minutos da reserva encerraram. Selecione o horário novamente.',
        });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [holdExpiresAt, toast]);

  // Libera reserva se o visitante sair da página sem concluir
  useEffect(() => {
    return () => {
      if (!completedBooking) {
        clinicApi.releaseSlotHold(sessionToken).catch(() => undefined);
      }
    };
  }, [completedBooking, sessionToken]);

  const handleSelectSlotAndHold = async (slot: AvailableSlot) => {
    try {
      const hold = await clinicApi.holdSlot({
        sessionToken,
        startsAt: slot.starts_at,
        endsAt: slot.ends_at,
        modality,
      });
      setSelectedSlot(slot);
      setHoldExpiresAt(hold.expires_at);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Horário indisponível',
        description: err instanceof Error ? err.message : 'Escolha outro horário.',
      });
      queryClient.invalidateQueries({ queryKey: ['public-slots'] });
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedSlot) {
      setFormError('Selecione um dia e horário no passo anterior.');
      return;
    }

    setSubmittingBooking(true);
    try {
      const result = await clinicApi.createPublicBooking(
        {
          modality,
          reason_category: reasonCategory,
          reason_notes: reasonNotes,
          starts_at: selectedSlot.starts_at,
          full_name: fullName,
          whatsapp,
          email,
          birth_date: birthDate,
          consent_accepted: consentAccepted as true,
        },
        { sessionToken }
      );

      setHoldExpiresAt(null);
      setCompletedBooking({
        ...result,
        patient_name: fullName.trim(),
      });
      queryClient.invalidateQueries({ queryKey: ['public-slots'] });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao processar agendamento.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  if (isLoading || !bundle) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-10 w-64 mx-auto bg-gold/10" />
          <Skeleton className="h-[420px] w-full rounded-3xl bg-noir-elevated" />
        </div>
      </PublicShell>
    );
  }

  // MODO DE LANÇAMENTO OBRIGATÓRIO: agenda_aberta = false -> só Lista de Espera
  if (!bundle.settings.agenda_aberta) {
    return (
      <PublicShell>
        <WaitlistClosedView settings={bundle.settings} />
      </PublicShell>
    );
  }

  // TELA DE SUCESSO ANIMADA APÓS SOLICITAÇÃO / CONFIRMAÇÃO
  if (completedBooking) {
    const manageUrl = buildManageAppointmentUrl(completedBooking.manage_token);
    const formattedDate = formatInClinicTz(completedBooking.starts_at, "EEEE, dd 'de' MMMM 'de' yyyy");
    const formattedTime = formatInClinicTz(completedBooking.starts_at, 'HH:mm');
    const isAutoConfirmed = completedBooking.status === 'confirmada';

    const waMsg = [
      `Olá, Dra. Laís! Acabei de enviar minha solicitação de consulta pelo site.`,
      `Código: #${completedBooking.booking_code}`,
      `Nome: ${completedBooking.patient_name}`,
      `Data e horário: ${formatInClinicTz(completedBooking.starts_at, "dd/MM/yyyy 'às' HH:mm")} (fuso MS)`,
      `Formato: ${formatModalityLabel(completedBooking.modality)}`,
    ].join('\n');

    return (
      <PublicShell>
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-2xl rounded-[32px] border border-gold/30 bg-noir-elevated/95 p-6 sm:p-10 shadow-[0_30px_90px_rgba(0,0,0,0.75)] text-center"
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 220 }}
            className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-gold/45 bg-gold/15 text-gold-light shadow-gold-glow"
          >
            <CheckCircle2 className="h-10 w-10" />
          </motion.div>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
            Código #{completedBooking.booking_code} · E-mail de confirmação enviado
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-5xl text-ink-light">
            {isAutoConfirmed ? 'Sua consulta está confirmada.' : 'Solicitação recebida com carinho.'}
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ink-mutedDark">
            {isAutoConfirmed
              ? 'Enviamos os detalhes e o link de gerenciamento para o seu e-mail.'
              : 'A Dra. Laís avaliará sua solicitação e confirmará o horário e o formato ideal em breve. Enviamos o resumo para o seu e-mail.'}
          </p>

          {/* Resumo Elegante */}
          <div className="mt-7 rounded-2xl border border-gold/20 bg-noir/80 p-5 text-left space-y-2.5 text-sm">
            <div className="flex flex-wrap justify-between gap-2 border-b border-gold/10 pb-2.5">
              <span className="text-ink-mutedDark">Paciente</span>
              <span className="font-medium text-ink-light">{completedBooking.patient_name}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-b border-gold/10 pb-2.5">
              <span className="text-ink-mutedDark">Formato</span>
              <span className="font-medium text-gold-light">
                {formatModalityLabel(completedBooking.modality)}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-b border-gold/10 pb-2.5">
              <span className="text-ink-mutedDark">Data</span>
              <span className="font-medium text-ink-light capitalize">{formattedDate}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-ink-mutedDark">Horário</span>
              <span className="font-medium text-ink-light">
                {formattedTime} · <span className="text-xs text-gold/85">Campo Grande / Dourados-MS</span>
              </span>
            </div>
          </div>

          {/* Botão WhatsApp com mensagem pronta + Link de Gerenciamento */}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <a
              href={buildClinicWhatsAppLink(bundle.settings.whatsapp_number, waMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-7 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Avisar no WhatsApp</span>
            </a>

            <Link
              to={`/consulta/${completedBooking.manage_token}`}
              className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border border-gold/35 px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-gold-light hover:bg-gold/10"
            >
              <span>Gerenciar minha consulta</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-mutedDark">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(manageUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold/15 bg-noir/70 px-3 py-1.5 hover:border-gold/40 text-gold-light"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLink ? 'Link copiado!' : 'Copiar link direto da consulta'}</span>
            </button>
          </div>
        </motion.div>
      </PublicShell>
    );
  }

  // Grade do calendário mensal (Passo 3)
  const firstDayDow = getClinicDayOfWeek(monthStart);
  const calendarCells: Array<string | null> = [];
  for (let i = 0; i < firstDayDow; i++) calendarCells.push(null);
  for (let d = 1; d <= lastDayOfMonth; d++) {
    calendarCells.push(
      `${visibleMonth.year}-${String(visibleMonth.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    );
  }

  const daySlots = selectedDate ? slotsByDate.get(selectedDate) ?? [] : [];

  const goPrevMonth = () => {
    setVisibleMonth((prev) =>
      prev.month === 1 ? { year: prev.year - 1, month: 12 } : { year: prev.year, month: prev.month - 1 }
    );
  };
  const goNextMonth = () => {
    setVisibleMonth((prev) =>
      prev.month === 12 ? { year: prev.year + 1, month: 1 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl">
        {/* Cabeçalho e Barra de Progresso */}
        <div className="text-center mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
            Agendamento Individualizado · Dourados-MS & Online
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-5xl text-ink-light">
            Agende sua <span className="font-script text-[1.16em] text-gold-gradient">consulta</span>
          </h1>
        </div>

        {/* Stepper com barra de progresso */}
        <div className="mb-7">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.15em] text-ink-mutedDark mb-2.5">
            {[
              { n: 1, label: '1. Formato' },
              { n: 2, label: '2. Motivo' },
              { n: 3, label: '3. Data e Hora' },
              { n: 4, label: '4. Seus Dados' },
            ].map((s) => (
              <span
                key={s.n}
                className={
                  step === s.n
                    ? 'text-gold-light font-semibold'
                    : step > s.n
                      ? 'text-gold/75'
                      : 'text-ink-mutedDark/55'
                }
              >
                {s.label}
              </span>
            ))}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-noir-elevated border border-gold/15">
            <motion.div
              className="h-full bg-brand-gold"
              initial={false}
              animate={{ width: `${(step / 4) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>

          {holdExpiresAt && holdSecondsLeft > 0 && (
            <div className="mt-3 flex items-center justify-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-4 py-1 text-xs text-gold-light">
              <Clock className="h-3.5 w-3.5 text-gold" />
              <span>
                Horário reservado para você por{' '}
                <strong>
                  {String(Math.floor(holdSecondsLeft / 60)).padStart(2, '0')}:
                  {String(holdSecondsLeft % 60).padStart(2, '0')}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* Corpo do Wizard */}
        <div className="rounded-[28px] border border-gold/25 bg-noir-elevated/90 p-5 sm:p-9 shadow-[0_28px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl">
          <AnimatePresence mode="wait">
            {/* PASSO 1: TIPO DE ATENDIMENTO */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-ink-light">
                    Como você prefere ser atendida(o)?
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-ink-mutedDark">
                    O modelo da Dra. Laís é híbrido e cuidadoso. Veja os dias habituais de cada formato:
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3.5 pt-2">
                  {[
                    {
                      id: 'online' as const,
                      icon: Video,
                      title: 'Consulta Online',
                      desc: 'Por videochamada individual, com a mesma escuta sem pressa e emissão digital de pedidos e receitas quando indicados.',
                      schedule: summarizeScheduleForModality(bundle.rules, 'online'),
                    },
                    {
                      id: 'presencial' as const,
                      icon: MapPin,
                      title: 'Consulta Presencial (Dourados-MS)',
                      desc: 'No consultório em Dourados-MS, unindo anamnese detalhada e exame físico presencial (inclui retorno em até 15 dias).',
                      schedule: summarizeScheduleForModality(bundle.rules, 'presencial'),
                    },
                    {
                      id: 'a_definir' as const,
                      icon: Sparkles,
                      title: 'Prefiro que a Dra. Laís avalie o melhor formato',
                      desc: 'Você escolhe um horário disponível e a Dra. Laís orienta na confirmação se o seu caso pede encontro presencial ou online.',
                      schedule: summarizeScheduleForModality(bundle.rules, 'a_definir'),
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = modality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setModality(opt.id);
                          setSelectedSlot(null);
                        }}
                        className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition-all ${
                          active
                            ? 'border-gold bg-gold/10 shadow-gold-glow'
                            : 'border-gold/15 bg-noir/65 hover:border-gold/40'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                              active
                                ? 'border-gold bg-gold text-noir'
                                : 'border-gold/25 bg-noir-elevated text-gold-light'
                            }`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-serif text-xl font-medium text-ink-light">
                                {opt.title}
                              </span>
                              <span
                                className={`h-4 w-4 shrink-0 rounded-full border flex items-center justify-center ${
                                  active ? 'border-gold bg-gold' : 'border-gold/35'
                                }`}
                              >
                                {active && <span className="h-1.5 w-1.5 rounded-full bg-noir" />}
                              </span>
                            </div>
                            <p className="mt-1 text-xs sm:text-sm text-ink-mutedDark leading-relaxed">
                              {opt.desc}
                            </p>
                            <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-gold/20 bg-noir/80 px-3 py-1 text-[11px] text-gold-light">
                              <CalendarIcon className="h-3 w-3 text-gold" />
                              <span>Dias habituais: {opt.schedule}</span>
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-8 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
                  >
                    <span>Continuar</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* PASSO 2: MOTIVO DA CONSULTA */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-ink-light">
                    Qual o foco principal da sua consulta?
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-ink-mutedDark">
                    Selecione o tema geral para prepararmos o tempo ideal. Não é necessário informar dados clínicos detalhados aqui.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {REASON_OPTIONS.map((item) => {
                    const active = reasonCategory === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setReasonCategory(item.id)}
                        className={`text-left rounded-2xl border p-4 transition-all ${
                          active
                            ? 'border-gold bg-gold/10'
                            : 'border-gold/15 bg-noir/65 hover:border-gold/40'
                        }`}
                      >
                        <p className="font-serif text-lg font-medium text-ink-light">{item.title}</p>
                        <p className="mt-1 text-xs text-ink-mutedDark leading-relaxed">
                          {item.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <label
                    htmlFor="booking-reason-notes"
                    className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                  >
                    Observação breve (opcional · até 200 caracteres)
                  </label>
                  <input
                    id="booking-reason-notes"
                    type="text"
                    maxLength={200}
                    value={reasonNotes}
                    onChange={(e) => setReasonNotes(e.target.value)}
                    placeholder="Ex.: gostaria de revisar exames recentes e conversar sobre cansaço."
                    className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="pt-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-gold/25 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-ink-mutedDark hover:text-ink-light"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-8 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
                  >
                    <span>Escolher dia e horário</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* PASSO 3: DATA E HORÁRIO (Fuso explícito America/Campo_Grande) */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl text-ink-light">
                      Escolha o melhor dia e horário
                    </h2>
                    <p className="mt-0.5 text-xs text-gold-light flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-gold" />
                      <span>{CLINIC_TIMEZONE_LABEL}</span>
                    </p>
                  </div>
                  <span className="self-start sm:self-auto rounded-full border border-gold/25 bg-noir px-3 py-1 text-[11px] text-ink-mutedDark">
                    {formatModalityLabel(modality)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  {/* Calendário Mensal */}
                  <div className="md:col-span-7 rounded-2xl border border-gold/20 bg-noir/75 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <button
                        type="button"
                        onClick={goPrevMonth}
                        aria-label="Mês anterior"
                        className="rounded-lg border border-gold/20 p-1.5 text-gold-light hover:bg-gold/10"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="font-serif text-lg font-medium text-ink-light">
                        {MONTH_NAMES[visibleMonth.month - 1]} {visibleMonth.year}
                      </span>
                      <button
                        type="button"
                        onClick={goNextMonth}
                        aria-label="Próximo mês"
                        className="rounded-lg border border-gold/20 p-1.5 text-gold-light hover:bg-gold/10"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-gold/75 mb-1.5">
                      {DAY_NAMES_SHORT.map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                      {calendarCells.map((dateStr, idx) => {
                        if (!dateStr) {
                          return <span key={`empty-${idx}`} className="h-10" />;
                        }
                        const dayNum = Number(dateStr.slice(8, 10));
                        const hasSlots = (slotsByDate.get(dateStr)?.length ?? 0) > 0;
                        const isSelected = selectedDate === dateStr;
                        const isPast = dateStr < todayClinic;

                        return (
                          <button
                            key={dateStr}
                            type="button"
                            disabled={!hasSlots || isPast}
                            onClick={() => setSelectedDate(dateStr)}
                            className={`relative h-10 rounded-xl text-xs font-medium transition-all flex flex-col items-center justify-center ${
                              isSelected
                                ? 'bg-brand-gold text-noir font-bold shadow-gold-glow'
                                : hasSlots
                                  ? 'border border-gold/35 bg-gold/10 text-ink-light hover:border-gold-light'
                                  : 'text-ink-mutedDark/30 cursor-not-allowed'
                            }`}
                          >
                            <span>{dayNum}</span>
                            {hasSlots && !isSelected && (
                              <span className="mt-0.5 h-1 w-1 rounded-full bg-gold" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center gap-4 text-[11px] text-ink-mutedDark">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-gold" /> Dias com horários livres
                      </span>
                    </div>
                  </div>

                  {/* Lista de Horários do Dia */}
                  <div className="md:col-span-5 rounded-2xl border border-gold/20 bg-noir/75 p-4 flex flex-col">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">
                      {selectedDate
                        ? `Horários em ${selectedDate.split('-').reverse().join('/')}`
                        : 'Selecione um dia'}
                    </p>
                    <p className="text-[11px] text-ink-mutedDark mt-0.5">
                      Fuso MS (Campo Grande / Dourados)
                    </p>

                    {loadingSlots ? (
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {[1, 2, 3, 4].map((n) => (
                          <Skeleton key={n} className="h-10 bg-gold/10" />
                        ))}
                      </div>
                    ) : daySlots.length === 0 ? (
                      <div className="my-auto py-8 text-center text-xs text-ink-mutedDark">
                        Nenhum horário livre neste dia para o formato escolhido. Selecione outro dia destacado em dourado ou avance o mês.
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-2 gap-2 max-h-[250px] overflow-y-auto pr-1">
                        {daySlots.map((slot) => {
                          const isChosen = selectedSlot?.starts_at === slot.starts_at;
                          return (
                            <button
                              key={slot.starts_at}
                              type="button"
                              onClick={() => handleSelectSlotAndHold(slot)}
                              className={`h-11 rounded-xl border text-sm font-semibold transition-all ${
                                isChosen
                                  ? 'border-gold bg-brand-gold text-noir shadow-gold-glow'
                                  : 'border-gold/25 bg-noir-elevated text-ink-light hover:border-gold-light'
                              }`}
                            >
                              {slot.local_time}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full sm:w-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-gold/25 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-ink-mutedDark hover:text-ink-light"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedSlot}
                    onClick={() => setStep(4)}
                    className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-7 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow whitespace-nowrap disabled:opacity-40"
                  >
                    <span>
                      {selectedSlot ? `Continuar (${selectedSlot.local_time})` : 'Selecione um horário'}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* PASSO 4: SEUS DADOS, LGPD E RESUMO */}
            {step === 4 && (
              <motion.form
                key="step-4"
                onSubmit={handleConfirmBooking}
                noValidate
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-ink-light">
                    Seus dados para confirmação
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-ink-mutedDark">
                    Revise o resumo abaixo e preencha seus contatos para receber o link da consulta.
                  </p>
                </div>

                {/* Resumo antes de confirmar */}
                {selectedSlot && (
                  <div className="rounded-2xl border border-gold/25 bg-noir/80 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-gold">
                        Resumo da solicitação
                      </p>
                      <p className="mt-0.5 font-medium text-ink-light">
                        {formatModalityLabel(modality)} · {formatReasonLabel(reasonCategory)}
                      </p>
                      <p className="text-gold-light">
                        {formatInClinicTz(selectedSlot.starts_at, "dd/MM/yyyy 'às' HH:mm")} (fuso Campo Grande / Dourados-MS)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs underline text-gold-light hover:text-gold"
                    >
                      Trocar horário
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="bk-name"
                      className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                    >
                      Nome completo *
                    </label>
                    <input
                      id="bk-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Seu nome completo"
                      className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bk-whatsapp"
                      className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                    >
                      WhatsApp com DDD *
                    </label>
                    <input
                      id="bk-whatsapp"
                      type="tel"
                      required
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="(67) 99999-9999"
                      className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bk-email"
                      className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                    >
                      E-mail *
                    </label>
                    <input
                      id="bk-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com.br"
                      className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light placeholder:text-ink-mutedDark/50 focus:border-gold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bk-birth"
                      className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                    >
                      Data de nascimento *
                    </label>
                    <input
                      id="bk-birth"
                      type="date"
                      required
                      max={addCalendarDays(todayClinic, -1)}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Consentimento LGPD explícito */}
                <div className="rounded-2xl border border-gold/20 bg-noir/70 p-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#D4B98A] rounded"
                    />
                    <span className="text-xs leading-relaxed text-ink-mutedDark">
                      {bundle.settings.consent_text}{' '}
                      <Link to="/privacidade" className="text-gold-light underline">
                        Ler Política de Privacidade
                      </Link>{' '}
                      e{' '}
                      <Link to="/termos" className="text-gold-light underline">
                        Termos
                      </Link>
                      .
                    </span>
                  </label>
                </div>

                {formError && (
                  <p role="alert" className="rounded-xl border border-rose-soft/40 bg-rose-soft/10 px-4 py-2.5 text-xs text-rose-soft">
                    {formError}
                  </p>
                )}

                <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="w-full sm:w-auto inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-gold/25 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-ink-mutedDark hover:text-ink-light"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="submit"
                    disabled={submittingBooking}
                    className="w-full sm:w-auto inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full bg-gold-shimmer px-9 py-3.5 text-xs sm:text-[13px] font-semibold uppercase tracking-cta text-noir shadow-gold-glow hover:shadow-gold-glow-strong disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {submittingBooking
                        ? 'Confirmando...'
                        : bundle.settings.modo_confirmacao === 'confirmacao_automatica'
                          ? 'Confirmar consulta'
                          : 'Enviar solicitação de consulta'}
                    </span>
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </PublicShell>
  );
};
