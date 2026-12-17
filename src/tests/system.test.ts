// ============================================================================
// Suíte Completa de Testes Automatizados — Sistema Dra. Laís Jokácia
// Cobre:
//   1. Fuso horário estrito America/Campo_Grande (UTC-4) independente do host
//   2. Algoritmo de feriados nacionais móveis (Carnaval, Sexta-feira Santa, Corpus Christi)
//   3. Cálculo de horários (semana padrão, feriado, horário especial, exceção, férias, buffer)
//   4. Modo de lançamento (`agenda_aberta = false` bloqueia slots e exige CRM para abrir)
//   5. Impossibilidade transacional de agendamento duplo e reserva temporária de 10 min
//   6. RLS / Controle de acesso: secretaria NUNCA lê prontuário/exames/auditoria;
//      paciente NUNCA lê outro paciente; admin sem 2FA é bloqueada.
//   7. Fluxo completo de ponta a ponta (abertura com CRM -> reserva -> solicitação ->
//      confirmação -> ficha clínica versionada + IMC -> conclusão com regra de retorno).
// ============================================================================

import { describe, it, expect, beforeEach } from 'vitest';
import {
  clinicLocalToUtcIso,
  formatInClinicTz,
  getClinicDateString,
  getClinicTimeString,
} from '../lib/timezone';
import { calculateEasterSunday, generateNationalHolidaysForYear } from '../lib/holidays';
import { computeAvailableSlots, detectConflictingAppointments } from '../lib/scheduling';
import { calculateBmi } from '../lib/messaging';
import {
  AccessDeniedError,
  ConflictBookingError,
  clinicApi,
  resetLocalDemoDb,
  setTestSessionOverride,
} from '../lib/clinicApi';
import type { AuthSessionUser } from '../types/domain';

const ADMIN_VERIFIED: AuthSessionUser = {
  id: 'usr-admin-lais',
  email: 'dra.lais@dralaisjokacia.com.br',
  full_name: 'Dra. Laís Jokácia',
  role: 'admin',
  mfa_enrolled: true,
  mfa_verified: true,
  expires_at: Date.now() + 3600_000,
};

const ADMIN_NO_2FA: AuthSessionUser = {
  ...ADMIN_VERIFIED,
  mfa_verified: false,
};

const SECRETARY_USER: AuthSessionUser = {
  id: 'usr-sec-ana',
  email: 'recepcao@dralaisjokacia.com.br',
  full_name: 'Ana Paula',
  role: 'secretaria',
  mfa_enrolled: false,
  mfa_verified: true,
  expires_at: Date.now() + 3600_000,
};

const PATIENT_MARIANA: AuthSessionUser = {
  id: 'usr-pat-mariana',
  email: 'mariana.demo@exemplo.com.br',
  full_name: 'Mariana Albuquerque Souza',
  role: 'paciente',
  patient_id: 'pat-mariana',
  mfa_enrolled: false,
  mfa_verified: true,
  expires_at: Date.now() + 3600_000,
};

describe('1. Fuso Horário America/Campo_Grande e Algoritmo de Feriados', () => {
  it('converte horários locais de Campo Grande/Dourados (UTC-4) para UTC exato e vice-versa', () => {
    const isoUtc = clinicLocalToUtcIso('2026-07-15', '08:00');
    expect(isoUtc).toBe('2026-07-15T12:00:00.000Z');
    expect(getClinicDateString(isoUtc)).toBe('2026-07-15');
    expect(getClinicTimeString(isoUtc)).toBe('08:00');

    // Virada de dia em UTC (21:30 em Campo Grande = 01:30Z do dia seguinte)
    const lateLocalIso = clinicLocalToUtcIso('2026-07-15', '21:30');
    expect(lateLocalIso).toBe('2026-07-16T01:30:00.000Z');
    expect(getClinicDateString(lateLocalIso)).toBe('2026-07-15');
    expect(formatInClinicTz(lateLocalIso, 'dd/MM/yyyy HH:mm')).toBe('15/07/2026 21:30');
  });

  it('calcula Páscoa e feriados móveis nacionais por algoritmo sem datas locais fixas', () => {
    expect(calculateEasterSunday(2026)).toBe('2026-04-05');
    const holidays2026 = generateNationalHolidaysForYear(2026);
    const byName = Object.fromEntries(holidays2026.map((h) => [h.name, h.holiday_date]));

    expect(byName['Carnaval']).toBe('2026-02-17');
    expect(byName['Sexta-feira Santa']).toBe('2026-04-03');
    expect(byName['Corpus Christi']).toBe('2026-06-04');
    expect(byName['Natal']).toBe('2026-12-25');
  });
});

describe('2. Cálculo de Slots: Feriados, Exceções, Férias e Modo de Lançamento', () => {
  const refNow = new Date('2026-04-01T12:00:00.000Z'); // Quarta-feira 08:00 em Campo Grande

  beforeEach(() => {
    resetLocalDemoDb(refNow);
    setTestSessionOverride(ADMIN_VERIFIED);
  });

  it('não retorna nenhum horário público quando agenda_aberta = false e bloqueia ativação sem CRM', async () => {
    const closedSlots = await clinicApi.getAvailableSlots({
      startDate: '2026-04-02',
      endDate: '2026-04-10',
      modality: 'online',
      nowUtc: refNow,
    });
    expect(closedSlots).toHaveLength(0);

    // Tentar abrir agenda sem CRM deve falhar
    await expect(
      clinicApi.updateSettings({ agenda_aberta: true, crm_numero: '' })
    ).rejects.toThrow(/CRM/i);

    // Com CRM preenchido, permite abrir
    const updated = await clinicApi.updateSettings({
      crm_numero: '14990',
      agenda_aberta: true,
    });
    expect(updated.agenda_aberta).toBe(true);
  });

  it('respeita feriado móvel (Sexta-feira Santa), horário especial em feriado, férias e horário extra', async () => {
    const db = resetLocalDemoDb(refNow);
    db.settings.crm_numero = '14990';
    db.settings.agenda_aberta = true;

    // 2026-04-03 é Sexta-feira Santa (gerada por algoritmo -> policy padrão 'nao_atender')
    const fridaySlotsBlocked = computeAvailableSlots({
      startDate: '2026-04-03',
      endDate: '2026-04-03',
      modality: 'online',
      nowUtc: refNow,
      settings: db.settings,
      appointmentTypes: db.appointmentTypes,
      rules: db.rules,
      exceptions: [],
      holidays: db.holidays,
      appointments: [],
      slotHolds: [],
    });
    expect(fridaySlotsBlocked).toHaveLength(0);

    // Se a médica muda a Sexta-feira Santa para "Atender em horário especial" (09:00–11:00)
    const customizedHolidays = db.holidays.map((h) =>
      h.holiday_date === '2026-04-03'
        ? {
            ...h,
            policy: 'especial' as const,
            special_start_time: '09:00',
            special_end_time: '11:00',
            special_modality: 'online' as const,
          }
        : h
    );
    const specialSlots = computeAvailableSlots({
      startDate: '2026-04-03',
      endDate: '2026-04-03',
      modality: 'online',
      nowUtc: refNow,
      settings: db.settings,
      appointmentTypes: db.appointmentTypes,
      rules: db.rules,
      exceptions: [],
      holidays: customizedHolidays,
      appointments: [],
      slotHolds: [],
    });
    expect(specialSlots.map((s) => s.local_time)).toEqual(['09:00', '10:00']);

    // Férias bloqueando período inteiro (06/04 a 08/04) + Sábado extra aberto em 11/04
    const periodSlots = computeAvailableSlots({
      startDate: '2026-04-06',
      endDate: '2026-04-11',
      modality: 'presencial',
      nowUtc: refNow,
      settings: db.settings,
      appointmentTypes: db.appointmentTypes,
      rules: db.rules,
      exceptions: [
        {
          id: 'ex-ferias',
          kind: 'bloqueio',
          title: 'Congresso Médico',
          start_date: '2026-04-06',
          end_date: '2026-04-08',
          full_day: true,
          start_time: null,
          end_time: null,
          modality: 'ambos',
          notes: null,
        },
        {
          id: 'ex-sabado',
          kind: 'extra',
          title: 'Sábado extra presencial',
          start_date: '2026-04-11',
          end_date: '2026-04-11',
          full_day: false,
          start_time: '08:00',
          end_time: '10:00',
          modality: 'presencial',
          notes: null,
        },
      ],
      holidays: db.holidays,
      appointments: [],
      slotHolds: [],
    });

    const datesReturned = Array.from(new Set(periodSlots.map((s) => s.local_date)));
    expect(datesReturned).not.toContain('2026-04-06');
    expect(datesReturned).not.toContain('2026-04-07');
    expect(datesReturned).not.toContain('2026-04-08');
    expect(datesReturned).toContain('2026-04-09'); // Quinta presencial normal
    expect(datesReturned).toContain('2026-04-11'); // Sábado extra aberto

    // Detector de conflitos avisa caso bloqueie um dia que já possui consulta marcada
    const conflicts = detectConflictingAppointments({
      appointments: [
        {
          ...db.appointments[0],
          status: 'confirmada',
          modality: 'presencial',
          starts_at: clinicLocalToUtcIso('2026-04-09', '09:00'),
          ends_at: clinicLocalToUtcIso('2026-04-09', '10:00'),
        },
      ],
      rules: db.rules,
      exceptions: [
        {
          id: 'blk-thursday',
          kind: 'bloqueio',
          title: 'Imprevisto quinta',
          start_date: '2026-04-09',
          end_date: '2026-04-09',
          full_day: true,
          start_time: null,
          end_time: null,
          modality: 'ambos',
          notes: null,
        },
      ],
      holidays: db.holidays,
      nowUtc: refNow,
    });
    expect(conflicts).toHaveLength(1);
  });
});

describe('3. Anti-Agendamento Duplo Concorrente & Reserva Temporária de 10 Minutos', () => {
  const refNow = new Date('2026-05-04T12:00:00.000Z'); // Segunda 08:00 em Campo Grande

  beforeEach(async () => {
    resetLocalDemoDb(refNow);
    setTestSessionOverride(ADMIN_VERIFIED);
    await clinicApi.updateSettings({ crm_numero: '15001', agenda_aberta: true });
  });

  it('impede reserva temporária simultânea e garante que dois pacientes concorrentes nunca ocupem o mesmo horário', async () => {
    const slots = await clinicApi.getAvailableSlots({
      startDate: '2026-05-06', // Quarta online
      endDate: '2026-05-06',
      modality: 'online',
      nowUtc: refNow,
    });
    expect(slots.length).toBeGreaterThan(0);
    const targetSlot = slots[0];

    // Paciente A segura reserva de 10 minutos
    await clinicApi.holdSlot({
      sessionToken: 'sess-paciente-A',
      startsAt: targetSlot.starts_at,
      endsAt: targetSlot.ends_at,
      modality: 'online',
      nowUtc: refNow,
    });

    // Paciente B tenta reservar o mesmo slot dentro dos 10 minutos -> rejeitado
    await expect(
      clinicApi.holdSlot({
        sessionToken: 'sess-paciente-B',
        startsAt: targetSlot.starts_at,
        endsAt: targetSlot.ends_at,
        modality: 'online',
        nowUtc: refNow,
      })
    ).rejects.toBeInstanceOf(ConflictBookingError);

    // Libera hold e dispara duas gravações concorrentes no mesmo milissegundo
    await clinicApi.releaseSlotHold('sess-paciente-A');

    const [resA, resB] = await Promise.allSettled([
      clinicApi.createPublicBooking(
        {
          modality: 'online',
          reason_category: 'emagrecimento',
          reason_notes: 'Paciente A',
          starts_at: targetSlot.starts_at,
          full_name: 'Ana ConcorrenteUm',
          whatsapp: '(67) 99911-0001',
          email: 'ana1@teste.com.br',
          birth_date: '1990-03-10',
          consent_accepted: true,
        },
        { sessionToken: 'sess-A', fingerprint: 'fp-A', nowUtc: refNow }
      ),
      clinicApi.createPublicBooking(
        {
          modality: 'online',
          reason_category: 'checkup_exames',
          reason_notes: 'Paciente B',
          starts_at: targetSlot.starts_at,
          full_name: 'Beatriz ConcorrenteDois',
          whatsapp: '(67) 99911-0002',
          email: 'bia2@teste.com.br',
          birth_date: '1988-07-22',
          consent_accepted: true,
        },
        { sessionToken: 'sess-B', fingerprint: 'fp-B', nowUtc: refNow }
      ),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === 'fulfilled');
    const rejected = [resA, resB].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });
});

describe('4. Segurança RLS: Secretaria, Paciente e Admin 2FA', () => {
  beforeEach(() => {
    resetLocalDemoDb();
  });

  it('bloqueia totalmente a secretaria de ler fichas clínicas, modelos, medidas, anexos e auditoria', async () => {
    setTestSessionOverride(SECRETARY_USER);

    // Secretaria consegue ver agenda e lista de pacientes
    const patients = await clinicApi.listPatients();
    expect(patients.length).toBeGreaterThan(0);

    // Secretaria NUNCA acessa prontuário, modelos clínicos, medidas ou audit_log
    await expect(clinicApi.listPatientClinicalRecords('pat-mariana')).rejects.toBeInstanceOf(
      AccessDeniedError
    );
    await expect(clinicApi.listClinicalTemplates()).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(clinicApi.listPatientMeasurements('pat-mariana')).rejects.toBeInstanceOf(
      AccessDeniedError
    );
    await expect(clinicApi.listAuditLog()).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it('impede que um paciente leia dados ou consultas de outro paciente e exige 2FA da admin', async () => {
    setTestSessionOverride(PATIENT_MARIANA);

    const myAps = await clinicApi.listAppointments();
    expect(myAps.every((a) => a.patient_id === 'pat-mariana')).toBe(true);

    // Mariana não pode ler cadastro de Camila nem prontuário
    await expect(clinicApi.getPatientById('pat-camila')).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(clinicApi.listPatientClinicalRecords('pat-mariana')).rejects.toBeInstanceOf(
      AccessDeniedError
    );

    // Admin sem 2FA verificado é bloqueada antes de acessar prontuário
    setTestSessionOverride(ADMIN_NO_2FA);
    await expect(clinicApi.listPatientClinicalRecords('pat-mariana')).rejects.toBeInstanceOf(
      AccessDeniedError
    );
  });
});

describe('5. Fluxo Completo de Ponta a Ponta (Agendamento -> Confirmação -> Prontuário Versionado -> Retorno)', () => {
  const refNow = new Date('2026-05-05T12:00:00.000Z'); // Terça 08:00 MS

  it('executa toda a jornada clínica e assistencial sem perda de versão', async () => {
    resetLocalDemoDb(refNow);
    setTestSessionOverride(ADMIN_VERIFIED);

    // 1. Médica cadastra CRM e abre a agenda pública
    await clinicApi.updateSettings({ crm_numero: '15220', agenda_aberta: true });

    // 2. Paciente solicita consulta presencial na quinta-feira
    const slots = await clinicApi.getAvailableSlots({
      startDate: '2026-05-07',
      endDate: '2026-05-07',
      modality: 'presencial',
      nowUtc: refNow,
    });
    expect(slots.length).toBeGreaterThan(0);

    const booking = await clinicApi.createPublicBooking(
      {
        modality: 'presencial',
        reason_category: 'hormonal_menopausa',
        reason_notes: 'Primeira avaliação presencial em Dourados',
        starts_at: slots[0].starts_at,
        full_name: 'Helena Prado Silveira',
        whatsapp: '(67) 99877-6655',
        email: 'helena.prado@exemplo.com.br',
        birth_date: '1979-11-03',
        consent_accepted: true,
      },
      { sessionToken: 'sess-helena', nowUtc: refNow }
    );
    expect(booking.status).toBe('solicitada');

    // 3. Médica confirma a consulta
    const confirmed = await clinicApi.updateAppointmentStaff(booking.appointment_id, {
      status: 'confirmada',
    });
    expect(confirmed.status).toBe('confirmada');

    // 4. Médica preenche ficha clínica v1 com peso/altura (cálculo automático de IMC) e depois edita gerando v2
    expect(calculateBmi(68, 160)).toBe(26.56);
    const recV1 = await clinicApi.saveClinicalRecord({
      patient_id: confirmed.patient_id,
      appointment_id: confirmed.id,
      template_id: 'tpl-hormonal',
      chief_complaint: 'Calorões e alteração do sono',
      history_present_illness: 'Início há 6 meses.',
      past_medical_history: 'Sem comorbidades.',
      medications_supplements: 'Nenhum',
      allergies: 'Nega',
      habits: {
        sleep: 'Irregular',
        nutrition: 'Equilibrada',
        physical_activity: 'Pilates 2x/sem',
        hydration: '2L/dia',
      },
      custom_fields: { fase_reprodutiva: 'Perimenopausa / irregularidade' },
      exam_notes: 'Solicitado painel hormonal e metabólico.',
      clinical_assessment: 'Transição menopausal',
      care_plan: 'Solicitação de exames e retorno em 15 dias.',
      suggested_return_days: 15,
      suggested_return_notes: 'Trazer exames',
      measurement: { weight_kg: 68, height_cm: 160, waist_cm: 82 },
    });
    expect(recV1.current_version).toBe(1);

    const recV2 = await clinicApi.saveClinicalRecord({
      id: recV1.id,
      patient_id: confirmed.patient_id,
      appointment_id: confirmed.id,
      template_id: 'tpl-hormonal',
      chief_complaint: 'Calorões e alteração do sono',
      history_present_illness: 'Início há 6 meses.',
      past_medical_history: 'Sem comorbidades.',
      medications_supplements: 'Magnésio à noite',
      allergies: 'Nega',
      habits: recV1.habits,
      custom_fields: recV1.custom_fields,
      exam_notes: recV1.exam_notes,
      clinical_assessment: recV1.clinical_assessment,
      care_plan: 'Plano atualizado com orientações de higiene do sono.',
      suggested_return_days: 15,
      suggested_return_notes: 'Trazer exames',
      change_summary: 'Complemento de orientação de higiene do sono',
    });
    expect(recV2.current_version).toBe(2);

    const bundle = await clinicApi.getClinicalRecordForAppointment(confirmed.id);
    expect(bundle.versions).toHaveLength(2);

    // 5. Ao concluir consulta presencial, habilita automaticamente retorno de 15 dias
    const completed = await clinicApi.updateAppointmentStaff(confirmed.id, {
      status: 'realizada',
    });
    expect(completed.return_eligible).toBe(true);
    expect(completed.return_window_expires_at).toBeTruthy();

    // 6. Auditoria registrou todas as operações clínicas
    const logs = await clinicApi.listAuditLog();
    expect(logs.some((l) => l.action === 'create_record')).toBe(true);
    expect(logs.some((l) => l.action === 'update_record')).toBe(true);
  });
});
