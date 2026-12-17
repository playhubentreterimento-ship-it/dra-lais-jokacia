// ============================================================================
// Tela "Agenda" (`/painel/agenda`)
// - Visões Dia, Semana e Mês no fuso America/Campo_Grande
// - Feriados sinalizados diretamente no calendário
// - Cores por formato (online, presencial) e status (solicitada, confirmada, realizada, cancelada, faltou, remarcada)
// - Arrastar e soltar (Drag & Drop) para remarcar consultas
// - Criação manual de consulta (inclusive paciente que agendou por fora)
// - Modal/Drawer de Detalhe da Consulta: link da videochamada (colar, copiar, enviar),
//   confirmar, recusar, propor outro formato/horário, concluir com regra de retorno
//   (15 dias automático no presencial + interruptor "Oferecer retorno" no online) e abrir ficha.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Video,
  MapPin,
  Copy,
  Check,
  MessageCircle,
  FileText,
  RotateCcw,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Mail,
} from 'lucide-react';
import { PanelLayout } from '../../components/panel/PanelLayout';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  Switch,
  useToast,
} from '../../components/ui/primitives';
import { Link, useRouter } from '../../lib/router';
import {
  clinicApi,
  dispatchTransactionalEmail,
  getCurrentSessionUser,
} from '../../lib/clinicApi';
import {
  addCalendarDays,
  clinicLocalToUtcIso,
  eachCalendarDay,
  formatInClinicTz,
  getClinicDateString,
  getClinicDayOfWeek,
  getClinicTimeString,
} from '../../lib/timezone';
import {
  buildPatientNotificationWhatsAppUrl,
  formatReasonLabel,
  formatStatusLabel,
} from '../../lib/messaging';
import type {
  Appointment,
  AppointmentStatus,
  BookingModality,
  ReasonCategory,
} from '../../types/domain';

const HOURS_GRID = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const DAY_ABBR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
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

function cardStyleForAppointment(ap: Appointment): string {
  if (ap.status === 'cancelada' || ap.status === 'faltou') {
    return 'border-neutral-300 dark:border-white/10 bg-neutral-100/70 dark:bg-white/5 opacity-60 line-through';
  }
  if (ap.status === 'solicitada') {
    return 'border-[#D4B98A] bg-[#FBF4E6] dark:bg-[#282115] text-[#1C1816] dark:text-gold-light';
  }
  if (ap.modality === 'online') {
    return 'border-sky-500/40 bg-sky-500/10 text-sky-950 dark:text-sky-100';
  }
  if (ap.modality === 'presencial') {
    return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100';
  }
  return 'border-[#D9B6AA] bg-[#E9CFC6]/40 text-[#1C1816] dark:text-[#F5EFE6]';
}

export const AgendaPage: React.FC = () => {
  const { search } = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getCurrentSessionUser();
  const isAdmin = user?.role === 'admin';

  const [viewMode, setViewMode] = useState<'dia' | 'semana' | 'mes'>('semana');
  const [anchorDate, setAnchorDate] = useState<string>(() => getClinicDateString());
  const [selectedApId, setSelectedApId] = useState<string | null>(null);
  const [draggingApId, setDraggingApId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: appointments = [] } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
  });

  const { data: patients = [] } = useQuery({
    queryKey: ['panel-patients'],
    queryFn: () => clinicApi.listPatients(),
  });

  const { data: bundle } = useQuery({
    queryKey: ['panel-availability-bundle'],
    queryFn: () => clinicApi.getAvailabilityBundle(),
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['panel-msg-templates'],
    queryFn: () => clinicApi.listMessageTemplates(),
  });

  // Abre automaticamente consulta vinda de query param (?ap=...)
  useEffect(() => {
    const params = new URLSearchParams(search);
    const apParam = params.get('ap');
    if (apParam) setSelectedApId(apParam);
  }, [search]);

  const selectedAp = useMemo(
    () => appointments.find((a) => a.id === selectedApId) ?? null,
    [appointments, selectedApId]
  );

  // Estados do detalhe da consulta selecionada
  const [videoLinkDraft, setVideoLinkDraft] = useState('');
  const [copiedVideo, setCopiedVideo] = useState(false);
  const [offerOnlineReturn, setOfferOnlineReturn] = useState(false);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [propDate, setPropDate] = useState('');
  const [propTime, setPropTime] = useState('14:00');
  const [propModality, setPropModality] = useState<BookingModality>('online');
  const [propMsg, setPropMsg] = useState('');

  // Estados do modal de criação manual
  const [manualPatientMode, setManualPatientMode] = useState<'existing' | 'new'>('existing');
  const [manualPatientId, setManualPatientId] = useState('');
  const [manualNewName, setManualNewName] = useState('');
  const [manualNewPhone, setManualNewPhone] = useState('');
  const [manualNewEmail, setManualNewEmail] = useState('');
  const [manualDate, setManualDate] = useState(anchorDate);
  const [manualTime, setManualTime] = useState('09:00');
  const [manualModality, setManualModality] = useState<BookingModality>('presencial');
  const [manualIsReturn, setManualIsReturn] = useState(false);
  const [manualReason, setManualReason] = useState<ReasonCategory>('clinica_geral');
  const [manualNotes, setManualNotes] = useState('');

  useEffect(() => {
    if (selectedAp) {
      setVideoLinkDraft(selectedAp.video_link || '');
      setOfferOnlineReturn(selectedAp.return_eligible);
      setPropDate(getClinicDateString(selectedAp.starts_at));
      setPropTime(getClinicTimeString(selectedAp.starts_at));
      setPropModality(selectedAp.modality === 'a_definir' ? 'online' : selectedAp.modality);
    }
  }, [selectedAp]);

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of bundle?.holidays ?? []) {
      map.set(h.holiday_date, h.name);
    }
    return map;
  }, [bundle]);

  // Dias da semana visível (Segunda a Sábado/Domingo)
  const weekDays = useMemo(() => {
    const dow = getClinicDayOfWeek(anchorDate);
    const diffToMonday = dow === 0 ? -6 : 1 - dow;
    const monday = addCalendarDays(anchorDate, diffToMonday);
    return eachCalendarDay(monday, addCalendarDays(monday, 6));
  }, [anchorDate]);

  // Navegação de período
  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'dia') {
      setAnchorDate((d) => addCalendarDays(d, dir));
    } else if (viewMode === 'semana') {
      setAnchorDate((d) => addCalendarDays(d, dir * 7));
    } else {
      const [y, m] = anchorDate.split('-').map(Number);
      const nextMonth = m + dir;
      const ny = nextMonth < 1 ? y - 1 : nextMonth > 12 ? y + 1 : y;
      const nm = nextMonth < 1 ? 12 : nextMonth > 12 ? 1 : nextMonth;
      setAnchorDate(`${ny}-${String(nm).padStart(2, '0')}-01`);
    }
  };

  // Arrastar e Soltar (Drag & Drop) para remarcar consulta
  const handleDropOnCell = async (targetDate: string, targetHour: string) => {
    if (!draggingApId) return;
    const ap = appointments.find((a) => a.id === draggingApId);
    setDraggingApId(null);
    if (!ap) return;

    const newStartsIso = clinicLocalToUtcIso(targetDate, targetHour);
    if (newStartsIso === ap.starts_at) return;

    try {
      await clinicApi.updateAppointmentStaff(ap.id, {
        starts_at: newStartsIso,
        status: ap.status === 'solicitada' ? 'solicitada' : 'confirmada',
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });
      toast({
        title: 'Consulta remarcada',
        description: `${ap.patient?.full_name} movida para ${targetDate.split('-').reverse().join('/')} às ${targetHour}.`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Conflito de horário',
        description: err instanceof Error ? err.message : 'Horário ocupado.',
      });
    }
  };

  const handleStatusChange = async (
    ap: Appointment,
    status: AppointmentStatus,
    extra?: { offer_online_return?: boolean }
  ) => {
    try {
      const updated = await clinicApi.updateAppointmentStaff(ap.id, {
        status,
        modality: ap.modality === 'a_definir' && status === 'confirmada' ? 'online' : ap.modality,
        offer_online_return: extra?.offer_online_return,
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });

      if (ap.patient?.email && bundle?.settings && (status === 'confirmada' || status === 'cancelada')) {
        await dispatchTransactionalEmail({
          appointmentId: updated.id,
          patientId: ap.patient.id,
          to: ap.patient.email,
          patientName: ap.patient.full_name,
          templateSlug: status === 'confirmada' ? 'confirmacao' : 'cancelamento',
          startsAtUtc: updated.starts_at,
          modality: updated.modality,
          manageToken: updated.manage_token,
          videoUrl: updated.video_link,
          settings: bundle.settings,
        });
      }

      toast({
        title: `Status atualizado: ${formatStatusLabel(status)}`,
        description:
          status === 'realizada' && updated.return_eligible
            ? `Janela de retorno de ${bundle?.settings.presencial_return_days ?? 15} dias liberada automaticamente para o paciente.`
            : undefined,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao atualizar consulta',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleSaveVideoLink = async () => {
    if (!selectedAp) return;
    try {
      await clinicApi.updateAppointmentStaff(selectedAp.id, {
        video_link: videoLinkDraft.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });
      toast({ title: 'Link da videochamada salvo' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao salvar link',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleSendProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAp) return;
    try {
      const proposedIso = clinicLocalToUtcIso(propDate, propTime);
      await clinicApi.updateAppointmentStaff(selectedAp.id, {
        proposed_starts_at: proposedIso,
        proposed_modality: propModality,
        proposal_message: propMsg.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });
      setProposeOpen(false);
      toast({
        title: 'Proposta registrada',
        description: 'Envie o link da consulta pelo WhatsApp para o paciente aceitar com 1 clique.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao registrar proposta',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const startsAt = clinicLocalToUtcIso(manualDate, manualTime);
      await clinicApi.createManualAppointment({
        patientId: manualPatientMode === 'existing' ? manualPatientId : undefined,
        newPatient:
          manualPatientMode === 'new'
            ? {
                full_name: manualNewName,
                whatsapp: manualNewPhone,
                email: manualNewEmail || undefined,
              }
            : undefined,
        modality: manualModality,
        isReturn: manualIsReturn,
        reasonCategory: manualReason,
        reasonNotes: manualNotes,
        startsAt,
        status: 'confirmada',
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['panel-patients'] });
      setCreateOpen(false);
      toast({ title: 'Consulta agendada manualmente com sucesso' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível criar a consulta',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  // Horários sugeridos para retorno quando a consulta concluída tem retorno elegível
  const todayStr = getClinicDateString();
  const { data: suggestedReturnSlots = [] } = useQuery({
    queryKey: ['return-suggestions', selectedAp?.id, selectedAp?.return_eligible],
    queryFn: () =>
      clinicApi.getAvailableSlots({
        startDate: addCalendarDays(todayStr, 7),
        endDate: addCalendarDays(todayStr, bundle?.settings.presencial_return_days ?? 15),
        modality: selectedAp!.modality,
        isReturn: true,
        ignoreAgendaAbertaCheck: true,
      }),
    enabled: Boolean(selectedAp?.status === 'realizada' && selectedAp?.return_eligible),
  });

  const confirmTpl = templates.find((t) => t.slug === 'confirmacao');

  // Células da visão Mês
  const [anchorY, anchorM] = anchorDate.split('-').map(Number);
  const monthFirst = `${anchorY}-${String(anchorM).padStart(2, '0')}-01`;
  const monthDaysCount = new Date(Date.UTC(anchorY, anchorM, 0)).getUTCDate();
  const monthFirstDow = getClinicDayOfWeek(monthFirst);
  const monthCells: Array<string | null> = [];
  for (let i = 0; i < monthFirstDow; i++) monthCells.push(null);
  for (let d = 1; d <= monthDaysCount; d++) {
    monthCells.push(`${anchorY}-${String(anchorM).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }

  return (
    <PanelLayout
      title="Agenda Clínica"
      subtitle="Fuso de Campo Grande / Dourados-MS · Arraste um card para remarcar"
      actions={
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>Nova Consulta Manual</span>
        </Button>
      }
    >
      {/* Barra de Controle: Visões Dia / Semana / Mês + Navegação */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-3.5">
        <div className="flex items-center gap-2">
          <Button variant="panel-outline" size="icon" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="panel-outline"
            size="sm"
            onClick={() => setAnchorDate(getClinicDateString())}
          >
            Hoje
          </Button>
          <Button variant="panel-outline" size="icon" onClick={() => shiftPeriod(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="ml-2 font-serif text-lg sm:text-xl font-medium">
            {viewMode === 'mes'
              ? `${MONTH_NAMES[anchorM - 1]} ${anchorY}`
              : viewMode === 'dia'
                ? anchorDate.split('-').reverse().join('/')
                : `${weekDays[0].slice(8, 10)}/${weekDays[0].slice(5, 7)} a ${weekDays[6].slice(8, 10)}/${weekDays[6].slice(5, 7)}`}
          </span>
        </div>

        <div className="inline-flex rounded-xl bg-[#EAE0D3] dark:bg-[#221E1A] p-1">
          {(['dia', 'semana', 'mes'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-all ${
                viewMode === m
                  ? 'bg-white dark:bg-[#2F2923] text-[#1C1816] dark:text-gold-light shadow-xs'
                  : 'text-[#6B5F55] dark:text-[#B8AE9F]'
              }`}
            >
              {m === 'mes' ? 'Mês' : m}
            </button>
          ))}
        </div>
      </div>

      {/* VISÃO DIA OU SEMANA (COM DRAG & DROP) */}
      {(viewMode === 'dia' || viewMode === 'semana') && (
        <div className="overflow-x-auto rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412]">
          <div className={viewMode === 'semana' ? 'min-w-[820px]' : 'w-full'}>
            {/* Cabeçalho das colunas */}
            <div
              className={`grid border-b border-[#EAE0D3] dark:border-white/10 bg-[#FAF6F0] dark:bg-[#141210] ${
                viewMode === 'semana' ? 'grid-cols-8' : 'grid-cols-[80px_1fr]'
              }`}
            >
              <div className="p-3 text-[11px] font-semibold text-[#6B5F55]">Hora (MS)</div>
              {(viewMode === 'semana' ? weekDays : [anchorDate]).map((dayStr) => {
                const dow = getClinicDayOfWeek(dayStr);
                const holName = holidaysByDate.get(dayStr);
                const isToday = dayStr === todayStr;
                return (
                  <div
                    key={dayStr}
                    className={`border-l border-[#EAE0D3] dark:border-white/10 p-2.5 ${
                      isToday ? 'bg-[#D4B98A]/15' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">
                        {DAY_ABBR[dow]} {dayStr.slice(8, 10)}/{dayStr.slice(5, 7)}
                      </span>
                      {isToday && <Badge tone="gold">Hoje</Badge>}
                    </div>
                    {holName && (
                      <p className="mt-1 truncate rounded bg-[#E9CFC6]/60 px-1.5 py-0.5 text-[10px] font-medium text-[#6F3A30]">
                        Feriado: {holName}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Linhas de horário */}
            {HOURS_GRID.map((hour) => {
              const hourPrefix = hour.slice(0, 2);
              return (
                <div
                  key={hour}
                  className={`grid border-b border-[#EFE7DC] dark:border-white/5 ${
                    viewMode === 'semana' ? 'grid-cols-8' : 'grid-cols-[80px_1fr]'
                  }`}
                >
                  <div className="p-3 text-xs font-semibold text-[#6B5F55]">{hour}</div>
                  {(viewMode === 'semana' ? weekDays : [anchorDate]).map((dayStr) => {
                    const cellAppointments = appointments.filter(
                      (ap) =>
                        getClinicDateString(ap.starts_at) === dayStr &&
                        getClinicTimeString(ap.starts_at).startsWith(hourPrefix)
                    );

                    return (
                      <div
                        key={`${dayStr}-${hour}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropOnCell(dayStr, hour)}
                        className="min-h-[72px] border-l border-[#EFE7DC] dark:border-white/5 p-1.5 space-y-1.5 hover:bg-[#FAF6F0]/60 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        {cellAppointments.map((ap) => (
                          <button
                            key={ap.id}
                            type="button"
                            draggable={ap.status === 'solicitada' || ap.status === 'confirmada'}
                            onDragStart={() => setDraggingApId(ap.id)}
                            onClick={() => setSelectedApId(ap.id)}
                            className={`w-full text-left rounded-xl border p-2 text-xs transition-transform active:scale-[0.99] cursor-pointer ${cardStyleForAppointment(ap)}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold">
                                {formatInClinicTz(ap.starts_at, 'HH:mm')}
                              </span>
                              {ap.is_return && (
                                <span className="rounded bg-[#E9CFC6] px-1 text-[9px] font-bold text-[#5C2E24]">
                                  RET
                                </span>
                              )}
                            </div>
                            <p className="font-semibold truncate mt-0.5">
                              {ap.patient?.full_name || 'Paciente'}
                            </p>
                            <p className="text-[10px] opacity-80 truncate">
                              {ap.modality === 'online' ? 'Online' : ap.modality === 'presencial' ? 'Presencial' : 'Avaliar'} ·{' '}
                              {formatStatusLabel(ap.status)}
                            </p>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VISÃO MÊS */}
      {viewMode === 'mes' && (
        <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[#6B5F55] mb-2">
            {DAY_ABBR.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {monthCells.map((dayStr, idx) => {
              if (!dayStr) return <div key={`empty-${idx}`} className="min-h-[84px]" />;
              const dayAps = appointments.filter(
                (a) => getClinicDateString(a.starts_at) === dayStr
              );
              const hol = holidaysByDate.get(dayStr);

              return (
                <div
                  key={dayStr}
                  onClick={() => {
                    setAnchorDate(dayStr);
                    setViewMode('dia');
                  }}
                  className="min-h-[88px] cursor-pointer rounded-xl border border-[#EAE0D3] dark:border-gold/15 p-1.5 sm:p-2 hover:border-[#D4B98A] transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{Number(dayStr.slice(8, 10))}</span>
                    {dayAps.length > 0 && <Badge tone="gold">{dayAps.length}</Badge>}
                  </div>
                  {hol && (
                    <p className="mt-1 truncate rounded bg-[#E9CFC6]/60 px-1 text-[9px] text-[#6F3A30]">
                      {hol}
                    </p>
                  )}
                  <div className="mt-1 space-y-1">
                    {dayAps.slice(0, 2).map((ap) => (
                      <div
                        key={ap.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedApId(ap.id);
                        }}
                        className="truncate rounded bg-[#FAF6F0] dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-medium"
                      >
                        {formatInClinicTz(ap.starts_at, 'HH:mm')} {ap.patient?.full_name?.split(' ')[0]}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL DETALHE DA CONSULTA */}
      <Dialog
        open={Boolean(selectedAp)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedApId(null);
            setProposeOpen(false);
          }
        }}
      >
        <DialogContent
          title={selectedAp ? `${selectedAp.patient?.full_name || 'Consulta'}` : 'Consulta'}
          description={
            selectedAp
              ? `Código #${selectedAp.booking_code} · ${formatInClinicTz(selectedAp.starts_at, "dd/MM/yyyy 'às' HH:mm")} (fuso MS)`
              : ''
          }
          className="max-w-2xl"
        >
          {selectedAp && (
            <div className="space-y-5">
              {/* Badges de status, formato e retorno */}
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">{formatStatusLabel(selectedAp.status)}</Badge>
                <Badge tone={selectedAp.modality === 'online' ? 'blue' : 'emerald'}>
                  {selectedAp.modality === 'online' ? (
                    <span className="inline-flex items-center gap-1">
                      <Video className="h-3 w-3" /> Online
                    </span>
                  ) : selectedAp.modality === 'presencial' ? (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Presencial
                    </span>
                  ) : (
                    'Formato a definir pela médica'
                  )}
                </Badge>
                {selectedAp.is_return && <Badge tone="rose">Consulta de Retorno</Badge>}
              </div>

              {/* Dados do paciente e motivo */}
              <div className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-4 text-xs space-y-1.5">
                <p>
                  <strong>Motivo:</strong> {formatReasonLabel(selectedAp.reason_category)}
                </p>
                {selectedAp.reason_notes && (
                  <p>
                    <strong>Relato inicial:</strong> “{selectedAp.reason_notes}”
                  </p>
                )}
                <p>
                  <strong>Contato:</strong> {selectedAp.patient?.whatsapp} ·{' '}
                  {selectedAp.patient?.email || 'sem e-mail'}
                </p>
              </div>

              {/* Se formato = a_definir, permite escolher Online ou Presencial imediatamente */}
              {selectedAp.modality === 'a_definir' && (
                <div className="rounded-xl border border-[#D4B98A] bg-[#FBF4E6] dark:bg-[#231D13] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium">
                    O paciente pediu sua avaliação do melhor formato:
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() =>
                        clinicApi
                          .updateAppointmentStaff(selectedAp.id, { modality: 'online' })
                          .then(() =>
                            queryClient.invalidateQueries({ queryKey: ['panel-appointments'] })
                          )
                      }
                    >
                      Definir Online
                    </Button>
                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() =>
                        clinicApi
                          .updateAppointmentStaff(selectedAp.id, { modality: 'presencial' })
                          .then(() =>
                            queryClient.invalidateQueries({ queryKey: ['panel-appointments'] })
                          )
                      }
                    >
                      Definir Presencial
                    </Button>
                  </div>
                </div>
              )}

              {/* Campo para Link da Videochamada (Meet ou similar) com Copiar e Enviar */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold">
                  Link da videochamada (Google Meet ou similar)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={videoLinkDraft}
                    onChange={(e) => setVideoLinkDraft(e.target.value)}
                    placeholder="https://meet.google.com/xxx-xxxx-xxx"
                    className="flex-1 min-w-[200px] rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-xs"
                  />
                  <Button size="sm" variant="panel-outline" onClick={handleSaveVideoLink}>
                    Salvar link
                  </Button>
                  {videoLinkDraft && (
                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() => {
                        navigator.clipboard?.writeText(videoLinkDraft);
                        setCopiedVideo(true);
                        setTimeout(() => setCopiedVideo(false), 2000);
                      }}
                    >
                      {copiedVideo ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedVideo ? 'Copiado' : 'Copiar'}</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Regra de Retorno ao Concluir Consulta */}
              {!selectedAp.is_return && selectedAp.status !== 'cancelada' && (
                <div className="rounded-xl border border-[#E5DACB] dark:border-gold/20 p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 font-semibold">
                      <RotateCcw className="h-4 w-4 text-[#A88B5A]" />
                      <span>Política de Retorno desta Consulta</span>
                    </div>
                    {selectedAp.modality === 'presencial' ? (
                      <Badge tone="emerald">
                        Automático: até {bundle?.settings.presencial_return_days ?? 15} dias
                      </Badge>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span>Oferecer retorno online</span>
                        <Switch
                          checked={offerOnlineReturn}
                          onCheckedChange={setOfferOnlineReturn}
                        />
                      </div>
                    )}
                  </div>
                  <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                    {selectedAp.modality === 'presencial'
                      ? 'Ao marcar como realizada, o sistema reserva a janela de 15 dias para retorno e sugere horários livres.'
                      : 'No atendimento online, o retorno é opcional e liberado apenas se o interruptor acima estiver ativo.'}
                  </p>

                  {/* Sugestão imediata de horários de retorno após concluir */}
                  {selectedAp.status === 'realizada' &&
                    selectedAp.return_eligible &&
                    suggestedReturnSlots.length > 0 && (
                      <div className="pt-2 border-t border-[#EFE6DA] dark:border-white/10">
                        <p className="font-semibold mb-1.5">
                          Sugestões de retorno dentro da janela (clique para agendar):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestedReturnSlots.slice(0, 5).map((slot) => (
                            <button
                              key={slot.starts_at}
                              type="button"
                              onClick={async () => {
                                try {
                                  await clinicApi.bookPatientReturn({
                                    parentAppointmentId: selectedAp.id,
                                    startsAt: slot.starts_at,
                                  });
                                  await queryClient.invalidateQueries({
                                    queryKey: ['panel-appointments'],
                                  });
                                  toast({ title: 'Retorno agendado com sucesso!' });
                                } catch (err) {
                                  toast({
                                    variant: 'error',
                                    title: 'Erro ao agendar retorno',
                                    description: err instanceof Error ? err.message : '',
                                  });
                                }
                              }}
                              className="rounded-lg border border-[#D4B98A] bg-[#FBF4E6] dark:bg-gold/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-[#D4B98A]/30"
                            >
                              {slot.local_date.slice(8, 10)}/{slot.local_date.slice(5, 7)} às{' '}
                              {slot.local_time}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* Formulário para Propor Outro Formato ou Horário */}
              {proposeOpen && (
                <form
                  onSubmit={handleSendProposal}
                  className="rounded-xl border border-[#D4B98A] bg-[#FAF6F0] dark:bg-[#141210] p-4 space-y-3 text-xs"
                >
                  <p className="font-semibold">Propor outro horário ou formato ao paciente</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="date"
                      required
                      value={propDate}
                      onChange={(e) => setPropDate(e.target.value)}
                      className="rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    />
                    <input
                      type="time"
                      required
                      value={propTime}
                      onChange={(e) => setPropTime(e.target.value)}
                      className="rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    />
                    <select
                      value={propModality}
                      onChange={(e) => setPropModality(e.target.value as BookingModality)}
                      className="rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    >
                      <option value="online">Online</option>
                      <option value="presencial">Presencial</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={propMsg}
                    onChange={(e) => setPropMsg(e.target.value)}
                    placeholder="Mensagem breve opcional (ex.: Para seu caso recomendo avaliação presencial)"
                    className="w-full rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-3 py-1.5"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setProposeOpen(false)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm">
                      Salvar proposta
                    </Button>
                  </div>
                </form>
              )}

              {/* Botões Principais de Ação */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#EFE6DA] dark:border-white/10 pt-4">
                {selectedAp.status === 'solicitada' && (
                  <Button
                    size="sm"
                    onClick={() => handleStatusChange(selectedAp, 'confirmada')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirmar</span>
                  </Button>
                )}

                {(selectedAp.status === 'confirmada' || selectedAp.status === 'solicitada') && (
                  <>
                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() =>
                        handleStatusChange(selectedAp, 'realizada', {
                          offer_online_return: offerOnlineReturn,
                        })
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Marcar como Realizada</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() => setProposeOpen((v) => !v)}
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Propor Horário/Formato</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="panel-outline"
                      onClick={() => handleStatusChange(selectedAp, 'faltou')}
                    >
                      <span>Faltou</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleStatusChange(selectedAp, 'cancelada')}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Recusar / Cancelar</span>
                    </Button>
                  </>
                )}

                {selectedAp.patient && (
                  <a
                    href={buildPatientNotificationWhatsAppUrl({
                      patient: selectedAp.patient,
                      appointment: {
                        ...selectedAp,
                        video_link: videoLinkDraft || selectedAp.video_link,
                      },
                      template: confirmTpl,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button size="sm" variant="panel-outline" type="button">
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Enviar por WhatsApp</span>
                    </Button>
                  </a>
                )}

                {selectedAp.patient?.email && bundle?.settings && (
                  <Button
                    size="sm"
                    variant="panel-outline"
                    type="button"
                    onClick={async () => {
                      await dispatchTransactionalEmail({
                        appointmentId: selectedAp.id,
                        patientId: selectedAp.patient!.id,
                        to: selectedAp.patient!.email!,
                        patientName: selectedAp.patient!.full_name,
                        templateSlug: 'confirmacao',
                        startsAtUtc: selectedAp.starts_at,
                        modality: selectedAp.modality,
                        manageToken: selectedAp.manage_token,
                        videoUrl: videoLinkDraft || selectedAp.video_link,
                        settings: bundle.settings,
                      });
                      toast({ title: 'E-mail transacional disparado ao paciente' });
                    }}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Enviar E-mail</span>
                  </Button>
                )}

                {isAdmin && (
                  <Link to={`/painel/consultas/${selectedAp.id}/ficha`} className="ml-auto">
                    <Button size="sm" variant="subtle-rose" type="button">
                      <FileText className="h-3.5 w-3.5" />
                      <span>Abrir Ficha Clínica</span>
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL DE CRIAÇÃO MANUAL DE CONSULTA */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="Agendar Consulta Manualmente"
          description="Ideal para pacientes que entraram em contato direto pelo WhatsApp ou retorno imediato."
        >
          <form onSubmit={handleCreateManual} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setManualPatientMode('existing')}
                className={`rounded-xl border py-2 font-semibold ${
                  manualPatientMode === 'existing'
                    ? 'border-[#1C1816] bg-[#1C1816] text-white dark:border-gold dark:bg-gold dark:text-noir'
                    : 'border-[#D8CCBE]'
                }`}
              >
                Paciente já cadastrado
              </button>
              <button
                type="button"
                onClick={() => setManualPatientMode('new')}
                className={`rounded-xl border py-2 font-semibold ${
                  manualPatientMode === 'new'
                    ? 'border-[#1C1816] bg-[#1C1816] text-white dark:border-gold dark:bg-gold dark:text-noir'
                    : 'border-[#D8CCBE]'
                }`}
              >
                Novo paciente
              </button>
            </div>

            {manualPatientMode === 'existing' ? (
              <div>
                <label className="block font-medium mb-1">Selecione o paciente *</label>
                <select
                  required
                  value={manualPatientId}
                  onChange={(e) => setManualPatientId(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                >
                  <option value="">Escolha na lista...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.whatsapp})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium mb-1">Nome completo *</label>
                  <input
                    type="text"
                    required
                    value={manualNewName}
                    onChange={(e) => setManualNewName(e.target.value)}
                    className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={manualNewPhone}
                    onChange={(e) => setManualNewPhone(e.target.value)}
                    placeholder="(67) 99999-9999"
                    className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">E-mail</label>
                  <input
                    type="email"
                    value={manualNewEmail}
                    onChange={(e) => setManualNewEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium mb-1">Data (MS) *</label>
                <input
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Horário (MS) *</label>
                <input
                  type="time"
                  required
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block font-medium mb-1">Formato *</label>
                <select
                  value={manualModality}
                  onChange={(e) => setManualModality(e.target.value as BookingModality)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                >
                  <option value="presencial">Presencial</option>
                  <option value="online">Online</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5">
              <span className="font-medium">É consulta de Retorno?</span>
              <Switch checked={manualIsReturn} onCheckedChange={setManualIsReturn} />
            </div>

            {!manualIsReturn && (
              <div>
                <label className="block font-medium mb-1">Motivo principal</label>
                <select
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value as ReasonCategory)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                >
                  <option value="clinica_geral">Clínica Geral</option>
                  <option value="emagrecimento">Emagrecimento com saúde</option>
                  <option value="hormonal_menopausa">Saúde hormonal e menopausa</option>
                  <option value="checkup_exames">Check-up e exames</option>
                  <option value="medicamentos_suplementos">Medicamentos e suplementos</option>
                </select>
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Observação administrativa curta</label>
              <input
                type="text"
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Ex.: agendado pelo WhatsApp da clínica"
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="panel-outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Confirmar Agendamento</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};
