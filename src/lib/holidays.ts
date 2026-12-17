// ============================================================================
// Gerador Algorítmico de Feriados Nacionais (incluindo móveis)
// Algoritmo de Meeus / Jones / Butcher para Domingo de Páscoa.
// Calcula automaticamente: Carnaval, Sexta-feira Santa, Corpus Christi e fixos.
// REGRA: Nenhuma data local/estadual/municipal fixa fica no código; a Dra. Laís
// adiciona feriados de MS e Dourados pela interface com política individual.
// ============================================================================

import { addCalendarDays } from './timezone';
import type { HolidayItem } from '../types/domain';

export function calculateEasterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface GeneratedHolidaySeed {
  holiday_date: string;
  name: string;
  scope: 'nacional';
  source: 'algoritmo';
}

export function generateNationalHolidaysForYear(year: number): GeneratedHolidaySeed[] {
  const easter = calculateEasterSunday(year);

  const items: GeneratedHolidaySeed[] = [
    { holiday_date: `${year}-01-01`, name: 'Confraternização Universal', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: addCalendarDays(easter, -48), name: 'Segunda-feira de Carnaval', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: addCalendarDays(easter, -47), name: 'Carnaval', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: addCalendarDays(easter, -2), name: 'Sexta-feira Santa', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-04-21`, name: 'Tiradentes', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-05-01`, name: 'Dia Mundial do Trabalho', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: addCalendarDays(easter, 60), name: 'Corpus Christi', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-09-07`, name: 'Independência do Brasil', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-10-12`, name: 'Nossa Senhora Aparecida', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-11-02`, name: 'Finados', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-11-15`, name: 'Proclamação da República', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-11-20`, name: 'Dia Nacional de Zumbi e da Consciência Negra', scope: 'nacional', source: 'algoritmo' },
    { holiday_date: `${year}-12-25`, name: 'Natal', scope: 'nacional', source: 'algoritmo' },
  ];

  return items.sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
}

/**
 * Mescla feriados nacionais gerados por algoritmo com a lista persistida,
 * preservando qualquer política personalizada já salva pela médica.
 */
export function mergeGeneratedNationalHolidays(
  existing: HolidayItem[],
  years: number[]
): HolidayItem[] {
  const byKey = new Map<string, HolidayItem>();
  for (const h of existing) {
    byKey.set(`${h.holiday_date}::${h.name}`, h);
  }

  for (const year of years) {
    for (const gen of generateNationalHolidaysForYear(year)) {
      const key = `${gen.holiday_date}::${gen.name}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          id: `nat-${gen.holiday_date}-${gen.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          holiday_date: gen.holiday_date,
          name: gen.name,
          scope: 'nacional',
          source: 'algoritmo',
          policy: 'nao_atender',
          special_start_time: null,
          special_end_time: null,
          special_modality: 'ambos',
        });
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
}
