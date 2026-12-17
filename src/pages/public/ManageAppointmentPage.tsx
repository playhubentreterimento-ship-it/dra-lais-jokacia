// ============================================================================
// Página Pública de Gerenciamento de Consulta por Token (`/consulta/:token`)
// Sem login obrigatório (link seguro enviado ao paciente por e-mail/WhatsApp).
// Permite ver status, aceitar proposta de novo horário/formato da médica,
// acessar link da videochamada quando confirmada, e remarcar/cancelar dentro
// do prazo definido pela médica. Fora do prazo, orienta a falar pelo WhatsApp.
// ============================================================================

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  Video,
  MessageCircle,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { PublicShell } from '../../components/public/PublicShell';
import { Skeleton, useToast } from '../../components/ui/primitives';
import { clinicApi } from '../../lib/clinicApi';
import {
  CLINIC_TIMEZONE_LABEL,
  addCalendarDays,
  formatInClinicTz,
  getClinicDateString,
} from '../../lib/timezone';
import {
  buildClinicWhatsAppLink,
  formatModalityLabel,
  formatStatusLabel,
} from '../../lib/messaging';
import { Link } from '../../lib/router';

export const ManageAppointmentPage: React.FC<{ token: string }> = ({ token }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [selectedNewSlot, setSelectedNewSlot] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const { data: ap, isLoading, error } = useQuery({
    queryKey: ['manage-appointment', token],
    queryFn: () => clinicApi.getAppointmentByManageToken(token),
  });

  const today = getClinicDateString();
  const { data: slots = [] } = useQuery({
    queryKey: ['reschedule-slots', token, ap?.modality, ap?.is_return],
    queryFn: () =>
      clinicApi.getAvailableSlots({
        startDate: today,
        endDate: addCalendarDays(today, 30),
        modality: ap!.modality,
        isReturn: ap!.is_return,
        excludeAppointmentId: ap!.id,
      }),
    enabled: Boolean(ap && rescheduleOpen),
  });

  const handleAction = async (
    action: 'cancelar' | 'remarcar' | 'aceitar_proposta',
    newStartsAt?: string
  ) => {
    setBusy(true);
    try {
      await clinicApi.patientCancelOrReschedule({
        manageToken: token,
        action,
        newStartsAt,
      });
      await queryClient.invalidateQueries({ queryKey: ['manage-appointment', token] });
      setRescheduleOpen(false);
      toast({
        title:
          action === 'cancelar'
            ? 'Consulta cancelada com sucesso'
            : action === 'aceitar_proposta'
              ? 'Novo horário confirmado!'
              : 'Solicitação de remarcação registrada',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível concluir',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-2xl">
          <Skeleton className="h-72 w-full rounded-3xl bg-noir-elevated" />
        </div>
      </PublicShell>
    );
  }

  if (error || !ap) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-xl rounded-3xl border border-gold/20 bg-noir-elevated p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-soft" />
          <h1 className="mt-3 font-serif text-3xl text-ink-light">Link não localizado</h1>
          <p className="mt-2 text-sm text-ink-mutedDark">
            Verifique se o endereço foi copiado por completo ou acesse sua Área do Paciente por
            e-mail.
          </p>
          <Link
            to="/paciente/entrar"
            className="mt-6 inline-flex rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir"
          >
            Entrar na Área do Paciente
          </Link>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-[28px] border border-gold/25 bg-noir-elevated/95 p-6 sm:p-9 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/15 pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-gold">
                Código #{ap.booking_code}
              </p>
              <h1 className="mt-1 font-serif text-3xl text-ink-light">
                Olá, {ap.patient_name.split(' ')[0]}
              </h1>
            </div>
            <span className="rounded-full border border-gold/35 bg-gold/10 px-3.5 py-1 text-xs font-semibold text-gold-light">
              {formatStatusLabel(ap.status)}
            </span>
          </div>

          {/* Proposta enviada pela médica (quando houver) */}
          {ap.proposed_starts_at && (
            <div className="mt-5 rounded-2xl border border-gold bg-gold/10 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">
                Sugestão da Dra. Laís para sua consulta
              </p>
              <p className="mt-1 text-sm text-ink-light">
                Novo horário sugerido:{' '}
                <strong>{formatInClinicTz(ap.proposed_starts_at, "dd/MM/yyyy 'às' HH:mm")}</strong>
                {ap.proposed_modality ? ` · ${formatModalityLabel(ap.proposed_modality)}` : ''}
              </p>
              {ap.proposal_message && (
                <p className="mt-1 text-xs italic text-ink-mutedDark">“{ap.proposal_message}”</p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('aceitar_proposta')}
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-5 py-2 text-xs font-semibold uppercase tracking-cta text-noir"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Aceitar e confirmar horário</span>
              </button>
            </div>
          )}

          <div className="mt-6 space-y-3 text-sm">
            <div className="flex items-center gap-3 text-ink-light">
              <Calendar className="h-4 w-4 text-gold shrink-0" />
              <span className="capitalize">
                {formatInClinicTz(ap.starts_at, "EEEE, dd 'de' MMMM 'de' yyyy")}
              </span>
            </div>
            <div className="flex items-center gap-3 text-ink-light">
              <Clock className="h-4 w-4 text-gold shrink-0" />
              <span>
                {formatInClinicTz(ap.starts_at, 'HH:mm')} – {formatInClinicTz(ap.ends_at, 'HH:mm')}{' '}
                <span className="text-xs text-ink-mutedDark">({CLINIC_TIMEZONE_LABEL})</span>
              </span>
            </div>
            <div className="flex items-center gap-3 text-ink-light">
              <Video className="h-4 w-4 text-gold shrink-0" />
              <span>{formatModalityLabel(ap.modality)}</span>
            </div>
          </div>

          {/* Link da videochamada quando disponível */}
          {ap.video_link && ap.status === 'confirmada' && (
            <div className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                  Sala de Teleconsulta Pronta
                </p>
                <p className="text-xs text-ink-mutedDark mt-0.5">
                  Entre alguns minutos antes do horário agendado.
                </p>
              </div>
              <a
                href={ap.video_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-noir"
              >
                <Video className="h-4 w-4" />
                <span>Acessar videochamada</span>
              </a>
            </div>
          )}

          {/* Ações dentro ou fora do prazo */}
          {ap.status === 'solicitada' || ap.status === 'confirmada' ? (
            ap.can_modify ? (
              <div className="mt-7 border-t border-gold/15 pt-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRescheduleOpen((v) => !v)}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/40 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-gold-light hover:bg-gold/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Remarcar horário</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('cancelar')}
                    className="inline-flex items-center gap-2 rounded-full border border-rose-soft/35 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-rose-soft hover:bg-rose-soft/10"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Cancelar consulta</span>
                  </button>
                </div>

                {rescheduleOpen && (
                  <div className="rounded-2xl border border-gold/20 bg-noir/80 p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">
                      Próximos horários disponíveis (fuso MS)
                    </p>
                    {slots.length === 0 ? (
                      <p className="text-xs text-ink-mutedDark">
                        Não há novos horários online abertos neste momento. Fale conosco pelo
                        WhatsApp para alinharmos um encaixe.
                      </p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                          {slots.slice(0, 18).map((s) => (
                            <button
                              key={s.starts_at}
                              type="button"
                              onClick={() => setSelectedNewSlot(s.starts_at)}
                              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                                selectedNewSlot === s.starts_at
                                  ? 'border-gold bg-brand-gold text-noir font-bold'
                                  : 'border-gold/20 bg-noir-elevated text-ink-light'
                              }`}
                            >
                              {s.local_date.slice(8, 10)}/{s.local_date.slice(5, 7)} · {s.local_time}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={!selectedNewSlot || busy}
                          onClick={() => handleAction('remarcar', selectedNewSlot)}
                          className="inline-flex rounded-full bg-gold-shimmer px-6 py-2.5 text-xs font-semibold uppercase tracking-cta text-noir disabled:opacity-45"
                        >
                          Confirmar novo horário
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-7 rounded-2xl border border-gold/20 bg-noir/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-ink-mutedDark leading-relaxed">
                  Como faltam menos de <strong>{ap.cancellation_deadline_hours} horas</strong> para o
                  atendimento, alterações ou cancelamentos são alinhados diretamente pelo WhatsApp.
                </p>
                <a
                  href={buildClinicWhatsAppLink(
                    ap.whatsapp_number,
                    `Olá! Preciso falar sobre minha consulta #${ap.booking_code} agendada para ${formatInClinicTz(ap.starts_at, "dd/MM/yyyy 'às' HH:mm")}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-5 py-2.5 text-xs font-semibold uppercase tracking-cta text-noir"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Falar no WhatsApp</span>
                </a>
              </div>
            )
          ) : null}
        </div>
      </div>
    </PublicShell>
  );
};
