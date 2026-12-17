// ============================================================================
// Motor Determinístico de Cálculo de Horários Disponíveis & Detector de Conflitos
// Espelha exatamente a função SQL `public.get_available_slots` em America/Campo_Grande.
// Usado para:
//   1. Pré-visualização de impacto/conflito na tela de Disponibilidade antes de salvar;
//   2. Execução transacional fiel no repositório local/demo e testes unitários/integração.
// ============================================================================

import {
  addCalendarDays,
  clinicLocalToUtc,
  eachCalendarDay,
  getClinicDateString,
  getClinicDayOfWeek,
  minutesToTime,
  timeToMinutes,
} from './timezone';
import { mergeGeneratedNationalHolidays } from './holidays';
import type {
  Appointment,
  AppointmentType,
  AvailabilityException,
  AvailabilityRule,
  AvailableSlot,
  BookingModality,
  ClinicSettings,
  HolidayItem,
  SlotHold,
} from '../types/domain';

export interface ComputeSlotsInput {
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
  modality: BookingModality;
  isReturn?: boolean;
  sessionToken?: string | null;
  excludeAppointmentId?: string | null;
  nowUtc?: Date;
  settings: ClinicSettings;
  appointmentTypes: AppointmentType[];
  rules: AvailabilityRule[];
  exceptions: AvailabilityException[];
  holidays: HolidayItem[];
  appointments: Appointment[];
  slotHolds: SlotHold[];
  ignoreAgendaAbertaCheck?: boolean; // true apenas no painel interno da médica
}

function intervalsOverlap(aStartMs: number, aEndMs: number, bStartMs: number, bEndMs: number): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

function modalityMatches(
  requested: BookingModality,
  windowModality: 'online' | 'presencial' | 'ambos'
): boolean {
  if (requested === 'a_definir') return true;
  if (windowModality === 'ambos') return true;
  return windowModality === requested;
}

export function resolveDurationMinutes(
  modality: BookingModality,
  isReturn: boolean,
  appointmentTypes: AppointmentType[]
): number {
  const active = appointmentTypes.filter((t) => t.is_active && t.is_return === isReturn);
  const exact = active.find((t) => t.modality === modality);
  if (exact) return exact.duration_minutes;
  const fallback = active.find(
    (t) => t.modality === 'ambos' || t.modality === 'a_definir' || t.modality === 'online'
  );
  if (fallback) return fallback.duration_minutes;
  return isReturn ? 30 : 50;
}

export function computeAvailableSlots(input: ComputeSlotsInput): AvailableSlot[] {
  const {
    startDate,
    endDate,
    modality,
    isReturn = false,
    sessionToken = null,
    excludeAppointmentId = null,
    nowUtc = new Date(),
    settings,
    appointmentTypes,
    rules,
    exceptions,
    holidays,
    appointments,
    slotHolds,
    ignoreAgendaAbertaCheck = false,
  } = input;

  if (!ignoreAgendaAbertaCheck && !settings.agenda_aberta) {
    return [];
  }

  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  const years = startYear === endYear ? [startYear] : [startYear, endYear];
  const allHolidays = mergeGeneratedNationalHolidays(holidays, years);

  const durationMin = resolveDurationMinutes(modality, isReturn, appointmentTypes);
  const bufferMin = settings.buffer_minutes ?? 10;
  const stepMin = durationMin + bufferMin;

  const minAllowedMs = nowUtc.getTime() + settings.min_advance_hours * 3600 * 1000;
  const todayClinic = getClinicDateString(nowUtc);
  const maxAllowedDate = addCalendarDays(todayClinic, settings.max_horizon_days);

  const effectiveStart = startDate > todayClinic ? startDate : todayClinic;
  const effectiveEnd = endDate < maxAllowedDate ? endDate : maxAllowedDate;
  if (effectiveStart > effectiveEnd) return [];

  const activeAppointments = appointments.filter(
    (a) =>
      (a.status === 'solicitada' || a.status === 'confirmada') &&
      (!excludeAppointmentId || a.id !== excludeAppointmentId)
  );

  const nowMs = nowUtc.getTime();
  const activeHolds = slotHolds.filter(
    (h) =>
      new Date(h.expires_at).getTime() > nowMs &&
      (!sessionToken || h.session_token !== sessionToken)
  );

  const slots: AvailableSlot[] = [];

  for (const day of eachCalendarDay(effectiveStart, effectiveEnd)) {
    // 1. Bloqueio de dia inteiro (férias, congresso, bloqueio total)
    const hasFullDayBlock = exceptions.some(
      (ex) =>
        ex.kind === 'bloqueio' &&
        ex.full_day &&
        day >= ex.start_date &&
        day <= ex.end_date
    );
    if (hasFullDayBlock) continue;

    // 2. Limite diário de consultas ativas no fuso America/Campo_Grande
    const bookedCountOnDay = activeAppointments.filter(
      (ap) => getClinicDateString(ap.starts_at) === day
    ).length;
    if (bookedCountOnDay >= settings.daily_limit) continue;

    // 3. Feriado do dia
    const dayHolidays = allHolidays.filter((h) => h.holiday_date === day);
    const blockingHoliday = dayHolidays.find((h) => h.policy === 'nao_atender');
    if (blockingHoliday) continue;

    const specialHoliday = dayHolidays.find((h) => h.policy === 'especial');
    const dow = getClinicDayOfWeek(day);

    const windows: Array<{
      startTime: string;
      endTime: string;
      modality: 'online' | 'presencial' | 'ambos';
    }> = [];

    if (specialHoliday && specialHoliday.special_start_time && specialHoliday.special_end_time) {
      windows.push({
        startTime: specialHoliday.special_start_time.slice(0, 5),
        endTime: specialHoliday.special_end_time.slice(0, 5),
        modality: specialHoliday.special_modality ?? 'ambos',
      });
    } else {
      for (const rule of rules) {
        if (rule.is_active && rule.day_of_week === dow) {
          windows.push({
            startTime: rule.start_time.slice(0, 5),
            endTime: rule.end_time.slice(0, 5),
            modality: rule.modality,
          });
        }
      }
    }

    // Horários extras abertos fora da rotina neste dia
    for (const ex of exceptions) {
      if (
        ex.kind === 'extra' &&
        day >= ex.start_date &&
        day <= ex.end_date
      ) {
        const st = ex.full_day ? '08:00' : (ex.start_time ?? '08:00').slice(0, 5);
        const et = ex.full_day ? '18:00' : (ex.end_time ?? '18:00').slice(0, 5);
        windows.push({
          startTime: st,
          endTime: et,
          modality: ex.modality,
        });
      }
    }

    // Bloqueios parciais do dia
    const partialBlocks = exceptions
      .filter(
        (ex) =>
          ex.kind === 'bloqueio' &&
          !ex.full_day &&
          ex.start_time &&
          ex.end_time &&
          day >= ex.start_date &&
          day <= ex.end_date
      )
      .map((ex) => ({
        startMs: clinicLocalToUtc(day, ex.start_time!.slice(0, 5)).getTime(),
        endMs: clinicLocalToUtc(day, ex.end_time!.slice(0, 5)).getTime(),
      }));

    const seenStartMs = new Set<number>();

    for (const win of windows) {
      if (!modalityMatches(modality, win.modality)) continue;

      let cursorMin = timeToMinutes(win.startTime);
      const winEndMin = timeToMinutes(win.endTime);

      while (cursorMin + durationMin <= winEndMin) {
        const localTime = minutesToTime(cursorMin);
        const slotStartUtc = clinicLocalToUtc(day, localTime);
        const slotStartMs = slotStartUtc.getTime();
        const slotEndMs = slotStartMs + durationMin * 60 * 1000;

        if (!seenStartMs.has(slotStartMs) && slotStartMs >= minAllowedMs) {
          const blockedByPartial = partialBlocks.some((blk) =>
            intervalsOverlap(slotStartMs, slotEndMs, blk.startMs, blk.endMs)
          );

          const blockedByAppointment = activeAppointments.some((ap) => {
            const apStart = new Date(ap.starts_at).getTime() - bufferMin * 60 * 1000;
            const apEnd = new Date(ap.ends_at).getTime() + bufferMin * 60 * 1000;
            return intervalsOverlap(slotStartMs, slotEndMs, apStart, apEnd);
          });

          const blockedByHold = activeHolds.some((h) =>
            intervalsOverlap(
              slotStartMs,
              slotEndMs,
              new Date(h.starts_at).getTime(),
              new Date(h.ends_at).getTime()
            )
          );

          if (!blockedByPartial && !blockedByAppointment && !blockedByHold) {
            seenStartMs.add(slotStartMs);
            slots.push({
              local_date: day,
              local_time: localTime,
              starts_at: slotStartUtc.toISOString(),
              ends_at: new Date(slotEndMs).toISOString(),
              slot_modality: win.modality,
            });
          }
        }

        cursorMin += stepMin;
      }
    }
  }

  return slots.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

/**
 * Detecta consultas já agendadas (solicitadas ou confirmadas) que entrariam em
 * conflito caso uma nova configuração de semana padrão, exceções ou feriados seja salva.
 */
export function detectConflictingAppointments(params: {
  appointments: Appointment[];
  rules: AvailabilityRule[];
  exceptions: AvailabilityException[];
  holidays: HolidayItem[];
  nowUtc?: Date;
}): Appointment[] {
  const { appointments, rules, exceptions, holidays, nowUtc = new Date() } = params;
  const nowMs = nowUtc.getTime();

  const futureActive = appointments.filter(
    (a) =>
      (a.status === 'solicitada' || a.status === 'confirmada') &&
      new Date(a.starts_at).getTime() >= nowMs
  );

  if (futureActive.length === 0) return [];

  const years = Array.from(
    new Set(futureActive.map((a) => Number(getClinicDateString(a.starts_at).slice(0, 4))))
  );
  const allHolidays = mergeGeneratedNationalHolidays(holidays, years);

  return futureActive.filter((ap) => {
    const day = getClinicDateString(ap.starts_at);
    const apStartMs = new Date(ap.starts_at).getTime();
    const apEndMs = new Date(ap.ends_at).getTime();

    // 1. Conflito com bloqueio de dia inteiro
    const fullBlock = exceptions.some(
      (ex) => ex.kind === 'bloqueio' && ex.full_day && day >= ex.start_date && day <= ex.end_date
    );
    if (fullBlock) return true;

    // 2. Conflito com bloqueio parcial
    const partialBlock = exceptions.some((ex) => {
      if (ex.kind !== 'bloqueio' || ex.full_day || !ex.start_time || !ex.end_time) return false;
      if (day < ex.start_date || day > ex.end_date) return false;
      const bStart = clinicLocalToUtc(day, ex.start_time.slice(0, 5)).getTime();
      const bEnd = clinicLocalToUtc(day, ex.end_time.slice(0, 5)).getTime();
      return intervalsOverlap(apStartMs, apEndMs, bStart, bEnd);
    });
    if (partialBlock) return true;

    // 3. Conflito com feriado marcado como 'nao_atender'
    const dayHoliday = allHolidays.find((h) => h.holiday_date === day);
    if (dayHoliday?.policy === 'nao_atender') return true;

    // 4. Verifica se o intervalo da consulta cabe em alguma janela aberta do dia
    const dow = getClinicDayOfWeek(day);
    const openWindows: Array<{
      startMs: number;
      endMs: number;
      modality: 'online' | 'presencial' | 'ambos';
    }> = [];

    if (
      dayHoliday?.policy === 'especial' &&
      dayHoliday.special_start_time &&
      dayHoliday.special_end_time
    ) {
      openWindows.push({
        startMs: clinicLocalToUtc(day, dayHoliday.special_start_time.slice(0, 5)).getTime(),
        endMs: clinicLocalToUtc(day, dayHoliday.special_end_time.slice(0, 5)).getTime(),
        modality: dayHoliday.special_modality ?? 'ambos',
      });
    } else {
      for (const r of rules) {
        if (r.is_active && r.day_of_week === dow) {
          openWindows.push({
            startMs: clinicLocalToUtc(day, r.start_time.slice(0, 5)).getTime(),
            endMs: clinicLocalToUtc(day, r.end_time.slice(0, 5)).getTime(),
            modality: r.modality,
          });
        }
      }
    }

    for (const ex of exceptions) {
      if (ex.kind === 'extra' && day >= ex.start_date && day <= ex.end_date) {
        const st = ex.full_day ? '08:00' : (ex.start_time ?? '08:00').slice(0, 5);
        const et = ex.full_day ? '18:00' : (ex.end_time ?? '18:00').slice(0, 5);
        openWindows.push({
          startMs: clinicLocalToUtc(day, st).getTime(),
          endMs: clinicLocalToUtc(day, et).getTime(),
          modality: ex.modality,
        });
      }
    }

    const fitsSomeWindow = openWindows.some(
      (w) =>
        apStartMs >= w.startMs &&
        apEndMs <= w.endMs &&
        modalityMatches(ap.modality, w.modality)
    );

    return !fitsSomeWindow;
  });
}
