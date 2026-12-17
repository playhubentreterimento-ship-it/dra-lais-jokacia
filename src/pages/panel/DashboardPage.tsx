// ============================================================================
// Dashboard do Painel da Médica (`/painel`)
// Consultas de hoje, solicitações aguardando confirmação (em destaque),
// próximos retornos, lista de espera e indicadores simples do mês.
// ============================================================================

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarCheck,
  ClockAlert,
  RotateCcw,
  Users,
  Video,
  MapPin,
  Check,
  ArrowRight,
  MessageCircle,
  FileText,
} from 'lucide-react';
import { PanelLayout } from '../../components/panel/PanelLayout';
import { Badge, Button, EmptyState, Skeleton, useToast } from '../../components/ui/primitives';
import { Link } from '../../lib/router';
import { clinicApi, getCurrentSessionUser } from '../../lib/clinicApi';
import { formatInClinicTz, getClinicDateString } from '../../lib/timezone';
import {
  buildPatientNotificationWhatsAppUrl,
  formatModalityLabel,
  formatReasonLabel,
} from '../../lib/messaging';

export const DashboardPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getCurrentSessionUser();
  const isAdmin = user?.role === 'admin';
  const todayStr = getClinicDateString();
  const currentMonthPrefix = todayStr.slice(0, 7);

  const { data: appointments = [], isLoading: loadingAp } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
  });

  const { data: patients = [] } = useQuery({
    queryKey: ['panel-patients'],
    queryFn: () => clinicApi.listPatients(),
  });

  const { data: waitlist = [] } = useQuery({
    queryKey: ['panel-waitlist'],
    queryFn: () => clinicApi.listWaitlist(),
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['panel-msg-templates'],
    queryFn: () => clinicApi.listMessageTemplates(),
  });

  const todayAppointments = appointments.filter(
    (a) =>
      getClinicDateString(a.starts_at) === todayStr &&
      a.status !== 'cancelada'
  );

  const pendingApprovals = appointments.filter((a) => a.status === 'solicitada');
  const upcomingReturns = appointments.filter(
    (a) =>
      a.is_return &&
      (a.status === 'confirmada' || a.status === 'solicitada') &&
      getClinicDateString(a.starts_at) >= todayStr
  );
  const waitingListPending = waitlist.filter((w) => w.status === 'aguardando');

  // Indicadores simples do mês
  const monthAppointments = appointments.filter((a) =>
    getClinicDateString(a.starts_at).startsWith(currentMonthPrefix)
  );
  const completedCount = monthAppointments.filter((a) => a.status === 'realizada').length;
  const cancelledOrNoShow = monthAppointments.filter(
    (a) => a.status === 'cancelada' || a.status === 'faltou'
  ).length;
  const attendanceBase = completedCount + cancelledOrNoShow;
  const attendanceRate =
    attendanceBase > 0 ? Math.round((completedCount / attendanceBase) * 100) : 100;

  const newPatientsMonth = patients.filter((p) =>
    getClinicDateString(p.created_at).startsWith(currentMonthPrefix)
  ).length;

  const confirmTemplate = templates.find((t) => t.slug === 'confirmacao');

  const handleQuickConfirm = async (appointmentId: string) => {
    try {
      await clinicApi.updateAppointmentStaff(appointmentId, { status: 'confirmada' });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });
      toast({
        title: 'Consulta confirmada',
        description: 'Você já pode enviar a mensagem de confirmação pelo WhatsApp.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível confirmar',
        description: err instanceof Error ? err.message : 'Verifique conflitos de horário.',
      });
    }
  };

  return (
    <PanelLayout
      title="Visão Geral do Consultório"
      subtitle={`Fuso de Dourados / Campo Grande-MS · ${formatInClinicTz(new Date(), "EEEE, dd 'de' MMMM")}`}
      actions={
        <Link to="/painel/agenda">
          <Button variant="panel-primary" size="md">
            <CalendarCheck className="h-4 w-4" />
            <span>Abrir Agenda Completa</span>
          </Button>
        </Link>
      }
    >
      {/* Indicadores Simples */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4 sm:p-5 shadow-xs">
          <p className="text-xs font-medium text-[#6B5F55] dark:text-[#B8AE9F]">Consultas hoje</p>
          <p className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
            {todayAppointments.length}
          </p>
          <p className="mt-1 text-[11px] text-[#8D7F73]">Online e presencial</p>
        </div>

        <div className="rounded-2xl border border-[#D4B98A] bg-gradient-to-br from-[#FFFDF9] to-[#F7EFE2] dark:from-[#1E1913] dark:to-[#171411] p-4 sm:p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#8A6B37] dark:text-gold-light">
            Aguardando confirmação
          </p>
          <p className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1C1816] dark:text-gold-light">
            {pendingApprovals.length}
          </p>
          <p className="mt-1 text-[11px] text-[#7C6744] dark:text-[#B8AE9F]">
            Solicitações pendentes
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4 sm:p-5 shadow-xs">
          <p className="text-xs font-medium text-[#6B5F55] dark:text-[#B8AE9F]">
            Comparecimento / Cancel.
          </p>
          <p className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
            {attendanceRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#8D7F73]">
            {cancelledOrNoShow} cancel./faltas no mês
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4 sm:p-5 shadow-xs">
          <p className="text-xs font-medium text-[#6B5F55] dark:text-[#B8AE9F]">
            Novos pacientes / Espera
          </p>
          <p className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
            {newPatientsMonth}{' '}
            <span className="text-base font-sans font-normal text-[#8D7F73]">
              (+{waitingListPending.length} fila)
            </span>
          </p>
          <p className="mt-1 text-[11px] text-[#8D7F73]">Neste mês</p>
        </div>
      </div>

      {/* Solicitações Aguardando Confirmação (Destaque Mobile-Friendly) */}
      {pendingApprovals.length > 0 && (
        <section className="mt-7 rounded-2xl border-2 border-[#D4B98A]/70 bg-white dark:bg-[#181512] p-5 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4B98A]/25 text-[#7A5B28] dark:text-gold-light">
                <ClockAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-serif text-2xl font-medium">
                  Solicitações aguardando sua confirmação
                </h2>
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  Confirme com um toque ou abra na agenda para propor outro formato ou horário.
                </p>
              </div>
            </div>
            <Badge tone="gold">{pendingApprovals.length} pendente(s)</Badge>
          </div>

          <div className="space-y-3">
            {pendingApprovals.map((ap) => (
              <div
                key={ap.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{ap.patient?.full_name}</span>
                    <Badge tone={ap.modality === 'online' ? 'blue' : ap.modality === 'presencial' ? 'emerald' : 'amber'}>
                      {formatModalityLabel(ap.modality)}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                    <strong>{formatInClinicTz(ap.starts_at, "dd/MM/yyyy 'às' HH:mm")}</strong> ·{' '}
                    {formatReasonLabel(ap.reason_category)}
                    {ap.reason_notes ? ` — “${ap.reason_notes}”` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="panel-primary"
                    onClick={() => handleQuickConfirm(ap.id)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Confirmar</span>
                  </Button>
                  {ap.patient && (
                    <a
                      href={buildPatientNotificationWhatsAppUrl({
                        patient: ap.patient,
                        appointment: ap,
                        template: confirmTemplate,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm" variant="panel-outline" type="button">
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </Button>
                    </a>
                  )}
                  <Link to={`/painel/agenda?ap=${ap.id}`}>
                    <Button size="sm" variant="ghost" type="button">
                      <span>Opções</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Grid Principal: Consultas de Hoje + Próximos Retornos & Lista de Espera */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Consultas de Hoje */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-2xl font-medium">Agenda de Hoje</h2>
            <Link to="/painel/agenda" className="text-xs font-semibold text-[#8A6B37] dark:text-gold hover:underline">
              Ver semana completa →
            </Link>
          </div>

          {loadingAp ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : todayAppointments.length === 0 ? (
            <EmptyState
              title="Nenhuma consulta marcada para hoje"
              description="Seus horários de hoje estão livres ou você pode registrar um encaixe manual na Agenda."
              action={
                <Link to="/painel/agenda">
                  <Button variant="panel-outline" size="sm">
                    Ir para Agenda
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {todayAppointments.map((ap) => (
                <div
                  key={ap.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EAE0D3] dark:border-gold/15 p-4 hover:bg-[#FAF6F0]/60 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="rounded-xl bg-[#F6EFE6] dark:bg-[#221D19] px-3 py-2 text-center min-w-[66px]">
                      <p className="text-sm font-bold">{formatInClinicTz(ap.starts_at, 'HH:mm')}</p>
                      <p className="text-[10px] text-[#6B5F55] dark:text-[#B8AE9F]">MS</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{ap.patient?.full_name}</span>
                        {ap.is_return && <Badge tone="rose">Retorno</Badge>}
                        <Badge tone={ap.modality === 'online' ? 'blue' : 'emerald'}>
                          {ap.modality === 'online' ? (
                            <span className="inline-flex items-center gap-1">
                              <Video className="h-3 w-3" /> Online
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> Presencial
                            </span>
                          )}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                        {formatReasonLabel(ap.reason_category)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <Link to={`/painel/consultas/${ap.id}/ficha`}>
                        <Button size="sm" variant="subtle-rose">
                          <FileText className="h-3.5 w-3.5" />
                          <span>Abrir Ficha</span>
                        </Button>
                      </Link>
                    )}
                    <Link to={`/painel/agenda?ap=${ap.id}`}>
                      <Button size="sm" variant="panel-outline">
                        Detalhes
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Coluna Direita: Próximos Retornos & Lista de Espera */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-[#A88B5A]" />
                <h2 className="font-serif text-xl font-medium">Próximos Retornos</h2>
              </div>
              <Badge tone="rose">{upcomingReturns.length}</Badge>
            </div>
            {upcomingReturns.length === 0 ? (
              <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F] py-4">
                Nenhum retorno agendado nos próximos dias.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {upcomingReturns.slice(0, 4).map((ret) => (
                  <li
                    key={ret.id}
                    className="flex items-center justify-between rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{ret.patient?.full_name}</p>
                      <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                        {formatInClinicTz(ret.starts_at, "dd/MM 'às' HH:mm")} ·{' '}
                        {ret.modality === 'presencial' ? 'Presencial (15 dias)' : 'Online'}
                      </p>
                    </div>
                    <Link
                      to={`/painel/agenda?ap=${ret.id}`}
                      className="font-semibold text-[#8A6B37] dark:text-gold hover:underline"
                    >
                      Abrir
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#A88B5A]" />
                <h2 className="font-serif text-xl font-medium">Lista de Espera</h2>
              </div>
              <Link
                to="/painel/lista-espera"
                className="text-xs font-semibold text-[#8A6B37] dark:text-gold hover:underline"
              >
                Gerenciar e exportar →
              </Link>
            </div>
            {waitingListPending.length === 0 ? (
              <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F] py-4">
                Nenhum contato aguardando na fila.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {waitingListPending.slice(0, 4).map((w) => (
                  <li
                    key={w.id}
                    className="rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-semibold">{w.full_name}</p>
                    <p className="text-[#6B5F55] dark:text-[#B8AE9F] truncate">{w.seeking_care}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </PanelLayout>
  );
};
