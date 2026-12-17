// ============================================================================
// Lógica Estrita de Fuso Horário da Clínica: America/Campo_Grande
// Usa `date-fns` v4 + `@date-fns/tz` (`TZDate`), garantindo que TODA leitura,
// conversão e cálculo de dia da semana ocorra no fuso America/Campo_Grande,
// jamais no fuso horário do navegador do dispositivo.
// ============================================================================

import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TZDate } from '@date-fns/tz';

export const CLINIC_TIMEZONE = 'America/Campo_Grande';
export const CLINIC_TIMEZONE_LABEL = 'Horário de Campo Grande / Dourados-MS (UTC-4)';

/**
 * Converte uma data local ('YYYY-MM-DD') e horário ('HH:mm') de America/Campo_Grande
 * para um objeto Date representando o instante exato em UTC.
 */
export function clinicLocalToUtc(localDate: string, localTime: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  const [hours, minutes, seconds = 0] = localTime.split(':').map(Number);
  const zoned = new TZDate(year, month - 1, day, hours, minutes, seconds, CLINIC_TIMEZONE);
  return new Date(zoned.getTime());
}

export function clinicLocalToUtcIso(localDate: string, localTime: string): string {
  return clinicLocalToUtc(localDate, localTime).toISOString();
}

/**
 * Converte qualquer Date ou string ISO UTC para um TZDate ancorado em America/Campo_Grande.
 */
export function toClinicZonedDate(utcInput: string | Date): TZDate {
  const timestamp = typeof utcInput === 'string' ? new Date(utcInput).getTime() : utcInput.getTime();
  return new TZDate(timestamp, CLINIC_TIMEZONE);
}

/**
 * Formata um instante UTC explicitamente no fuso America/Campo_Grande.
 */
export function formatInClinicTz(
  utcInput: string | Date,
  pattern: string = "dd/MM/yyyy 'às' HH:mm"
): string {
  const zoned = toClinicZonedDate(utcInput);
  return format(zoned, pattern, { locale: ptBR });
}

/**
 * Retorna 'YYYY-MM-DD' no fuso America/Campo_Grande para um instante UTC.
 */
export function getClinicDateString(utcInput: string | Date = new Date()): string {
  return format(toClinicZonedDate(utcInput), 'yyyy-MM-dd');
}

/**
 * Retorna 'HH:mm' no fuso America/Campo_Grande para um instante UTC.
 */
export function getClinicTimeString(utcInput: string | Date = new Date()): string {
  return format(toClinicZonedDate(utcInput), 'HH:mm');
}

/**
 * Retorna o dia da semana (0 = Domingo ... 6 = Sábado) de uma data 'YYYY-MM-DD'
 * interpretada no meio-dia de America/Campo_Grande (imune ao fuso do navegador).
 */
export function getClinicDayOfWeek(localDate: string): number {
  const [year, month, day] = localDate.split('-').map(Number);
  const zonedNoon = new TZDate(year, month - 1, day, 12, 0, 0, CLINIC_TIMEZONE);
  return zonedNoon.getDay();
}

/**
 * Soma ou subtrai dias de uma string 'YYYY-MM-DD' de forma determinística
 * no calendário civil, sem depender do fuso do navegador.
 */
export function addCalendarDays(localDate: string, days: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const year = utcNoon.getUTCFullYear();
  const month = String(utcNoon.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utcNoon.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Lista todos os dias 'YYYY-MM-DD' entre startDate e endDate (inclusive).
 */
export function eachCalendarDay(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  if (startDate > endDate) return result;
  let cursor = startDate;
  let safety = 0;
  while (cursor <= endDate && safety < 500) {
    result.push(cursor);
    cursor = addCalendarDays(cursor, 1);
    safety += 1;
  }
  return result;
}

/**
 * Converte 'HH:mm' em minutos desde 00:00.
 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

/**
 * Converte minutos desde 00:00 em 'HH:mm'.
 */
export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
