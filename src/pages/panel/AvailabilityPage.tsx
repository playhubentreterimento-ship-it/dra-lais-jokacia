// ============================================================================
// Tela "Disponibilidade & Feriados" (`/painel/disponibilidade`)
// Três áreas completas + Feriados + Detector de Conflitos antes de salvar:
//   1. Semana padrão: múltiplos intervalos por dia, Online/Presencial/Ambos, ativar/desativar dia.
//   2. Parâmetros: durações por tipo, buffer, antecedência mínima, horizonte máximo, limite diário, prazo cancelamento.
//   3. Exceções & Feriados: bloqueio de dia/horário, horário extra, período (férias/congresso),
//      calendário visual claro do que está aberto/fechado e feriados nacionais gerados por algoritmo +
//      adição manual de feriados estaduais (MS) e municipais (Dourados) com escolha por feriado.
//   4. Conflitos: avisa antes de salvar, lista consultas afetadas e oferece botão WhatsApp de remarcação.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Save,
  CalendarOff,
  CalendarPlus,
  AlertTriangle,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { PanelLayout } from '../../components/panel/PanelLayout';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '../../components/ui/primitives';
import { clinicApi } from '../../lib/clinicApi';
import { detectConflictingAppointments } from '../../lib/scheduling';
import { formatInClinicTz, getClinicDateString, getClinicDayOfWeek } from '../../lib/timezone';
import { buildPatientNotificationWhatsAppUrl } from '../../lib/messaging';
import type {
  Appointment,
  AppointmentType,
  AvailabilityException,
  AvailabilityRule,
  HolidayItem,
  HolidayPolicy,
  HolidayScope,
} from '../../types/domain';

const WEEKDAYS = [
  { dow: 1, name: 'Segunda-feira' },
  { dow: 2, name: 'Terça-feira' },
  { dow: 3, name: 'Quarta-feira' },
  { dow: 4, name: 'Quinta-feira' },
  { dow: 5, name: 'Sexta-feira' },
  { dow: 6, name: 'Sábado' },
  { dow: 0, name: 'Domingo' },
];

const MONTHS_PT = [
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

export const AvailabilityPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: bundle } = useQuery({
    queryKey: ['panel-availability-bundle'],
    queryFn: () => clinicApi.getAvailabilityBundle(),
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
  });

  const { data: msgTemplates = [] } = useQuery({
    queryKey: ['panel-msg-templates'],
    queryFn: () => clinicApi.listMessageTemplates(),
  });

  const [draftRules, setDraftRules] = useState<AvailabilityRule[]>([]);
  const [draftTypes, setDraftTypes] = useState<AppointmentType[]>([]);
  const [paramsForm, setParamsForm] = useState({
    buffer_minutes: 10,
    min_advance_hours: 4,
    max_horizon_days: 45,
    daily_limit: 8,
    cancellation_deadline_hours: 24,
    presencial_return_days: 15,
  });

  // Exceção form
  const [excKind, setExcKind] = useState<'bloqueio' | 'extra'>('bloqueio');
  const [excTitle, setExcTitle] = useState('');
  const [excStart, setExcStart] = useState(getClinicDateString());
  const [excEnd, setExcEnd] = useState(getClinicDateString());
  const [excFullDay, setExcFullDay] = useState(true);
  const [excStartTime, setExcStartTime] = useState('08:00');
  const [excEndTime, setExcEndTime] = useState('12:00');
  const [excModality, setExcModality] = useState<'online' | 'presencial' | 'ambos'>('ambos');

  // Novo feriado estadual/municipal
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holScope, setHolScope] = useState<HolidayScope>('municipal');
  const [holPolicy, setHolPolicy] = useState<HolidayPolicy>('nao_atender');

  // Calendário de visualização geral
  const today = getClinicDateString();
  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m };
  });

  // Modal de conflito antes de salvar
  const [conflictModal, setConflictModal] = useState<{
    open: boolean;
    affected: Appointment[];
    onProceed: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (bundle) {
      setDraftRules(bundle.rules);
      setDraftTypes(bundle.appointmentTypes);
      setParamsForm({
        buffer_minutes: bundle.settings.buffer_minutes,
        min_advance_hours: bundle.settings.min_advance_hours,
        max_horizon_days: bundle.settings.max_horizon_days,
        daily_limit: bundle.settings.daily_limit,
        cancellation_deadline_hours: bundle.settings.cancellation_deadline_hours,
        presencial_return_days: bundle.settings.presencial_return_days,
      });
    }
  }, [bundle]);

  const rescheduleTemplate = msgTemplates.find((m) => m.slug === 'remarcacao');

  const guardWithConflictCheck = async (
    candidate: {
      rules?: AvailabilityRule[];
      exceptions?: AvailabilityException[];
      holidays?: HolidayItem[];
    },
    commitFn: () => Promise<void>
  ) => {
    if (!bundle) return;
    const conflicts = detectConflictingAppointments({
      appointments,
      rules: candidate.rules ?? draftRules,
      exceptions: candidate.exceptions ?? bundle.exceptions,
      holidays: candidate.holidays ?? bundle.holidays,
    });

    if (conflicts.length > 0) {
      setConflictModal({
        open: true,
        affected: conflicts,
        onProceed: commitFn,
      });
      return;
    }

    await commitFn();
  };

  const handleSaveRules = async () => {
    await guardWithConflictCheck({ rules: draftRules }, async () => {
      try {
        await clinicApi.saveAvailabilityRules(draftRules);
        await queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
        await queryClient.invalidateQueries({ queryKey: ['public-availability-bundle'] });
        toast({ title: 'Semana padrão atualizada com sucesso' });
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Erro ao salvar horários',
          description: err instanceof Error ? err.message : '',
        });
      }
    });
  };

  const handleSaveParameters = async () => {
    try {
      await clinicApi.updateAppointmentTypes(draftTypes);
      await clinicApi.updateSettings(paramsForm);
      await queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
      await queryClient.invalidateQueries({ queryKey: ['clinic-settings'] });
      toast({ title: 'Parâmetros e durações salvos' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível salvar parâmetros',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleAddException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || !excTitle.trim()) return;
    const candidateExc: AvailabilityException = {
      id: 'temp-exc',
      kind: excKind,
      title: excTitle.trim(),
      start_date: excStart,
      end_date: excEnd,
      full_day: excKind === 'extra' ? false : excFullDay,
      start_time: excKind === 'extra' || !excFullDay ? excStartTime : null,
      end_time: excKind === 'extra' || !excFullDay ? excEndTime : null,
      modality: excModality,
      notes: null,
    };

    await guardWithConflictCheck(
      { exceptions: [...bundle.exceptions, candidateExc] },
      async () => {
        try {
          await clinicApi.upsertException({
            kind: candidateExc.kind,
            title: candidateExc.title,
            start_date: candidateExc.start_date,
            end_date: candidateExc.end_date,
            full_day: candidateExc.full_day,
            start_time: candidateExc.start_time,
            end_time: candidateExc.end_time,
            modality: candidateExc.modality,
            notes: null,
          });
          setExcTitle('');
          await queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
          toast({
            title:
              excKind === 'bloqueio'
                ? 'Bloqueio registrado na agenda'
                : 'Horário extra aberto na agenda',
          });
        } catch (err) {
          toast({
            variant: 'error',
            title: 'Erro na exceção',
            description: err instanceof Error ? err.message : '',
          });
        }
      }
    );
  };

  const handleUpdateHolidayPolicy = async (
    holiday: HolidayItem,
    policy: HolidayPolicy,
    specialStart?: string | null,
    specialEnd?: string | null
  ) => {
    if (!bundle) return;
    const updatedHoliday: HolidayItem = {
      ...holiday,
      policy,
      special_start_time:
        policy === 'especial' ? specialStart ?? holiday.special_start_time ?? '08:00' : null,
      special_end_time:
        policy === 'especial' ? specialEnd ?? holiday.special_end_time ?? '12:00' : null,
      special_modality: policy === 'especial' ? holiday.special_modality ?? 'ambos' : null,
    };

    const nextHolidays = bundle.holidays.map((h) => (h.id === holiday.id ? updatedHoliday : h));

    await guardWithConflictCheck({ holidays: nextHolidays }, async () => {
      try {
        await clinicApi.upsertHoliday(updatedHoliday);
        await queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
        toast({ title: `Feriado "${holiday.name}" atualizado` });
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Erro ao atualizar feriado',
          description: err instanceof Error ? err.message : '',
        });
      }
    });
  };

  const handleCreateManualHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || !holDate || !holName.trim()) return;
    const newHol: HolidayItem = {
      id: `manual-${holDate}`,
      holiday_date: holDate,
      name: holName.trim(),
      scope: holScope,
      source: 'manual',
      policy: holPolicy,
      special_start_time: holPolicy === 'especial' ? '08:00' : null,
      special_end_time: holPolicy === 'especial' ? '12:00' : null,
      special_modality: 'ambos',
    };

    await guardWithConflictCheck({ holidays: [...bundle.holidays, newHol] }, async () => {
      try {
        await clinicApi.upsertHoliday({
          holiday_date: newHol.holiday_date,
          name: newHol.name,
          scope: newHol.scope,
          source: 'manual',
          policy: newHol.policy,
          special_start_time: newHol.special_start_time,
          special_end_time: newHol.special_end_time,
          special_modality: newHol.special_modality,
        });
        setHolName('');
        setHolDate('');
        await queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
        toast({ title: 'Feriado local adicionado' });
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Erro ao adicionar feriado',
          description: err instanceof Error ? err.message : '',
        });
      }
    });
  };

  // Visualização mensal do que está aberto / fechado / feriado / horário extra
  const calendarPreview = useMemo(() => {
    if (!bundle) return [];
    const firstDate = `${calMonth.year}-${String(calMonth.month).padStart(2, '0')}-01`;
    const totalDays = new Date(Date.UTC(calMonth.year, calMonth.month, 0)).getUTCDate();
    const startDow = getClinicDayOfWeek(firstDate);
    const cells: Array<
      | null
      | {
          dateStr: string;
          day: number;
          state: 'aberto' | 'fechado' | 'feriado_fechado' | 'especial_extra';
          label: string;
        }
    > = [];

    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${calMonth.year}-${String(calMonth.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = getClinicDayOfWeek(dateStr);
      const fullBlock = bundle.exceptions.find(
        (ex) => ex.kind === 'bloqueio' && ex.full_day && dateStr >= ex.start_date && dateStr <= ex.end_date
      );
      const extra = bundle.exceptions.find(
        (ex) => ex.kind === 'extra' && dateStr >= ex.start_date && dateStr <= ex.end_date
      );
      const holiday = bundle.holidays.find((h) => h.holiday_date === dateStr);
      const hasRule = draftRules.some((r) => r.is_active && r.day_of_week === dow);

      if (fullBlock) {
        cells.push({ dateStr, day: d, state: 'fechado', label: fullBlock.title });
      } else if (holiday && holiday.policy === 'nao_atender') {
        cells.push({ dateStr, day: d, state: 'feriado_fechado', label: holiday.name });
      } else if ((holiday && holiday.policy === 'especial') || extra) {
        cells.push({
          dateStr,
          day: d,
          state: 'especial_extra',
          label: holiday?.name || extra?.title || 'Horário especial',
        });
      } else if (hasRule) {
        cells.push({ dateStr, day: d, state: 'aberto', label: 'Atendimento normal' });
      } else {
        cells.push({ dateStr, day: d, state: 'fechado', label: 'Sem expediente' });
      }
    }
    return cells;
  }, [bundle, calMonth, draftRules]);

  if (!bundle) return null;

  return (
    <PanelLayout
      title="Disponibilidade & Regras de Atendimento"
      subtitle="Gerencie sua semana padrão, durações, bloqueios/férias e feriados no fuso de Dourados-MS"
    >
      <Tabs defaultValue="semana" className="space-y-6">
        <TabsList>
          <TabsTrigger value="semana">1. Semana Padrão</TabsTrigger>
          <TabsTrigger value="parametros">2. Parâmetros & Durações</TabsTrigger>
          <TabsTrigger value="excecoes">3. Exceções, Férias & Calendário</TabsTrigger>
          <TabsTrigger value="feriados">4. Feriados ({bundle.holidays.length})</TabsTrigger>
        </TabsList>

        {/* ÁREA 1: SEMANA PADRÃO */}
        <TabsContent value="semana" className="space-y-4">
          <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6DA] dark:border-white/10 pb-4">
              <div>
                <h2 className="font-serif text-2xl font-medium">Grade Semanal Padrão</h2>
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  Adicione um ou mais turnos por dia e defina se atende Online, Presencial ou Ambos.
                </p>
              </div>
              <Button onClick={handleSaveRules}>
                <Save className="h-4 w-4" />
                <span>Salvar Semana Padrão</span>
              </Button>
            </div>

            <div className="space-y-4">
              {WEEKDAYS.map(({ dow, name }) => {
                const dayRules = draftRules.filter((r) => r.day_of_week === dow);
                const isDayActive = dayRules.some((r) => r.is_active);

                const toggleDay = (checked: boolean) => {
                  if (dayRules.length === 0 && checked) {
                    setDraftRules((prev) => [
                      ...prev,
                      {
                        id: `new-${dow}-${Date.now()}`,
                        day_of_week: dow,
                        start_time: '08:00',
                        end_time: '12:00',
                        modality: 'ambos',
                        is_active: true,
                      },
                    ]);
                  } else {
                    setDraftRules((prev) =>
                      prev.map((r) => (r.day_of_week === dow ? { ...r, is_active: checked } : r))
                    );
                  }
                };

                const addInterval = () => {
                  setDraftRules((prev) => [
                    ...prev,
                    {
                      id: `new-${dow}-${Date.now()}`,
                      day_of_week: dow,
                      start_time: dayRules.length === 0 ? '08:00' : '14:00',
                      end_time: dayRules.length === 0 ? '12:00' : '18:00',
                      modality: 'ambos',
                      is_active: true,
                    },
                  ]);
                };

                return (
                  <div
                    key={dow}
                    className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0]/70 dark:bg-[#13110F] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Switch
                          checked={isDayActive}
                          onCheckedChange={toggleDay}
                          ariaLabel={`Ativar ${name}`}
                        />
                        <span className="font-semibold text-sm">{name}</span>
                        {!isDayActive && <Badge tone="neutral">Dia fechado</Badge>}
                      </div>
                      <Button variant="panel-outline" size="sm" onClick={addInterval}>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar intervalo</span>
                      </Button>
                    </div>

                    {dayRules.length > 0 && (
                      <div className="mt-3 space-y-2.5">
                        {dayRules.map((rule) => (
                          <div
                            key={rule.id}
                            className={`flex flex-wrap items-center gap-2.5 rounded-xl border bg-white dark:bg-[#191613] p-3 ${
                              rule.is_active
                                ? 'border-[#E2D6C5] dark:border-gold/20'
                                : 'opacity-50 border-dashed border-[#D8CCBE]'
                            }`}
                          >
                            <input
                              type="time"
                              aria-label="Início do intervalo"
                              value={rule.start_time.slice(0, 5)}
                              onChange={(e) =>
                                setDraftRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id ? { ...r, start_time: e.target.value } : r
                                  )
                                )
                              }
                              className="rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-transparent px-2.5 py-1.5 text-xs font-medium"
                            />
                            <span className="text-xs text-[#6B5F55]">até</span>
                            <input
                              type="time"
                              aria-label="Fim do intervalo"
                              value={rule.end_time.slice(0, 5)}
                              onChange={(e) =>
                                setDraftRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id ? { ...r, end_time: e.target.value } : r
                                  )
                                )
                              }
                              className="rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-transparent px-2.5 py-1.5 text-xs font-medium"
                            />

                            <select
                              aria-label="Modalidade do turno"
                              value={rule.modality}
                              onChange={(e) =>
                                setDraftRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id
                                      ? {
                                          ...r,
                                          modality: e.target.value as
                                            | 'online'
                                            | 'presencial'
                                            | 'ambos',
                                        }
                                      : r
                                  )
                                )
                              }
                              className="rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#191613] px-3 py-1.5 text-xs font-medium"
                            >
                              <option value="online">Apenas Online</option>
                              <option value="presencial">Apenas Presencial (Dourados)</option>
                              <option value="ambos">Ambos (Online e Presencial)</option>
                            </select>

                            <button
                              type="button"
                              aria-label="Remover intervalo"
                              onClick={() =>
                                setDraftRules((prev) => prev.filter((r) => r.id !== rule.id))
                              }
                              className="ml-auto rounded-lg p-1.5 text-[#9E3B3B] hover:bg-red-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </TabsContent>

        {/* ÁREA 2: PARÂMETROS E DURAÇÕES */}
        <TabsContent value="parametros" className="space-y-6">
          <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6DA] dark:border-white/10 pb-4">
              <div>
                <h2 className="font-serif text-2xl font-medium">
                  Durações por Tipo e Regras de Agendamento
                </h2>
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  Valores internos são opcionais e nunca aparecem nas páginas públicas.
                </p>
              </div>
              <Button onClick={handleSaveParameters}>
                <Save className="h-4 w-4" />
                <span>Salvar Parâmetros</span>
              </Button>
            </div>

            {/* Tipos de consulta */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B5F55]">
                Duração por tipo de consulta
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {draftTypes.map((tp) => (
                  <div
                    key={tp.id}
                    className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{tp.name}</span>
                      {tp.is_return && <Badge tone="rose">Retorno</Badge>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#6B5F55] mb-1">
                          Duração (minutos)
                        </label>
                        <input
                          type="number"
                          min={15}
                          max={180}
                          step={5}
                          value={tp.duration_minutes}
                          onChange={(e) =>
                            setDraftTypes((prev) =>
                              prev.map((item) =>
                                item.id === tp.id
                                  ? { ...item, duration_minutes: Number(e.target.value) || 30 }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#191613] px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#6B5F55] mb-1">
                          Valor interno opcional (R$)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Privado"
                          value={
                            tp.internal_price_cents != null ? tp.internal_price_cents / 100 : ''
                          }
                          onChange={(e) =>
                            setDraftTypes((prev) =>
                              prev.map((item) =>
                                item.id === tp.id
                                  ? {
                                      ...item,
                                      internal_price_cents:
                                        e.target.value === ''
                                          ? null
                                          : Math.round(Number(e.target.value) * 100),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#191613] px-3 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Parâmetros gerais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {[
                {
                  key: 'buffer_minutes' as const,
                  label: 'Intervalo (buffer) entre consultas (min)',
                  min: 0,
                  max: 120,
                },
                {
                  key: 'min_advance_hours' as const,
                  label: 'Antecedência mínima p/ agendar (horas)',
                  min: 0,
                  max: 168,
                },
                {
                  key: 'max_horizon_days' as const,
                  label: 'Horizonte máximo aberto (dias)',
                  min: 1,
                  max: 365,
                },
                {
                  key: 'daily_limit' as const,
                  label: 'Limite máximo de consultas por dia',
                  min: 1,
                  max: 50,
                },
                {
                  key: 'cancellation_deadline_hours' as const,
                  label: 'Prazo online p/ remarcar/cancelar (horas)',
                  min: 0,
                  max: 168,
                },
                {
                  key: 'presencial_return_days' as const,
                  label: 'Janela de retorno presencial (dias)',
                  min: 1,
                  max: 60,
                },
              ].map((field) => (
                <div
                  key={field.key}
                  className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 p-3.5"
                >
                  <label className="block text-xs font-medium text-[#6B5F55] dark:text-[#B8AE9F] mb-1.5">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    value={paramsForm[field.key]}
                    onChange={(e) =>
                      setParamsForm((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm font-semibold"
                  />
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ÁREA 3: EXCEÇÕES, FÉRIAS E CALENDÁRIO VISUAL */}
        <TabsContent value="excecoes" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Formulário de Nova Exceção */}
            <form
              onSubmit={handleAddException}
              className="lg:col-span-5 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-4"
            >
              <h2 className="font-serif text-2xl font-medium">Nova Exceção ou Período</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setExcKind('bloqueio')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                    excKind === 'bloqueio'
                      ? 'border-[#9E3B3B] bg-[#9E3B3B]/10 text-[#9E3B3B]'
                      : 'border-[#D8CCBE] text-[#6B5F55]'
                  }`}
                >
                  <CalendarOff className="h-4 w-4" />
                  Bloquear Dia / Férias
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExcKind('extra');
                    setExcFullDay(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                    excKind === 'extra'
                      ? 'border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-[#D8CCBE] text-[#6B5F55]'
                  }`}
                >
                  <CalendarPlus className="h-4 w-4" />
                  Abrir Horário Extra
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Motivo / Identificação *</label>
                <input
                  type="text"
                  required
                  value={excTitle}
                  onChange={(e) => setExcTitle(e.target.value)}
                  placeholder={
                    excKind === 'bloqueio'
                      ? 'Ex.: Congresso de Endocrinologia / Férias'
                      : 'Ex.: Sábado especial de atendimentos'
                  }
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Data inicial</label>
                  <input
                    type="date"
                    required
                    value={excStart}
                    onChange={(e) => {
                      setExcStart(e.target.value);
                      if (excEnd < e.target.value) setExcEnd(e.target.value);
                    }}
                    className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Data final</label>
                  <input
                    type="date"
                    required
                    min={excStart}
                    value={excEnd}
                    onChange={(e) => setExcEnd(e.target.value)}
                    className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {excKind === 'bloqueio' && (
                <div className="flex items-center justify-between rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5">
                  <span className="text-xs font-medium">Bloquear o(s) dia(s) inteiro(s)</span>
                  <Switch checked={excFullDay} onCheckedChange={setExcFullDay} />
                </div>
              )}

              {(!excFullDay || excKind === 'extra') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Das</label>
                    <input
                      type="time"
                      value={excStartTime}
                      onChange={(e) => setExcStartTime(e.target.value)}
                      className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Até</label>
                    <input
                      type="time"
                      value={excEndTime}
                      onChange={(e) => setExcEndTime(e.target.value)}
                      className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {excKind === 'extra' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Formato do horário extra</label>
                  <select
                    value={excModality}
                    onChange={(e) =>
                      setExcModality(e.target.value as 'online' | 'presencial' | 'ambos')
                    }
                    className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                  >
                    <option value="ambos">Ambos (Online e Presencial)</option>
                    <option value="online">Apenas Online</option>
                    <option value="presencial">Apenas Presencial</option>
                  </select>
                </div>
              )}

              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                <span>Registrar na Agenda</span>
              </Button>

              {/* Lista de exceções cadastradas */}
              {bundle.exceptions.length > 0 && (
                <div className="pt-3 border-t border-[#EFE6DA] dark:border-white/10 space-y-2">
                  <p className="text-xs font-semibold text-[#6B5F55]">Exceções ativas</p>
                  {bundle.exceptions.map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={ex.kind === 'bloqueio' ? 'rose' : 'emerald'}>
                            {ex.kind === 'bloqueio' ? 'Bloqueio' : 'Extra'}
                          </Badge>
                          <span className="font-semibold">{ex.title}</span>
                        </div>
                        <p className="text-[11px] text-[#6B5F55] mt-0.5">
                          {ex.start_date.split('-').reverse().join('/')} até{' '}
                          {ex.end_date.split('-').reverse().join('/')}
                          {!ex.full_day && ex.start_time
                            ? ` (${ex.start_time.slice(0, 5)}–${ex.end_time?.slice(0, 5)})`
                            : ' (Dia todo)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await clinicApi.deleteException(ex.id);
                          queryClient.invalidateQueries({ queryKey: ['panel-availability-bundle'] });
                        }}
                        className="text-[#9E3B3B] p-1 hover:bg-red-500/10 rounded"
                        aria-label="Excluir exceção"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Calendário Visual Claro do que está Aberto e Fechado */}
            <div className="lg:col-span-7 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-serif text-2xl font-medium">Mapa Mensal de Abertura</h2>
                  <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                    Visualize rapidamente dias abertos, fechados, férias e feriados.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="panel-outline"
                    size="icon"
                    onClick={() =>
                      setCalMonth((p) =>
                        p.month === 1 ? { year: p.year - 1, month: 12 } : { year: p.year, month: p.month - 1 }
                      )
                    }
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="font-serif text-lg font-medium min-w-[135px] text-center">
                    {MONTHS_PT[calMonth.month - 1]} {calMonth.year}
                  </span>
                  <Button
                    variant="panel-outline"
                    size="icon"
                    onClick={() =>
                      setCalMonth((p) =>
                        p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 }
                      )
                    }
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#6B5F55] mb-2">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarPreview.map((cell, i) => {
                  if (!cell) return <div key={`e-${i}`} className="h-16" />;
                  const styles = {
                    aberto:
                      'border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200',
                    fechado:
                      'border-[#E5DACB] dark:border-white/10 bg-[#F5EFE7] dark:bg-white/5 text-[#8D7F73]',
                    feriado_fechado:
                      'border-[#D9B6AA] bg-[#E9CFC6]/45 text-[#6F3A30] dark:text-rose-200',
                    especial_extra:
                      'border-[#D4B98A] bg-[#D4B98A]/25 text-[#6E5120] dark:text-gold-light',
                  }[cell.state];

                  return (
                    <div
                      key={cell.dateStr}
                      title={cell.label}
                      className={`h-16 rounded-xl border p-1.5 flex flex-col justify-between text-left ${styles}`}
                    >
                      <span className="text-xs font-bold">{cell.day}</span>
                      <span className="text-[10px] leading-tight line-clamp-2">{cell.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-[#6B5F55] dark:text-[#B8AE9F]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/60" /> Aberto
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D4B98A]" /> Horário especial / extra
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D99B8C]" /> Feriado sem atendimento
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#CFC3B4]" /> Fechado / bloqueado
                </span>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ÁREA 4: FERIADOS NACIONAIS (ALGORITMO) + ESTADUAIS (MS) / MUNICIPAIS (DOURADOS) */}
        <TabsContent value="feriados" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateManualHoliday}
              className="lg:col-span-4 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-4 self-start"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#A88B5A]" />
                <h2 className="font-serif text-xl font-medium">
                  Adicionar Feriado Estadual / Municipal
                </h2>
              </div>
              <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                Os feriados nacionais (inclusive Carnaval, Sexta-feira Santa e Corpus Christi) já são
                calculados automaticamente por algoritmo. Cadastre abaixo datas de Mato Grosso do Sul
                ou Dourados conforme seu calendário anual.
              </p>

              <div>
                <label className="block text-xs font-medium mb-1">Data *</label>
                <input
                  type="date"
                  required
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Nome do feriado *</label>
                <input
                  type="text"
                  required
                  value={holName}
                  onChange={(e) => setHolName(e.target.value)}
                  placeholder="Ex.: Aniversário de Dourados / Divisão do Estado MS"
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Abrangência</label>
                  <select
                    value={holScope}
                    onChange={(e) => setHolScope(e.target.value as HolidayScope)}
                    className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-2.5 py-2 text-xs"
                  >
                    <option value="municipal">Municipal (Dourados)</option>
                    <option value="estadual">Estadual (MS)</option>
                    <option value="nacional">Nacional</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Como atender</label>
                  <select
                    value={holPolicy}
                    onChange={(e) => setHolPolicy(e.target.value as HolidayPolicy)}
                    className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-2.5 py-2 text-xs"
                  >
                    <option value="nao_atender">Não atender</option>
                    <option value="normal">Atender normalmente</option>
                    <option value="especial">Horário especial</option>
                  </select>
                </div>
              </div>

              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                <span>Adicionar Feriado</span>
              </Button>
            </form>

            <div className="lg:col-span-8 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3">
              <h2 className="font-serif text-2xl font-medium">
                Feriados Calculados & Cadastrados
              </h2>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {bundle.holidays.map((hol) => (
                  <div
                    key={hol.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0]/75 dark:bg-[#13110F] p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">
                          {hol.holiday_date.split('-').reverse().join('/')} — {hol.name}
                        </span>
                        <Badge tone={hol.source === 'algoritmo' ? 'gold' : 'rose'}>
                          {hol.scope}
                        </Badge>
                      </div>
                      {hol.policy === 'especial' && (
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span>Horário especial:</span>
                          <input
                            type="time"
                            value={(hol.special_start_time ?? '08:00').slice(0, 5)}
                            onChange={(e) =>
                              handleUpdateHolidayPolicy(
                                hol,
                                'especial',
                                e.target.value,
                                hol.special_end_time ?? '12:00'
                              )
                            }
                            className="rounded border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2 py-1"
                          />
                          <span>às</span>
                          <input
                            type="time"
                            value={(hol.special_end_time ?? '12:00').slice(0, 5)}
                            onChange={(e) =>
                              handleUpdateHolidayPolicy(
                                hol,
                                'especial',
                                hol.special_start_time ?? '08:00',
                                e.target.value
                              )
                            }
                            className="rounded border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2 py-1"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Regra para ${hol.name}`}
                        value={hol.policy}
                        onChange={(e) =>
                          handleUpdateHolidayPolicy(hol, e.target.value as HolidayPolicy)
                        }
                        className="rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-white dark:bg-[#191613] px-3 py-1.5 text-xs font-medium"
                      >
                        <option value="nao_atender">Não atender</option>
                        <option value="normal">Atender normalmente</option>
                        <option value="especial">Atender em horário especial</option>
                      </select>

                      {hol.source === 'manual' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await clinicApi.deleteManualHoliday(hol.id);
                            queryClient.invalidateQueries({
                              queryKey: ['panel-availability-bundle'],
                            });
                          }}
                          className="rounded-lg p-1.5 text-[#9E3B3B] hover:bg-red-500/10"
                          aria-label="Remover feriado manual"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* MODAL DE ALERTA DE CONFLITO COM CONSULTAS JÁ MARCADAS */}
      <Dialog
        open={Boolean(conflictModal?.open)}
        onOpenChange={(open) => {
          if (!open) setConflictModal(null);
        }}
      >
        <DialogContent
          title="Atenção: consultas já marcadas serão afetadas"
          description="As consultas abaixo estão agendadas em horários que ficariam fechados com esta mudança. Envie o convite de remarcação ou confirme o salvamento."
        >
          {conflictModal && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 p-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Encontramos <strong>{conflictModal.affected.length}</strong> consulta(s) ativa(s)
                  em conflito com a nova disponibilidade.
                </span>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2.5">
                {conflictModal.affected.map((ap) => (
                  <div
                    key={ap.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5DACB] dark:border-gold/20 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{ap.patient?.full_name || 'Paciente'}</p>
                      <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                        {formatInClinicTz(ap.starts_at, "dd/MM/yyyy 'às' HH:mm")} · #{ap.booking_code}
                      </p>
                    </div>
                    {ap.patient && (
                      <a
                        href={buildPatientNotificationWhatsAppUrl({
                          patient: ap.patient,
                          appointment: ap,
                          template: rescheduleTemplate,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button size="sm" variant="panel-outline" type="button">
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Enviar remarcação</span>
                        </Button>
                      </a>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button variant="panel-outline" onClick={() => setConflictModal(null)}>
                  Revisar alteração
                </Button>
                <Button
                  variant="panel-primary"
                  onClick={async () => {
                    const fn = conflictModal.onProceed;
                    setConflictModal(null);
                    await fn();
                  }}
                >
                  Salvar mesmo assim
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};
