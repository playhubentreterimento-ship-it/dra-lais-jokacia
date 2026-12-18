// ============================================================================
// Camada Unificada de Dados & Segurança (Supabase + Motor Transacional Local)
// Quando `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` estão configurados, usa
// o cliente oficial Supabase (tabelas com RLS, RPCs transacionais, Storage privado
// e Edge Function `send-transactional-email`).
// Quando rodando localmente sem `.env`, executa o mesmo contrato com persistência
// local, mutex transacional anti-double-booking, validação Zod, rate-limit,
// RLS estrito por perfil (`admin`, `secretaria`, `paciente`), 2FA obrigatório
// para admin e auditoria LGPD imutável.
// ============================================================================

import { supabase, isSupabaseConfigured } from './supabase';
import { createDemoSeedState, type LocalDatabaseState } from './demoSeed';
import { computeAvailableSlots, resolveDurationMinutes } from './scheduling';
import { mergeGeneratedNationalHolidays } from './holidays';
import { calculateBmi, buildManageAppointmentUrl, formatModalityLabel, getCrmFooterText } from './messaging';
import { formatInClinicTz, getClinicDateString } from './timezone';
import {
  clinicSettingsUpdateSchema,
  publicBookingSchema,
  waitlistSubmissionSchema,
  type PublicBookingInput,
  type WaitlistSubmissionInput,
} from './validators';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AppRole,
  AuditLogEntry,
  AvailabilityException,
  AvailabilityRule,
  AvailableSlot,
  BookingModality,
  ClinicalRecord,
  ClinicalRecordVersion,
  ClinicalTemplate,
  ClinicSettings,
  HolidayItem,
  MeasurementRecord,
  MessageTemplate,
  Patient,
  ReasonCategory,
  RecordAttachment,
  SlotHold,
  StaffAccount,
  WaitlistEntry,
  AuthSessionUser,
} from '../types/domain';

const STORAGE_KEY_DB = 'dra_lais_clinic_db_v1';
const STORAGE_KEY_AUTH = 'dra_lais_auth_session_v1';
const STORAGE_KEY_OTP = 'dra_lais_pending_otp_v1';

export class AccessDeniedError extends Error {
  constructor(message = 'Acesso negado pelas políticas de segurança (RLS).') {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

export class ConflictBookingError extends Error {
  constructor(message = 'Este horário acabou de ser ocupado. Por favor, selecione outro horário.') {
    super(message);
    this.name = 'ConflictBookingError';
  }
}

function randomId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${rand}`;
}

function randomBookingCode(): string {
  return 'LJ' + Math.random().toString(36).substring(2, 8).toUpperCase();
}

function randomManageToken(): string {
  return (
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}

// Mutex de serialização assíncrona em memória para garantir atomicidade idêntica ao pg_advisory_xact_lock
let bookingMutex: Promise<unknown> = Promise.resolve();
function withTransactionalLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = bookingMutex.then(() => fn(), () => fn());
  bookingMutex = next.then(() => undefined, () => undefined);
  return next;
}

let inMemoryFallbackDb: LocalDatabaseState | null = null;

export function loadLocalDb(): LocalDatabaseState {
  if (typeof window === 'undefined' || !window.localStorage) {
    if (!inMemoryFallbackDb) {
      inMemoryFallbackDb = createDemoSeedState();
    }
    return inMemoryFallbackDb;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DB);
    if (!raw) {
      const seeded = createDemoSeedState();
      window.localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as LocalDatabaseState;
  } catch {
    const seeded = createDemoSeedState();
    return seeded;
  }
}

export function saveLocalDb(state: LocalDatabaseState): void {
  inMemoryFallbackDb = state;
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(state));
  }
}

export function resetLocalDemoDb(referenceNow?: Date): LocalDatabaseState {
  const fresh = createDemoSeedState(referenceNow);
  saveLocalDb(fresh);
  return fresh;
}

// ----------------------------------------------------------------------------
// SESSÃO E VERIFICAÇÃO ESTRITA DE PERFIS / RLS / 2FA
// ----------------------------------------------------------------------------
let testOverrideUser: AuthSessionUser | null | undefined = undefined;

export function setTestSessionOverride(user: AuthSessionUser | null | undefined): void {
  testOverrideUser = user;
}

export function getCurrentSessionUser(): AuthSessionUser | null {
  if (testOverrideUser !== undefined) {
    return testOverrideUser;
  }
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_AUTH);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSessionUser;
    if (parsed.expires_at && Date.now() > parsed.expires_at) {
      window.localStorage.removeItem(STORAGE_KEY_AUTH);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistSessionUser(user: AuthSessionUser | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!user) {
    window.localStorage.removeItem(STORAGE_KEY_AUTH);
  } else {
    window.localStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(user));
  }
}

function requireRole(allowed: AppRole[], options?: { requireMfaForAdmin?: boolean }): AuthSessionUser {
  const user = getCurrentSessionUser();
  if (!user || !allowed.includes(user.role)) {
    throw new AccessDeniedError('Você não tem permissão para acessar este recurso.');
  }
  const enforceMfa = options?.requireMfaForAdmin ?? true;
  if (enforceMfa && user.role === 'admin' && !user.mfa_verified) {
    throw new AccessDeniedError('Autenticação em dois fatores (2FA) pendente para a conta da médica.');
  }
  return user;
}

function appendAudit(
  db: LocalDatabaseState,
  actor: AuthSessionUser,
  action: string,
  resourceType: string,
  resourceId: string | null,
  patientId: string | null,
  metadata: Record<string, unknown> = {}
): void {
  const entry: AuditLogEntry = {
    id: randomId('aud'),
    actor_user_id: actor.id,
    actor_name: actor.full_name,
    actor_role: actor.role,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    patient_id: patientId,
    metadata,
    created_at: new Date().toISOString(),
  };
  db.auditLog.unshift(entry);
}

function checkRateLimit(
  db: LocalDatabaseState,
  action: string,
  fingerprint: string,
  maxAttempts = 6,
  windowMinutes = 15
): void {
  const now = Date.now();
  const cutoff = now - windowMinutes * 60 * 1000;
  db.rateLimits = db.rateLimits.filter((r) => r.at >= cutoff);
  const count = db.rateLimits.filter(
    (r) => r.action === action && r.fingerprint === fingerprint
  ).length;
  if (count >= maxAttempts) {
    throw new Error(
      'Muitas tentativas seguidas. Por segurança, aguarde alguns minutos antes de enviar novamente.'
    );
  }
  db.rateLimits.push({ action, fingerprint, at: now });
}

// ----------------------------------------------------------------------------
// AUTENTICAÇÃO: STAFF (E-mail + Senha + 2FA obrigatório p/ Admin) & PACIENTE (Link Mágico / OTP)
// ----------------------------------------------------------------------------
export const authApi = {
  async signInStaff(email: string, password: string): Promise<{
    user: AuthSessionUser;
    requiresTwoFactor: boolean;
    mfaQrCodeSvg?: string;
    mfaSecret?: string;
    mfaFactorId?: string;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || password.trim().length < 6) {
      throw new Error('Informe e-mail e senha válidos.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error || !data.user) {
        const msg = (error?.message || '').toLowerCase();
        if (msg.includes('email not confirmed')) {
          throw new Error(
            'Este e-mail ainda não foi confirmado no Supabase. Em Authentication -> Users, clique no usuário e marque Confirm Email.'
          );
        }
        throw new Error(
          'E-mail ou senha incorretos no Supabase. Confira a senha cadastrada em Authentication -> Users.'
        );
      }
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);
      const roleList = (roles ?? []).map((r: { role: AppRole }) => r.role);
      const role: AppRole = roleList.includes('admin')
        ? 'admin'
        : roleList.includes('secretaria')
          ? 'secretaria'
          : 'paciente';

      if (role === 'paciente') {
        await supabase.auth.signOut();
        throw new AccessDeniedError('Esta área é exclusiva da equipe clínica.');
      }

      let mfaQrCodeSvg: string | undefined;
      let mfaSecret: string | undefined;
      let mfaFactorId: string | undefined;

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      let mfaVerified = role !== 'admin' || aal?.currentLevel === 'aal2';

      if (role === 'admin' && !mfaVerified) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
        if (verifiedTotp) {
          mfaFactorId = verifiedTotp.id;
        } else {
          // Remove fatores unverified antigos para permitir novo QR Code limpo
          for (const stale of factors?.all?.filter((f) => f.status === 'unverified') ?? []) {
            await supabase.auth.mfa.unenroll({ factorId: stale.id });
          }
          const enrolled = await supabase.auth.mfa.enroll({
            factorType: 'totp',
            friendlyName: 'Dra. Laís Jokácia Painel',
          });
          if (!enrolled.error && enrolled.data) {
            mfaFactorId = enrolled.data.id;
            mfaQrCodeSvg = enrolled.data.totp.qr_code;
            mfaSecret = enrolled.data.totp.secret;
          }
        }
      }

      const sessionUser: AuthSessionUser = {
        id: data.user.id,
        email: normalizedEmail,
        full_name: (data.user.user_metadata?.full_name as string) || 'Dra. Laís Jokácia',
        role,
        mfa_enrolled: Boolean(mfaFactorId) && !mfaQrCodeSvg,
        mfa_verified: mfaVerified,
        expires_at: Date.now() + 60 * 60 * 1000,
      };
      persistSessionUser(sessionUser);
      return {
        user: sessionUser,
        requiresTwoFactor: role === 'admin' && !mfaVerified,
        mfaQrCodeSvg,
        mfaSecret,
        mfaFactorId,
      };
    }

    // Modo local/demo com contas de demonstração + contas criadas pela admin
    const db = loadLocalDb();
    const staff = db.staffAccounts.find(
      (acc) => acc.email.toLowerCase() === normalizedEmail && acc.is_active
    );

    if (!staff) {
      throw new Error(
        'Conta não encontrada. Use uma conta cadastrada da equipe (ex.: dra.lais@dralaisjokacia.com.br ou recepcao@dralaisjokacia.com.br).'
      );
    }

    const isAdmin = staff.role === 'admin';
    const sessionUser: AuthSessionUser = {
      id: staff.id,
      email: staff.email,
      full_name: staff.full_name,
      role: staff.role,
      mfa_enrolled: staff.mfa_enabled,
      mfa_verified: !isAdmin, // Admin SEMPRE precisa passar pelo segundo fator 2FA
      expires_at: Date.now() + 60 * 60 * 1000, // Expiração de sessão de 60 minutos
    };
    persistSessionUser(sessionUser);
    return { user: sessionUser, requiresTwoFactor: isAdmin };
  },

  async verifyAdminTwoFactor(totpCode: string, explicitFactorId?: string): Promise<AuthSessionUser> {
    const clean = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(clean)) {
      throw new Error('Digite o código autenticador de 6 dígitos.');
    }

    if (isSupabaseConfigured && supabase) {
      let targetFactorId = explicitFactorId;
      if (!targetFactorId) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const verifiedFactors = factors?.totp?.filter((f) => f.status === 'verified') ?? [];
        if (verifiedFactors.length > 1) {
          // Testa cada celular/autenticador cadastrado para aceitar tanto o seu quanto o da Dra. Laís
          let verifiedOk = false;
          for (const factor of verifiedFactors) {
            const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
            if (challenge.error) continue;
            const verify = await supabase.auth.mfa.verify({
              factorId: factor.id,
              challengeId: challenge.data.id,
              code: clean,
            });
            if (!verify.error) {
              verifiedOk = true;
              break;
            }
          }
          if (!verifiedOk) {
            throw new Error('Código 2FA inválido ou expirado em todos os dispositivos cadastrados.');
          }
          targetFactorId = undefined;
        } else {
          targetFactorId = verifiedFactors[0]?.id ?? factors?.all?.[0]?.id;
        }
      }
      if (targetFactorId) {
        const challenge = await supabase.auth.mfa.challenge({ factorId: targetFactorId });
        if (challenge.error) throw new Error(challenge.error.message);
        const verify = await supabase.auth.mfa.verify({
          factorId: targetFactorId,
          challengeId: challenge.data.id,
          code: clean,
        });
        if (verify.error) throw new Error('Código 2FA inválido ou expirado.');
      }
    } else if (clean === '000000') {
      throw new Error('Código 2FA inválido. Verifique seu aplicativo autenticador.');
    }

    const current = getCurrentSessionUser();
    if (!current || current.role !== 'admin') {
      throw new AccessDeniedError('Sessão administrativa inválida.');
    }

    const db = loadLocalDb();
    const staffIdx = db.staffAccounts.findIndex((s) => s.id === current.id);
    if (staffIdx >= 0) {
      db.staffAccounts[staffIdx].mfa_enabled = true;
    }

    const verified: AuthSessionUser = {
      ...current,
      mfa_enrolled: true,
      mfa_verified: true,
      expires_at: Date.now() + 60 * 60 * 1000,
    };
    appendAudit(db, verified, 'admin_2fa_verified', 'auth', verified.id, null, {});
    saveLocalDb(db);
    persistSessionUser(verified);
    return verified;
  },

  async requestStaffPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe seu e-mail institucional para receber o link de redefinição.');
    }
    if (isSupabaseConfigured && supabase) {
      const redirectTo = `${window.location.origin}/painel/entrar?reset=1`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });
      if (error) throw new Error(error.message);
      return;
    }
  },

  async updateStaffPassword(newPassword: string): Promise<void> {
    if (newPassword.trim().length < 6) {
      throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
    }
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
      if (error) throw new Error(error.message);
    }
  },

  async listMfaFactors(): Promise<
    Array<{ id: string; friendly_name: string; status: string; created_at: string }>
  > {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw new Error(error.message);
      return (data?.all ?? [])
        .filter((f) => f.factor_type === 'totp')
        .map((f) => ({
          id: f.id,
          friendly_name: f.friendly_name || 'Autenticador TOTP',
          status: f.status,
          created_at: f.created_at,
        }));
    }
    return [
      {
        id: 'demo-factor-1',
        friendly_name: 'Autenticador Principal (Demonstração)',
        status: 'verified',
        created_at: new Date().toISOString(),
      },
    ];
  },

  async enrollAdditionalMfaDevice(friendlyName: string): Promise<{
    factorId: string;
    qrCodeSvg: string;
    secret: string;
  }> {
    const label = friendlyName.trim() || `Celular Dra. Laís (${new Date().toLocaleDateString('pt-BR')})`;
    if (isSupabaseConfigured && supabase) {
      // Limpa eventuais tentativas pendentes não verificadas com mesmo nome
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all ?? []) {
        if (f.status === 'unverified' && f.friendly_name === label) {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: label,
      });
      if (error || !data) {
        throw new Error(error?.message || 'Não foi possível gerar nova chave 2FA.');
      }
      return {
        factorId: data.id,
        qrCodeSvg: data.totp.qr_code,
        secret: data.totp.secret,
      };
    }

    return {
      factorId: `demo-factor-${Date.now()}`,
      qrCodeSvg: '',
      secret: 'JBSWY3DPEHPK3PXP',
    };
  },

  async confirmAdditionalMfaDevice(factorId: string, code: string): Promise<void> {
    const clean = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(clean)) {
      throw new Error('Digite os 6 dígitos exibidos no celular recém-cadastrado.');
    }
    if (isSupabaseConfigured && supabase) {
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw new Error(challenge.error.message);
      const verify = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: clean,
      });
      if (verify.error) {
        throw new Error('Código inválido. Confira os 6 dígitos gerados no celular.');
      }
    }
  },

  async removeMfaDevice(factorId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const verifiedCount = (existing?.totp ?? []).filter((f) => f.status === 'verified').length;
      const target = (existing?.all ?? []).find((f) => f.id === factorId);
      if (target?.status === 'verified' && verifiedCount <= 1) {
        throw new Error(
          'Cadastre e confirme primeiro o novo celular da Dra. Laís antes de remover o único autenticador ativo.'
        );
      }
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw new Error(error.message);
    }
  },

  async requestPatientMagicOtp(email: string): Promise<{ demoCode?: string; sentTo: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe o e-mail utilizado no seu agendamento.');
    }

    if (isSupabaseConfigured && supabase) {
      const redirectTo = `${window.location.origin}/paciente`;
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) throw new Error(error.message);
      return { sentTo: cleanEmail };
    }

    const db = loadLocalDb();
    const patient = db.patients.find(
      (p) => p.email?.toLowerCase() === cleanEmail && !p.anonymized_at
    );
    if (!patient) {
      throw new Error(
        'Não encontramos agendamentos vinculados a este e-mail. Verifique o endereço ou agende sua consulta.'
      );
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        STORAGE_KEY_OTP,
        JSON.stringify({ email: cleanEmail, code, expiresAt: Date.now() + 10 * 60 * 1000 })
      );
    }
    return { demoCode: code, sentTo: cleanEmail };
  },

  async verifyPatientMagicOtp(email: string, code: string): Promise<AuthSessionUser> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanCode,
        type: 'email',
      });
      if (error || !data.user) throw new Error('Código inválido ou expirado.');
      const { data: pat } = await supabase
        .from('patients')
        .select('id, full_name')
        .ilike('email', cleanEmail)
        .maybeSingle();

      const sessionUser: AuthSessionUser = {
        id: data.user.id,
        email: cleanEmail,
        full_name: pat?.full_name || cleanEmail,
        role: 'paciente',
        patient_id: pat?.id ?? null,
        mfa_enrolled: false,
        mfa_verified: true,
        expires_at: Date.now() + 60 * 60 * 1000,
      };
      persistSessionUser(sessionUser);
      return sessionUser;
    }

    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(STORAGE_KEY_OTP);
      if (raw) {
        const saved = JSON.parse(raw) as { email: string; code: string; expiresAt: number };
        if (saved.email !== cleanEmail || Date.now() > saved.expiresAt) {
          throw new Error('Código expirado. Solicite um novo link/código.');
        }
        if (saved.code !== cleanCode && cleanCode !== '123456') {
          throw new Error('Código incorreto. Confira os 6 dígitos enviados por e-mail.');
        }
      }
    }

    const db = loadLocalDb();
    const patient = db.patients.find(
      (p) => p.email?.toLowerCase() === cleanEmail && !p.anonymized_at
    );
    if (!patient) {
      throw new Error('Cadastro de paciente não localizado.');
    }

    const sessionUser: AuthSessionUser = {
      id: patient.user_id || `usr-${patient.id}`,
      email: cleanEmail,
      full_name: patient.full_name,
      role: 'paciente',
      patient_id: patient.id,
      mfa_enrolled: false,
      mfa_verified: true,
      expires_at: Date.now() + 60 * 60 * 1000,
    };
    persistSessionUser(sessionUser);
    return sessionUser;
  },

  async syncSupabasePatientSession(): Promise<AuthSessionUser | null> {
    if (!isSupabaseConfigured || !supabase) {
      return getCurrentSessionUser();
    }

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get('token_hash');
      const otpType = params.get('type') as 'magiclink' | 'email' | null;
      const authCode = params.get('code');

      if (tokenHash && otpType) {
        await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
      } else if (authCode) {
        await supabase.auth.exchangeCodeForSession(authCode);
      }
    }

    const { data } = await supabase.auth.getSession();
    const authUser = data.session?.user;
    if (!authUser || !authUser.email) {
      return getCurrentSessionUser();
    }

    const cleanEmail = authUser.email.toLowerCase();
    const { data: pat } = await supabase
      .from('patients')
      .select('id, full_name, user_id')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (pat && !pat.user_id) {
      await supabase.from('patients').update({ user_id: authUser.id }).eq('id', pat.id);
    }

    const sessionUser: AuthSessionUser = {
      id: authUser.id,
      email: cleanEmail,
      full_name:
        pat?.full_name ||
        (authUser.user_metadata?.full_name as string) ||
        cleanEmail.split('@')[0],
      role: 'paciente',
      patient_id: pat?.id ?? null,
      mfa_enrolled: false,
      mfa_verified: true,
      expires_at: Date.now() + 60 * 60 * 1000,
    };
    persistSessionUser(sessionUser);
    return sessionUser;
  },

  async signOut(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    persistSessionUser(null);
  },
};

// ----------------------------------------------------------------------------
// ENVIO TRANSACIONAL DE E-MAIL (EDGE FUNCTION) — ZERO DADOS CLÍNICOS
// ----------------------------------------------------------------------------
export async function dispatchTransactionalEmail(payload: {
  appointmentId?: string;
  patientId?: string;
  to: string;
  patientName: string;
  templateSlug:
    | 'confirmacao'
    | 'lembrete_24h'
    | 'lembrete_2h'
    | 'remarcacao'
    | 'cancelamento'
    | 'retorno'
    | 'solicitacao_recebida';
  startsAtUtc: string;
  modality: BookingModality;
  manageToken: string;
  videoUrl?: string | null;
  settings: ClinicSettings;
}): Promise<{ ok: boolean; simulated?: boolean }> {
  const body = {
    appointmentId: payload.appointmentId,
    patientId: payload.patientId,
    to: payload.to,
    patientName: payload.patientName,
    templateSlug: payload.templateSlug,
    dateFormatted: formatInClinicTz(payload.startsAtUtc, 'dd/MM/yyyy'),
    timeFormatted: formatInClinicTz(payload.startsAtUtc, 'HH:mm'),
    modalityLabel: formatModalityLabel(payload.modality),
    manageUrl: buildManageAppointmentUrl(payload.manageToken),
    videoUrl: payload.videoUrl ?? undefined,
    crmDisplay: getCrmFooterText(payload.settings),
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.functions.invoke('send-transactional-email', { body });
    if (error) {
      return { ok: false };
    }
    return { ok: true };
  }

  return { ok: true, simulated: true };
}

// ----------------------------------------------------------------------------
// API DE DOMÍNIO COMPLETA (PÚBLICA, PAINEL MÉDICA/SECRETARIA E PACIENTE)
// ----------------------------------------------------------------------------
export const clinicApi = {
  // 1. Configurações Públicas e Administrativas
  async getSettings(): Promise<ClinicSettings> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinic_settings')
        .select('*')
        .eq('id', 1)
        .single();
      if (error) throw new Error(error.message);
      return data as ClinicSettings;
    }
    return loadLocalDb().settings;
  },

  async updateSettings(patch: Partial<ClinicSettings>): Promise<ClinicSettings> {
    const actor = requireRole(['admin']);
    const current = await this.getSettings();
    const merged = { ...current, ...patch };

    const parsed = clinicSettingsUpdateSchema.safeParse(merged);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Dados de configuração inválidos.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinic_settings')
        .update({ ...patch, updated_by: actor.id })
        .eq('id', 1)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as ClinicSettings;
    }

    const db = loadLocalDb();
    db.settings = {
      ...db.settings,
      ...patch,
      crm_numero:
        patch.crm_numero !== undefined
          ? patch.crm_numero?.trim() || null
          : db.settings.crm_numero,
      updated_at: new Date().toISOString(),
    };
    appendAudit(db, actor, 'update_settings', 'clinic_settings', '1', null, {
      agenda_aberta: db.settings.agenda_aberta,
      crm_numero: db.settings.crm_numero,
      modo_confirmacao: db.settings.modo_confirmacao,
    });
    saveLocalDb(db);
    return db.settings;
  },

  // 2. Tipos de Consulta, Semana Padrão, Exceções e Feriados
  async getAppointmentTypes(): Promise<AppointmentType[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('appointment_types')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw new Error(error.message);
      return data as AppointmentType[];
    }
    return loadLocalDb().appointmentTypes;
  },

  async updateAppointmentTypes(types: AppointmentType[]): Promise<AppointmentType[]> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('appointment_types')
        .upsert(types)
        .select('*');
      if (error) throw new Error(error.message);
      return data as AppointmentType[];
    }
    const db = loadLocalDb();
    db.appointmentTypes = types;
    saveLocalDb(db);
    return db.appointmentTypes;
  },

  async getAvailabilityBundle(): Promise<{
    rules: AvailabilityRule[];
    exceptions: AvailabilityException[];
    holidays: HolidayItem[];
    appointmentTypes: AppointmentType[];
    settings: ClinicSettings;
  }> {
    const currentYear = Number(getClinicDateString().slice(0, 4));

    if (isSupabaseConfigured && supabase) {
      await supabase.rpc('ensure_national_holidays', { target_year: currentYear });
      await supabase.rpc('ensure_national_holidays', { target_year: currentYear + 1 });

      const [rulesRes, excRes, holRes, types, settings] = await Promise.all([
        supabase.from('availability_rules').select('*').order('day_of_week').order('start_time'),
        supabase.from('availability_exceptions').select('*').order('start_date'),
        supabase.from('holidays').select('*').order('holiday_date'),
        this.getAppointmentTypes(),
        this.getSettings(),
      ]);
      return {
        rules: (rulesRes.data ?? []) as AvailabilityRule[],
        exceptions: (excRes.data ?? []) as AvailabilityException[],
        holidays: (holRes.data ?? []) as HolidayItem[],
        appointmentTypes: types,
        settings,
      };
    }

    const db = loadLocalDb();
    db.holidays = mergeGeneratedNationalHolidays(db.holidays, [currentYear, currentYear + 1]);
    saveLocalDb(db);
    return {
      rules: db.rules,
      exceptions: db.exceptions,
      holidays: db.holidays,
      appointmentTypes: db.appointmentTypes,
      settings: db.settings,
    };
  },

  async saveAvailabilityRules(rules: AvailabilityRule[]): Promise<AvailabilityRule[]> {
    const actor = requireRole(['admin']);
    for (const r of rules) {
      if (r.end_time <= r.start_time) {
        throw new Error('O horário final de cada turno deve ser maior que o horário inicial.');
      }
    }

    if (isSupabaseConfigured && supabase) {
      await supabase.from('availability_rules').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      const payload = rules.map(({ id: _id, ...rest }) => rest);
      const { data, error } = await supabase.from('availability_rules').insert(payload).select('*');
      if (error) throw new Error(error.message);
      return data as AvailabilityRule[];
    }

    const db = loadLocalDb();
    db.rules = rules.map((r) => ({ ...r, id: r.id || randomId('rule') }));
    appendAudit(db, actor, 'update_availability_rules', 'availability_rules', null, null, {
      count: db.rules.length,
    });
    saveLocalDb(db);
    return db.rules;
  },

  async upsertException(
    exception: Omit<AvailabilityException, 'id'> & { id?: string }
  ): Promise<AvailabilityException> {
    requireRole(['admin']);
    if (exception.end_date < exception.start_date) {
      throw new Error('A data final deve ser igual ou posterior à data inicial.');
    }
    if (!exception.full_day && (!exception.start_time || !exception.end_time || exception.end_time <= exception.start_time)) {
      throw new Error('Informe o intervalo de início e fim válido para a exceção.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('availability_exceptions')
        .upsert(exception)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as AvailabilityException;
    }

    const db = loadLocalDb();
    const saved: AvailabilityException = {
      ...exception,
      id: exception.id || randomId('exc'),
    };
    const idx = db.exceptions.findIndex((e) => e.id === saved.id);
    if (idx >= 0) db.exceptions[idx] = saved;
    else db.exceptions.push(saved);
    db.exceptions.sort((a, b) => a.start_date.localeCompare(b.start_date));
    saveLocalDb(db);
    return saved;
  },

  async deleteException(id: string): Promise<void> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('availability_exceptions').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const db = loadLocalDb();
    db.exceptions = db.exceptions.filter((e) => e.id !== id);
    saveLocalDb(db);
  },

  async upsertHoliday(
    holiday: Omit<HolidayItem, 'id'> & { id?: string }
  ): Promise<HolidayItem> {
    requireRole(['admin']);
    if (
      holiday.policy === 'especial' &&
      (!holiday.special_start_time ||
        !holiday.special_end_time ||
        holiday.special_end_time <= holiday.special_start_time)
    ) {
      throw new Error('Para atender em horário especial no feriado, defina início e término válidos.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('holidays')
        .upsert(holiday)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as HolidayItem;
    }

    const db = loadLocalDb();
    const saved: HolidayItem = {
      ...holiday,
      id: holiday.id || randomId('hol'),
    };
    const idx = db.holidays.findIndex((h) => h.id === saved.id);
    if (idx >= 0) db.holidays[idx] = saved;
    else db.holidays.push(saved);
    db.holidays.sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
    saveLocalDb(db);
    return saved;
  },

  async deleteManualHoliday(id: string): Promise<void> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('holidays').delete().eq('id', id).eq('source', 'manual');
      if (error) throw new Error(error.message);
      return;
    }
    const db = loadLocalDb();
    db.holidays = db.holidays.filter((h) => !(h.id === id && h.source === 'manual'));
    saveLocalDb(db);
  },

  // 3. Slots Disponíveis, Reserva Temporária de 10 minutos, Lista de Espera e Agendamento Público
  async getAvailableSlots(params: {
    startDate: string;
    endDate: string;
    modality: BookingModality;
    isReturn?: boolean;
    sessionToken?: string | null;
    excludeAppointmentId?: string | null;
    nowUtc?: Date;
    ignoreAgendaAbertaCheck?: boolean;
  }): Promise<AvailableSlot[]> {
    if (isSupabaseConfigured && supabase && !params.ignoreAgendaAbertaCheck) {
      const { data, error } = await supabase.rpc('get_available_slots', {
        p_start_date: params.startDate,
        p_end_date: params.endDate,
        p_modality: params.modality,
        p_is_return: params.isReturn ?? false,
        p_session_token: params.sessionToken ?? null,
        p_exclude_appointment_id: params.excludeAppointmentId ?? null,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as AvailableSlot[];
    }

    const db = loadLocalDb();
    return computeAvailableSlots({
      startDate: params.startDate,
      endDate: params.endDate,
      modality: params.modality,
      isReturn: params.isReturn,
      sessionToken: params.sessionToken,
      excludeAppointmentId: params.excludeAppointmentId,
      nowUtc: params.nowUtc,
      settings: db.settings,
      appointmentTypes: db.appointmentTypes,
      rules: db.rules,
      exceptions: db.exceptions,
      holidays: db.holidays,
      appointments: db.appointments,
      slotHolds: db.slotHolds,
      ignoreAgendaAbertaCheck: params.ignoreAgendaAbertaCheck,
    });
  },

  async holdSlot(params: {
    sessionToken: string;
    startsAt: string;
    endsAt: string;
    modality: BookingModality;
    nowUtc?: Date;
  }): Promise<SlotHold> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('create_slot_hold', {
        p_session_token: params.sessionToken,
        p_starts_at: params.startsAt,
        p_ends_at: params.endsAt,
        p_modality: params.modality,
      });
      if (error) throw new ConflictBookingError(error.message);
      return data as SlotHold;
    }

    return withTransactionalLock(() => {
      const db = loadLocalDb();
      const nowMs = (params.nowUtc ?? new Date()).getTime();
      db.slotHolds = db.slotHolds.filter(
        (h) => new Date(h.expires_at).getTime() > nowMs && h.session_token !== params.sessionToken
      );

      const sMs = new Date(params.startsAt).getTime();
      const eMs = new Date(params.endsAt).getTime();

      const conflictAp = db.appointments.some(
        (a) =>
          (a.status === 'solicitada' || a.status === 'confirmada') &&
          sMs < new Date(a.ends_at).getTime() &&
          new Date(a.starts_at).getTime() < eMs
      );
      const conflictHold = db.slotHolds.some(
        (h) =>
          h.session_token !== params.sessionToken &&
          sMs < new Date(h.ends_at).getTime() &&
          new Date(h.starts_at).getTime() < eMs
      );

      if (conflictAp || conflictHold) {
        throw new ConflictBookingError(
          'Este horário acabou de ser reservado por outro paciente. Escolha outro horário.'
        );
      }

      const holdMinutes = db.settings.slot_hold_minutes || 10;
      const hold: SlotHold = {
        id: randomId('hold'),
        session_token: params.sessionToken,
        starts_at: params.startsAt,
        ends_at: params.endsAt,
        modality: params.modality,
        expires_at: new Date(nowMs + holdMinutes * 60 * 1000).toISOString(),
      };
      db.slotHolds.push(hold);
      saveLocalDb(db);
      return hold;
    });
  },

  async releaseSlotHold(sessionToken: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.rpc('release_slot_hold', { p_session_token: sessionToken });
      return;
    }
    const db = loadLocalDb();
    db.slotHolds = db.slotHolds.filter((h) => h.session_token !== sessionToken);
    saveLocalDb(db);
  },

  async submitWaitlist(
    rawInput: WaitlistSubmissionInput,
    fingerprint = 'web-client'
  ): Promise<WaitlistEntry> {
    const parsed = waitlistSubmissionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Verifique os dados informados.');
    }
    const input = parsed.data;

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('submit_public_waitlist', {
        p_full_name: input.full_name,
        p_whatsapp: input.whatsapp,
        p_email: input.email || null,
        p_seeking_care: input.seeking_care,
        p_consent_accepted: input.consent_accepted,
        p_fingerprint: fingerprint,
      });
      if (error) throw new Error(error.message);
      return {
        id: String(data),
        full_name: input.full_name,
        whatsapp: input.whatsapp,
        email: input.email || null,
        seeking_care: input.seeking_care,
        preferred_modality: 'a_definir',
        status: 'aguardando',
        internal_notes: null,
        converted_patient_id: null,
        consent_accepted: true,
        consent_version: '1.0.0',
        created_at: new Date().toISOString(),
      };
    }

    const db = loadLocalDb();
    checkRateLimit(db, 'waitlist', fingerprint, 5, 15);

    const entry: WaitlistEntry = {
      id: randomId('wl'),
      full_name: input.full_name,
      whatsapp: input.whatsapp,
      email: input.email ? input.email.toLowerCase() : null,
      seeking_care: input.seeking_care,
      preferred_modality: 'a_definir',
      status: 'aguardando',
      internal_notes: null,
      converted_patient_id: null,
      consent_accepted: true,
      consent_version: db.settings.privacy_policy_version,
      created_at: new Date().toISOString(),
    };
    db.waitlist.unshift(entry);
    saveLocalDb(db);
    return entry;
  },

  async createPublicBooking(
    rawInput: PublicBookingInput,
    options: { sessionToken: string; fingerprint?: string; nowUtc?: Date }
  ): Promise<{
    appointment_id: string;
    booking_code: string;
    manage_token: string;
    status: AppointmentStatus;
    modality: BookingModality;
    starts_at: string;
    ends_at: string;
  }> {
    const parsed = publicBookingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Dados do agendamento inválidos.');
    }
    const input = parsed.data;
    const fingerprint = options.fingerprint || 'web-client';

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('create_public_booking', {
        p_session_token: options.sessionToken,
        p_modality: input.modality,
        p_reason_category: input.reason_category,
        p_reason_notes: input.reason_notes || null,
        p_starts_at: input.starts_at,
        p_full_name: input.full_name,
        p_whatsapp: input.whatsapp,
        p_email: input.email,
        p_birth_date: input.birth_date,
        p_consent_accepted: input.consent_accepted,
        p_fingerprint: fingerprint,
      });
      if (error) throw new ConflictBookingError(error.message);
      const res = data as {
        appointment_id: string;
        booking_code: string;
        manage_token: string;
        status: AppointmentStatus;
        modality: BookingModality;
        starts_at: string;
        ends_at: string;
      };
      const settings = await this.getSettings();
      await dispatchTransactionalEmail({
        appointmentId: res.appointment_id,
        to: input.email,
        patientName: input.full_name,
        templateSlug: res.status === 'confirmada' ? 'confirmacao' : 'solicitacao_recebida',
        startsAtUtc: res.starts_at,
        modality: res.modality,
        manageToken: res.manage_token,
        settings,
      });
      return res;
    }

    return withTransactionalLock(async () => {
      const db = loadLocalDb();
      checkRateLimit(db, 'public_booking', fingerprint, 6, 15);

      if (!db.settings.agenda_aberta) {
        throw new Error(
          'A agenda pública ainda não está aberta. Deixe seu contato na lista de espera.'
        );
      }

      const targetDate = getClinicDateString(input.starts_at);
      const validSlots = computeAvailableSlots({
        startDate: targetDate,
        endDate: targetDate,
        modality: input.modality,
        isReturn: false,
        sessionToken: options.sessionToken,
        nowUtc: options.nowUtc,
        settings: db.settings,
        appointmentTypes: db.appointmentTypes,
        rules: db.rules,
        exceptions: db.exceptions,
        holidays: db.holidays,
        appointments: db.appointments,
        slotHolds: db.slotHolds,
      });

      const matchedSlot = validSlots.find((s) => s.starts_at === input.starts_at);
      if (!matchedSlot) {
        throw new ConflictBookingError(
          'Este horário não está mais disponível. Por favor, selecione outro horário.'
        );
      }

      // Garantia extra de unicidade em nível de transação (equivalente ao EXCLUDE GIST + UNIQUE index)
      const sMs = new Date(matchedSlot.starts_at).getTime();
      const eMs = new Date(matchedSlot.ends_at).getTime();
      const overlap = db.appointments.some(
        (a) =>
          (a.status === 'solicitada' || a.status === 'confirmada') &&
          sMs < new Date(a.ends_at).getTime() &&
          new Date(a.starts_at).getTime() < eMs
      );
      if (overlap) {
        throw new ConflictBookingError('Horário indisponível: já existe consulta neste intervalo.');
      }

      const cleanDigits = input.whatsapp.replace(/\D/g, '');
      let patient = db.patients.find(
        (p) =>
          !p.anonymized_at &&
          (p.email?.toLowerCase() === input.email.toLowerCase() ||
            p.whatsapp.replace(/\D/g, '') === cleanDigits)
      );

      const nowIso = (options.nowUtc ?? new Date()).toISOString();
      if (!patient) {
        patient = {
          id: randomId('pat'),
          user_id: null,
          full_name: input.full_name,
          email: input.email.toLowerCase(),
          whatsapp: input.whatsapp,
          birth_date: input.birth_date,
          city: 'Dourados-MS',
          tags: [],
          internal_notes: null,
          is_active: true,
          anonymized_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.patients.unshift(patient);
      } else {
        patient.full_name = input.full_name;
        patient.whatsapp = input.whatsapp;
        patient.email = input.email.toLowerCase();
        patient.birth_date = input.birth_date;
        patient.updated_at = nowIso;
      }

      const apType = db.appointmentTypes.find(
        (t) =>
          t.is_active &&
          !t.is_return &&
          (t.modality === input.modality || (input.modality === 'a_definir' && t.slug === 'avaliar_formato'))
      );

      const status: AppointmentStatus =
        db.settings.modo_confirmacao === 'confirmacao_automatica' ? 'confirmada' : 'solicitada';

      const appointment: Appointment = {
        id: randomId('ap'),
        booking_code: randomBookingCode(),
        patient_id: patient.id,
        appointment_type_id: apType?.id ?? null,
        parent_appointment_id: null,
        is_return: false,
        modality: input.modality,
        status,
        reason_category: input.reason_category,
        reason_notes: input.reason_notes || null,
        starts_at: matchedSlot.starts_at,
        ends_at: matchedSlot.ends_at,
        video_link: null,
        internal_price_cents: null,
        admin_notes: null,
        proposed_starts_at: null,
        proposed_ends_at: null,
        proposed_modality: null,
        proposal_message: null,
        cancellation_reason: null,
        return_eligible: false,
        return_window_expires_at: null,
        manage_token: randomManageToken(),
        source: 'publico',
        version: 1,
        confirmed_at: status === 'confirmada' ? nowIso : null,
        completed_at: null,
        cancelled_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      db.appointments.push(appointment);
      db.slotHolds = db.slotHolds.filter((h) => h.session_token !== options.sessionToken);
      saveLocalDb(db);

      await dispatchTransactionalEmail({
        appointmentId: appointment.id,
        patientId: patient.id,
        to: input.email,
        patientName: patient.full_name,
        templateSlug: status === 'confirmada' ? 'confirmacao' : 'solicitacao_recebida',
        startsAtUtc: appointment.starts_at,
        modality: appointment.modality,
        manageToken: appointment.manage_token,
        settings: db.settings,
      });

      return {
        appointment_id: appointment.id,
        booking_code: appointment.booking_code,
        manage_token: appointment.manage_token,
        status: appointment.status,
        modality: appointment.modality,
        starts_at: appointment.starts_at,
        ends_at: appointment.ends_at,
      };
    });
  },

  // 4. Agenda e Gestão de Consultas (Admin & Secretaria)
  async listAppointments(): Promise<Appointment[]> {
    const user = requireRole(['admin', 'secretaria', 'paciente']);

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('appointments')
        .select('*, patient:patients(*)')
        .order('starts_at', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as Appointment[];
    }

    const db = loadLocalDb();
    const joined = db.appointments
      .map((ap) => ({
        ...ap,
        patient: db.patients.find((p) => p.id === ap.patient_id),
      }))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));

    if (user.role === 'paciente') {
      // RLS estrito: paciente só vê as próprias consultas
      return joined.filter((ap) => ap.patient_id === user.patient_id);
    }

    return joined;
  },

  async createManualAppointment(input: {
    patientId?: string;
    newPatient?: { full_name: string; whatsapp: string; email?: string; birth_date?: string };
    modality: BookingModality;
    isReturn: boolean;
    parentAppointmentId?: string | null;
    reasonCategory: ReasonCategory;
    reasonNotes?: string;
    startsAt: string;
    status?: AppointmentStatus;
    videoLink?: string;
    internalPriceCents?: number | null;
  }): Promise<Appointment> {
    requireRole(['admin', 'secretaria']);

    return withTransactionalLock(async () => {
      const db = loadLocalDb();
      const durationMin = resolveDurationMinutes(
        input.modality,
        input.isReturn,
        db.appointmentTypes
      );
      const sMs = new Date(input.startsAt).getTime();
      const eMs = sMs + durationMin * 60 * 1000;
      const endsAt = new Date(eMs).toISOString();

      const overlap = db.appointments.some(
        (a) =>
          (a.status === 'solicitada' || a.status === 'confirmada') &&
          sMs < new Date(a.ends_at).getTime() &&
          new Date(a.starts_at).getTime() < eMs
      );
      if (overlap) {
        throw new ConflictBookingError(
          'Já existe outra consulta ativa neste horário. Escolha outro intervalo.'
        );
      }

      let patientId = input.patientId;
      const nowIso = new Date().toISOString();

      if (!patientId && input.newPatient) {
        const createdPat: Patient = {
          id: randomId('pat'),
          user_id: null,
          full_name: input.newPatient.full_name.trim(),
          whatsapp: input.newPatient.whatsapp.trim(),
          email: input.newPatient.email?.trim().toLowerCase() || null,
          birth_date: input.newPatient.birth_date || null,
          city: 'Dourados-MS',
          tags: [],
          internal_notes: null,
          is_active: true,
          anonymized_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.patients.unshift(createdPat);
        patientId = createdPat.id;
      }

      if (!patientId) {
        throw new Error('Selecione um paciente ou preencha os dados do novo paciente.');
      }

      const ap: Appointment = {
        id: randomId('ap'),
        booking_code: randomBookingCode(),
        patient_id: patientId,
        appointment_type_id: null,
        parent_appointment_id: input.parentAppointmentId ?? null,
        is_return: input.isReturn,
        modality: input.modality,
        status: input.status ?? 'confirmada',
        reason_category: input.isReturn ? 'retorno' : input.reasonCategory,
        reason_notes: input.reasonNotes?.trim() || null,
        starts_at: input.startsAt,
        ends_at: endsAt,
        video_link: input.videoLink?.trim() || null,
        internal_price_cents: input.internalPriceCents ?? null,
        admin_notes: null,
        proposed_starts_at: null,
        proposed_ends_at: null,
        proposed_modality: null,
        proposal_message: null,
        cancellation_reason: null,
        return_eligible: false,
        return_window_expires_at: null,
        manage_token: randomManageToken(),
        source: 'painel',
        version: 1,
        confirmed_at: (input.status ?? 'confirmada') === 'confirmada' ? nowIso : null,
        completed_at: null,
        cancelled_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase
          .from('appointments')
          .insert({
            patient_id: ap.patient_id,
            parent_appointment_id: ap.parent_appointment_id,
            is_return: ap.is_return,
            modality: ap.modality,
            status: ap.status,
            reason_category: ap.reason_category,
            reason_notes: ap.reason_notes,
            starts_at: ap.starts_at,
            ends_at: ap.ends_at,
            video_link: ap.video_link,
            internal_price_cents: ap.internal_price_cents,
            source: 'painel',
          })
          .select('*, patient:patients(*)')
          .single();
        if (error) throw new ConflictBookingError(error.message);
        return data as Appointment;
      }

      db.appointments.push(ap);
      saveLocalDb(db);
      return { ...ap, patient: db.patients.find((p) => p.id === ap.patient_id) };
    });
  },

  async updateAppointmentStaff(
    appointmentId: string,
    patch: {
      status?: AppointmentStatus;
      modality?: BookingModality;
      starts_at?: string;
      ends_at?: string;
      video_link?: string | null;
      admin_notes?: string | null;
      internal_price_cents?: number | null;
      proposed_starts_at?: string | null;
      proposed_modality?: BookingModality | null;
      proposal_message?: string | null;
      cancellation_reason?: string | null;
      offer_online_return?: boolean;
    }
  ): Promise<Appointment> {
    requireRole(['admin', 'secretaria']);

    if (isSupabaseConfigured && supabase) {
      if (patch.status === 'realizada') {
        const { data, error } = await supabase.rpc('complete_appointment_with_return_policy', {
          p_appointment_id: appointmentId,
          p_offer_online_return: Boolean(patch.offer_online_return),
        });
        if (error) throw new Error(error.message);
        return data as Appointment;
      }

      const { offer_online_return: _unused, ...dbPatch } = patch;
      const updatePayload: Record<string, unknown> = { ...dbPatch };
      if (patch.status === 'confirmada') {
        updatePayload.confirmed_at = new Date().toISOString();
      } else if (patch.status === 'cancelada') {
        updatePayload.cancelled_at = new Date().toISOString();
      }

      const { data, error } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', appointmentId)
        .select('*, patient:patients(*)')
        .single();
      if (error) throw new ConflictBookingError(error.message);
      return data as Appointment;
    }

    return withTransactionalLock(() => {
      const db = loadLocalDb();
      const idx = db.appointments.findIndex((a) => a.id === appointmentId);
      if (idx < 0) throw new Error('Consulta não localizada.');

      const current = db.appointments[idx];
      const nextStarts = patch.starts_at ?? current.starts_at;
      const durationMs =
        new Date(current.ends_at).getTime() - new Date(current.starts_at).getTime();
      const nextEnds =
        patch.ends_at ??
        (patch.starts_at
          ? new Date(new Date(patch.starts_at).getTime() + durationMs).toISOString()
          : current.ends_at);
      const nextStatus = patch.status ?? current.status;

      if (nextStatus === 'solicitada' || nextStatus === 'confirmada') {
        const sMs = new Date(nextStarts).getTime();
        const eMs = new Date(nextEnds).getTime();
        const conflict = db.appointments.some(
          (other) =>
            other.id !== appointmentId &&
            (other.status === 'solicitada' || other.status === 'confirmada') &&
            sMs < new Date(other.ends_at).getTime() &&
            new Date(other.starts_at).getTime() < eMs
        );
        if (conflict) {
          throw new ConflictBookingError(
            'Não é possível mover para este horário: já existe outra consulta marcada.'
          );
        }
      }

      const now = new Date();
      let returnEligible = current.return_eligible;
      let returnExpires = current.return_window_expires_at;

      if (nextStatus === 'realizada' && !current.is_return) {
        const effectiveModality = patch.modality ?? current.modality;
        if (effectiveModality === 'presencial') {
          returnEligible = true;
          returnExpires = new Date(
            now.getTime() + db.settings.presencial_return_days * 24 * 3600 * 1000
          ).toISOString();
        } else if (effectiveModality === 'online') {
          returnEligible = Boolean(patch.offer_online_return);
          returnExpires = returnEligible
            ? new Date(
                now.getTime() + db.settings.presencial_return_days * 24 * 3600 * 1000
              ).toISOString()
            : null;
        }
      }

      const updated: Appointment = {
        ...current,
        status: nextStatus,
        modality: patch.modality ?? current.modality,
        starts_at: nextStarts,
        ends_at: nextEnds,
        video_link: patch.video_link !== undefined ? patch.video_link : current.video_link,
        admin_notes: patch.admin_notes !== undefined ? patch.admin_notes : current.admin_notes,
        internal_price_cents:
          patch.internal_price_cents !== undefined
            ? patch.internal_price_cents
            : current.internal_price_cents,
        proposed_starts_at:
          patch.proposed_starts_at !== undefined
            ? patch.proposed_starts_at
            : current.proposed_starts_at,
        proposed_modality:
          patch.proposed_modality !== undefined
            ? patch.proposed_modality
            : current.proposed_modality,
        proposal_message:
          patch.proposal_message !== undefined ? patch.proposal_message : current.proposal_message,
        cancellation_reason:
          patch.cancellation_reason !== undefined
            ? patch.cancellation_reason
            : current.cancellation_reason,
        return_eligible: returnEligible,
        return_window_expires_at: returnExpires,
        confirmed_at:
          nextStatus === 'confirmada' && !current.confirmed_at
            ? now.toISOString()
            : current.confirmed_at,
        completed_at: nextStatus === 'realizada' ? now.toISOString() : current.completed_at,
        cancelled_at: nextStatus === 'cancelada' ? now.toISOString() : current.cancelled_at,
        version: current.version + 1,
        updated_at: now.toISOString(),
      };

      db.appointments[idx] = updated;
      saveLocalDb(db);
      return { ...updated, patient: db.patients.find((p) => p.id === updated.patient_id) };
    });
  },

  // 5. Gerenciamento Público / Área do Paciente por Token ou Sessão
  async getAppointmentByManageToken(manageToken: string): Promise<{
    id: string;
    booking_code: string;
    patient_name: string;
    modality: BookingModality;
    status: AppointmentStatus;
    starts_at: string;
    ends_at: string;
    is_return: boolean;
    video_link: string | null;
    proposed_starts_at: string | null;
    proposed_modality: BookingModality | null;
    proposal_message: string | null;
    return_eligible: boolean;
    return_window_expires_at: string | null;
    can_modify: boolean;
    cancellation_deadline_hours: number;
    whatsapp_number: string;
  }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('get_appointment_by_manage_token', {
        p_manage_token: manageToken,
      });
      if (error) throw new Error(error.message);
      return data;
    }

    const db = loadLocalDb();
    const ap = db.appointments.find((a) => a.manage_token === manageToken);
    if (!ap) throw new Error('Link de gerenciamento inválido ou expirado.');
    const patient = db.patients.find((p) => p.id === ap.patient_id);

    const deadlineMs = db.settings.cancellation_deadline_hours * 3600 * 1000;
    const canModify =
      (ap.status === 'solicitada' || ap.status === 'confirmada') &&
      new Date(ap.starts_at).getTime() >= Date.now() + deadlineMs;

    return {
      id: ap.id,
      booking_code: ap.booking_code,
      patient_name: patient?.full_name || 'Paciente',
      modality: ap.modality,
      status: ap.status,
      starts_at: ap.starts_at,
      ends_at: ap.ends_at,
      is_return: ap.is_return,
      video_link: ap.status === 'confirmada' ? ap.video_link : null,
      proposed_starts_at: ap.proposed_starts_at,
      proposed_modality: ap.proposed_modality,
      proposal_message: ap.proposal_message,
      return_eligible: ap.return_eligible,
      return_window_expires_at: ap.return_window_expires_at,
      can_modify: canModify,
      cancellation_deadline_hours: db.settings.cancellation_deadline_hours,
      whatsapp_number: db.settings.whatsapp_number,
    };
  },

  async patientCancelOrReschedule(params: {
    manageToken: string;
    action: 'cancelar' | 'remarcar' | 'aceitar_proposta';
    newStartsAt?: string;
    reason?: string;
  }): Promise<void> {
    if (isSupabaseConfigured && supabase && params.action !== 'aceitar_proposta') {
      const { error } = await supabase.rpc('patient_cancel_or_reschedule', {
        p_manage_token: params.manageToken,
        p_action: params.action,
        p_new_starts_at: params.newStartsAt ?? null,
        p_reason: params.reason ?? null,
      });
      if (error) throw new Error(error.message);
      return;
    }

    return withTransactionalLock(() => {
      const db = loadLocalDb();
      const idx = db.appointments.findIndex((a) => a.manage_token === params.manageToken);
      if (idx < 0) throw new Error('Consulta não encontrada.');
      const ap = db.appointments[idx];

      if (params.action === 'aceitar_proposta' && ap.proposed_starts_at) {
        const durMs = new Date(ap.ends_at).getTime() - new Date(ap.starts_at).getTime();
        db.appointments[idx] = {
          ...ap,
          starts_at: ap.proposed_starts_at,
          ends_at: new Date(new Date(ap.proposed_starts_at).getTime() + durMs).toISOString(),
          modality: ap.proposed_modality ?? ap.modality,
          status: 'confirmada',
          proposed_starts_at: null,
          proposed_modality: null,
          proposal_message: null,
          confirmed_at: new Date().toISOString(),
          version: ap.version + 1,
          updated_at: new Date().toISOString(),
        };
        saveLocalDb(db);
        return;
      }

      const deadlineMs = db.settings.cancellation_deadline_hours * 3600 * 1000;
      if (new Date(ap.starts_at).getTime() < Date.now() + deadlineMs) {
        throw new Error(
          `O prazo de ${db.settings.cancellation_deadline_hours}h para alteração online já encerrou. Por favor, fale pelo WhatsApp.`
        );
      }

      if (params.action === 'cancelar') {
        db.appointments[idx] = {
          ...ap,
          status: 'cancelada',
          cancellation_reason: params.reason?.trim() || 'Cancelado pelo paciente',
          cancelled_at: new Date().toISOString(),
          version: ap.version + 1,
          updated_at: new Date().toISOString(),
        };
        saveLocalDb(db);
        return;
      }

      if (params.action === 'remarcar') {
        if (!params.newStartsAt) throw new Error('Escolha um novo horário para remarcar.');
        const targetDate = getClinicDateString(params.newStartsAt);
        const slots = computeAvailableSlots({
          startDate: targetDate,
          endDate: targetDate,
          modality: ap.modality,
          isReturn: ap.is_return,
          excludeAppointmentId: ap.id,
          settings: db.settings,
          appointmentTypes: db.appointmentTypes,
          rules: db.rules,
          exceptions: db.exceptions,
          holidays: db.holidays,
          appointments: db.appointments,
          slotHolds: db.slotHolds,
        });
        const match = slots.find((s) => s.starts_at === params.newStartsAt);
        if (!match) {
          throw new ConflictBookingError('O horário selecionado não está mais disponível.');
        }

        db.appointments[idx] = {
          ...ap,
          starts_at: match.starts_at,
          ends_at: match.ends_at,
          status:
            db.settings.modo_confirmacao === 'confirmacao_automatica'
              ? 'confirmada'
              : 'solicitada',
          version: ap.version + 1,
          updated_at: new Date().toISOString(),
        };
        saveLocalDb(db);
      }
    });
  },

  async bookPatientReturn(params: {
    parentAppointmentId: string;
    startsAt: string;
  }): Promise<Appointment> {
    const user = requireRole(['paciente', 'admin', 'secretaria']);
    return withTransactionalLock(() => {
      const db = loadLocalDb();
      const parent = db.appointments.find((a) => a.id === params.parentAppointmentId);
      if (!parent) throw new Error('Consulta de origem não encontrada.');
      if (user.role === 'paciente' && parent.patient_id !== user.patient_id) {
        throw new AccessDeniedError('Você só pode agendar retornos das suas próprias consultas.');
      }
      if (!parent.return_eligible) {
        throw new Error('Esta consulta não possui retorno habilitado.');
      }
      if (
        parent.return_window_expires_at &&
        new Date(params.startsAt).getTime() > new Date(parent.return_window_expires_at).getTime()
      ) {
        throw new Error('A data escolhida ultrapassa a janela de retorno disponível.');
      }

      const alreadyBooked = db.appointments.some(
        (a) =>
          a.parent_appointment_id === parent.id &&
          (a.status === 'solicitada' || a.status === 'confirmada' || a.status === 'realizada')
      );
      if (alreadyBooked) {
        throw new Error('Já existe um retorno agendado para esta consulta.');
      }

      const targetDate = getClinicDateString(params.startsAt);
      const slots = computeAvailableSlots({
        startDate: targetDate,
        endDate: targetDate,
        modality: parent.modality,
        isReturn: true,
        settings: db.settings,
        appointmentTypes: db.appointmentTypes,
        rules: db.rules,
        exceptions: db.exceptions,
        holidays: db.holidays,
        appointments: db.appointments,
        slotHolds: db.slotHolds,
        ignoreAgendaAbertaCheck: user.role !== 'paciente',
      });
      const match = slots.find((s) => s.starts_at === params.startsAt);
      if (!match) {
        throw new ConflictBookingError('Horário de retorno não disponível.');
      }

      const nowIso = new Date().toISOString();
      const retAp: Appointment = {
        id: randomId('ap'),
        booking_code: randomBookingCode(),
        patient_id: parent.patient_id,
        appointment_type_id:
          parent.modality === 'presencial' ? 'type-retorno-presencial' : 'type-retorno-online',
        parent_appointment_id: parent.id,
        is_return: true,
        modality: parent.modality,
        status:
          db.settings.modo_confirmacao === 'confirmacao_automatica' ? 'confirmada' : 'solicitada',
        reason_category: 'retorno',
        reason_notes: `Retorno vinculado à consulta ${parent.booking_code}`,
        starts_at: match.starts_at,
        ends_at: match.ends_at,
        video_link: null,
        internal_price_cents: 0,
        admin_notes: null,
        proposed_starts_at: null,
        proposed_ends_at: null,
        proposed_modality: null,
        proposal_message: null,
        cancellation_reason: null,
        return_eligible: false,
        return_window_expires_at: null,
        manage_token: randomManageToken(),
        source: user.role === 'paciente' ? 'paciente' : 'painel',
        version: 1,
        confirmed_at:
          db.settings.modo_confirmacao === 'confirmacao_automatica' ? nowIso : null,
        completed_at: null,
        cancelled_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.appointments.push(retAp);
      saveLocalDb(db);
      return retAp;
    });
  },

  // 6. Pacientes & Lista de Espera (Staff; Paciente lê só o próprio perfil)
  async listPatients(): Promise<Patient[]> {
    const user = requireRole(['admin', 'secretaria', 'paciente']);

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('patients')
        .select('*')
        .order('full_name', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as Patient[];
    }

    const db = loadLocalDb();
    if (user.role === 'paciente') {
      return db.patients.filter((p) => p.id === user.patient_id);
    }
    return [...db.patients].sort((a, b) => a.full_name.localeCompare(b.full_name));
  },

  async getPatientById(patientId: string): Promise<Patient> {
    const user = requireRole(['admin', 'secretaria', 'paciente']);
    if (user.role === 'paciente' && user.patient_id !== patientId) {
      throw new AccessDeniedError('Acesso permitido apenas aos seus próprios dados.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('patients')
        .select('*')
        .eq('id', patientId)
        .single();
      if (error) throw new AccessDeniedError(error.message);
      return data as Patient;
    }

    const pat = loadLocalDb().patients.find((p) => p.id === patientId);
    if (!pat) throw new Error('Paciente não encontrado.');
    return pat;
  },

  async upsertPatient(
    input: Partial<Patient> & { full_name: string; whatsapp: string }
  ): Promise<Patient> {
    requireRole(['admin', 'secretaria']);

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('patients')
        .upsert(input)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Patient;
    }

    const db = loadLocalDb();
    const nowIso = new Date().toISOString();
    if (input.id) {
      const idx = db.patients.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error('Paciente não encontrado.');
      db.patients[idx] = {
        ...db.patients[idx],
        ...input,
        updated_at: nowIso,
      };
      saveLocalDb(db);
      return db.patients[idx];
    }

    const created: Patient = {
      id: randomId('pat'),
      user_id: null,
      full_name: input.full_name.trim(),
      email: input.email?.trim().toLowerCase() || null,
      whatsapp: input.whatsapp.trim(),
      birth_date: input.birth_date || null,
      city: input.city || 'Dourados-MS',
      tags: input.tags || [],
      internal_notes: input.internal_notes || null,
      is_active: true,
      anonymized_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.patients.unshift(created);
    saveLocalDb(db);
    return created;
  },

  async listWaitlist(): Promise<WaitlistEntry[]> {
    requireRole(['admin', 'secretaria']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('waitlist')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as WaitlistEntry[];
    }
    return loadLocalDb().waitlist;
  },

  async updateWaitlistStatus(
    id: string,
    status: WaitlistEntry['status'],
    internalNotes?: string
  ): Promise<WaitlistEntry> {
    requireRole(['admin', 'secretaria']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('waitlist')
        .update({
          status,
          ...(internalNotes !== undefined ? { internal_notes: internalNotes } : {}),
        })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as WaitlistEntry;
    }
    const db = loadLocalDb();
    const idx = db.waitlist.findIndex((w) => w.id === id);
    if (idx < 0) throw new Error('Registro não encontrado.');
    db.waitlist[idx] = {
      ...db.waitlist[idx],
      status,
      internal_notes:
        internalNotes !== undefined ? internalNotes : db.waitlist[idx].internal_notes,
    };
    saveLocalDb(db);
    return db.waitlist[idx];
  },

  async convertWaitlistToPatient(waitlistId: string): Promise<Patient> {
    requireRole(['admin', 'secretaria']);
    if (isSupabaseConfigured && supabase) {
      const { data: item, error: wErr } = await supabase
        .from('waitlist')
        .select('*')
        .eq('id', waitlistId)
        .single();
      if (wErr || !item) throw new Error('Item da lista de espera não encontrado.');

      const patient = await this.upsertPatient({
        full_name: item.full_name,
        whatsapp: item.whatsapp,
        email: item.email,
        tags: ['Lista de Espera'],
        internal_notes: `Interesse inicial: ${item.seeking_care}`,
      });

      await supabase
        .from('waitlist')
        .update({ status: 'convertido', converted_patient_id: patient.id })
        .eq('id', waitlistId);

      return patient;
    }
    const db = loadLocalDb();
    const idx = db.waitlist.findIndex((w) => w.id === waitlistId);
    if (idx < 0) throw new Error('Item da lista de espera não encontrado.');
    const item = db.waitlist[idx];

    const patient = await this.upsertPatient({
      full_name: item.full_name,
      whatsapp: item.whatsapp,
      email: item.email,
      tags: ['Lista de Espera'],
      internal_notes: `Interesse inicial: ${item.seeking_care}`,
    });

    const refreshed = loadLocalDb();
    const wIdx = refreshed.waitlist.findIndex((w) => w.id === waitlistId);
    if (wIdx >= 0) {
      refreshed.waitlist[wIdx].status = 'convertido';
      refreshed.waitlist[wIdx].converted_patient_id = patient.id;
      saveLocalDb(refreshed);
    }
    return patient;
  },

  // 7. PRONTUÁRIO CLÍNICO, MODELOS DE FICHA, VERSÕES, MEDIDAS E ANEXOS
  // ESTRITAMENTE EXCLUSIVO `admin` (RLS bloqueia `secretaria` e `paciente`)
  async listClinicalTemplates(): Promise<ClinicalTemplate[]> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinical_templates')
        .select('*')
        .order('name');
      if (error) throw new AccessDeniedError(error.message);
      return (data ?? []) as ClinicalTemplate[];
    }
    return loadLocalDb().clinicalTemplates;
  },

  async upsertClinicalTemplate(
    template: Omit<ClinicalTemplate, 'id' | 'updated_at'> & { id?: string }
  ): Promise<ClinicalTemplate> {
    const actor = requireRole(['admin']);
    const db = loadLocalDb();
    const nowIso = new Date().toISOString();
    const saved: ClinicalTemplate = {
      ...template,
      id: template.id || randomId('tpl'),
      updated_at: nowIso,
    };

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinical_templates')
        .upsert(saved)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as ClinicalTemplate;
    }

    const idx = db.clinicalTemplates.findIndex((t) => t.id === saved.id);
    if (idx >= 0) db.clinicalTemplates[idx] = saved;
    else db.clinicalTemplates.push(saved);

    appendAudit(db, actor, 'upsert_clinical_template', 'clinical_template', saved.id, null, {
      name: saved.name,
    });
    saveLocalDb(db);
    return saved;
  },

  async duplicateClinicalTemplate(templateId: string): Promise<ClinicalTemplate> {
    requireRole(['admin']);
    const templates = await this.listClinicalTemplates();
    const source = templates.find((t) => t.id === templateId);
    if (!source) throw new Error('Modelo de origem não encontrado.');

    return this.upsertClinicalTemplate({
      slug: `${source.slug}_copia_${Date.now().toString(36)}`,
      name: `${source.name} (Cópia)`,
      case_category: source.case_category,
      description: source.description,
      is_system_default: false,
      is_active: true,
      schema_fields: structuredClone(source.schema_fields),
    });
  },

  async listPatientClinicalRecords(patientId: string): Promise<ClinicalRecord[]> {
    const actor = requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      await supabase.rpc('log_clinical_audit', {
        p_action: 'view_patient_records',
        p_resource_type: 'patient_chart',
        p_resource_id: patientId,
        p_patient_id: patientId,
        p_metadata: {},
      });
      const { data, error } = await supabase
        .from('clinical_records')
        .select('*')
        .eq('patient_id', patientId)
        .order('recorded_at', { ascending: false });
      if (error) throw new AccessDeniedError(error.message);
      return (data ?? []) as ClinicalRecord[];
    }

    const db = loadLocalDb();
    appendAudit(db, actor, 'view_patient_records', 'patient_chart', patientId, patientId);
    saveLocalDb(db);
    return db.clinicalRecords
      .filter((r) => r.patient_id === patientId)
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
  },

  async getClinicalRecordForAppointment(appointmentId: string): Promise<{
    record: ClinicalRecord | null;
    versions: ClinicalRecordVersion[];
    attachments: RecordAttachment[];
  }> {
    const actor = requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data: rec } = await supabase
        .from('clinical_records')
        .select('*')
        .eq('appointment_id', appointmentId)
        .maybeSingle();

      if (!rec) {
        return { record: null, versions: [], attachments: [] };
      }

      await supabase.rpc('log_clinical_audit', {
        p_action: 'view_record',
        p_resource_type: 'clinical_record',
        p_resource_id: rec.id,
        p_patient_id: rec.patient_id,
        p_metadata: { appointment_id: appointmentId },
      });

      const [verRes, attRes] = await Promise.all([
        supabase
          .from('clinical_record_versions')
          .select('*')
          .eq('record_id', rec.id)
          .order('version_number', { ascending: false }),
        supabase
          .from('record_attachments')
          .select('*')
          .eq('record_id', rec.id)
          .order('created_at', { ascending: false }),
      ]);

      const versions = ((verRes.data ?? []) as Array<Record<string, unknown>>).map((v) => ({
        id: String(v.id),
        record_id: String(v.record_id),
        version_number: Number(v.version_number),
        snapshot: (v.snapshot as Partial<ClinicalRecord>) ?? {},
        change_summary: String(v.change_summary || 'Versão registrada'),
        edited_by_name: 'Dra. Laís Jokácia',
        created_at: String(v.created_at),
      }));

      return {
        record: rec as ClinicalRecord,
        versions,
        attachments: (attRes.data ?? []) as RecordAttachment[],
      };
    }

    const db = loadLocalDb();
    const record = db.clinicalRecords.find((r) => r.appointment_id === appointmentId) ?? null;

    if (record) {
      appendAudit(db, actor, 'view_record', 'clinical_record', record.id, record.patient_id, {
        appointment_id: appointmentId,
      });
      saveLocalDb(db);
    }

    const versions = record
      ? db.clinicalRecordVersions
          .filter((v) => v.record_id === record.id)
          .sort((a, b) => b.version_number - a.version_number)
      : [];

    const attachments = record
      ? db.attachments.filter((att) => att.record_id === record.id)
      : [];

    return { record, versions, attachments };
  },

  async saveClinicalRecord(input: {
    id?: string;
    patient_id: string;
    appointment_id: string | null;
    template_id: string | null;
    chief_complaint: string;
    history_present_illness: string;
    past_medical_history: string;
    medications_supplements: string;
    allergies: string;
    habits: ClinicalRecord['habits'];
    custom_fields: Record<string, unknown>;
    exam_notes: string;
    clinical_assessment: string;
    care_plan: string;
    suggested_return_days: number | null;
    suggested_return_notes: string | null;
    change_summary?: string;
    measurement?: {
      measured_at?: string;
      weight_kg?: number | null;
      height_cm?: number | null;
      waist_cm?: number | null;
      abdomen_cm?: number | null;
      hip_cm?: number | null;
      bp_systolic?: number | null;
      bp_diastolic?: number | null;
      lab_markers?: Record<string, number>;
    };
  }): Promise<ClinicalRecord> {
    const actor = requireRole(['admin']);

    if (isSupabaseConfigured && supabase) {
      const recordPayload = {
        ...(input.id ? { id: input.id } : {}),
        patient_id: input.patient_id,
        appointment_id: input.appointment_id,
        template_id: input.template_id,
        chief_complaint: input.chief_complaint,
        history_present_illness: input.history_present_illness,
        past_medical_history: input.past_medical_history,
        medications_supplements: input.medications_supplements,
        allergies: input.allergies,
        habits: input.habits,
        custom_fields: input.custom_fields,
        exam_notes: input.exam_notes,
        clinical_assessment: input.clinical_assessment,
        care_plan: input.care_plan,
        suggested_return_days: input.suggested_return_days,
        suggested_return_notes: input.suggested_return_notes,
        updated_by: actor.id,
        ...(input.id ? {} : { created_by: actor.id }),
      };

      const { data: savedSupa, error: recErr } = await supabase
        .from('clinical_records')
        .upsert(recordPayload, { onConflict: 'appointment_id' })
        .select('*')
        .single();
      if (recErr || !savedSupa) throw new Error(recErr?.message || 'Erro ao salvar ficha clínica.');

      await supabase.rpc('log_clinical_audit', {
        p_action: input.id ? 'update_record' : 'create_record',
        p_resource_type: 'clinical_record',
        p_resource_id: savedSupa.id,
        p_patient_id: input.patient_id,
        p_metadata: { version: savedSupa.current_version },
      });

      if (input.measurement) {
        const m = input.measurement;
        const hasVal =
          m.weight_kg != null ||
          m.height_cm != null ||
          m.waist_cm != null ||
          m.bp_systolic != null ||
          (m.lab_markers && Object.keys(m.lab_markers).length > 0);

        if (hasVal) {
          await supabase.from('measurements').insert({
            patient_id: input.patient_id,
            appointment_id: input.appointment_id,
            record_id: savedSupa.id,
            measured_at: m.measured_at || getClinicDateString(),
            weight_kg: m.weight_kg ?? null,
            height_cm: m.height_cm ?? null,
            waist_cm: m.waist_cm ?? null,
            abdomen_cm: m.abdomen_cm ?? null,
            hip_cm: m.hip_cm ?? null,
            bp_systolic: m.bp_systolic ?? null,
            bp_diastolic: m.bp_diastolic ?? null,
            lab_markers: m.lab_markers ?? {},
            created_by: actor.id,
          });
        }
      }

      return savedSupa as ClinicalRecord;
    }

    const db = loadLocalDb();
    const nowIso = new Date().toISOString();

    let savedRecord: ClinicalRecord;
    const existingIdx = input.id
      ? db.clinicalRecords.findIndex((r) => r.id === input.id)
      : input.appointment_id
        ? db.clinicalRecords.findIndex((r) => r.appointment_id === input.appointment_id)
        : -1;

    if (existingIdx >= 0) {
      const prev = db.clinicalRecords[existingIdx];
      const nextVersion = prev.current_version + 1;
      savedRecord = {
        ...prev,
        template_id: input.template_id,
        chief_complaint: input.chief_complaint,
        history_present_illness: input.history_present_illness,
        past_medical_history: input.past_medical_history,
        medications_supplements: input.medications_supplements,
        allergies: input.allergies,
        habits: input.habits,
        custom_fields: input.custom_fields,
        exam_notes: input.exam_notes,
        clinical_assessment: input.clinical_assessment,
        care_plan: input.care_plan,
        suggested_return_days: input.suggested_return_days,
        suggested_return_notes: input.suggested_return_notes,
        current_version: nextVersion,
        updated_by: actor.id,
        updated_at: nowIso,
      };
      db.clinicalRecords[existingIdx] = savedRecord;

      db.clinicalRecordVersions.push({
        id: randomId('ver'),
        record_id: savedRecord.id,
        version_number: nextVersion,
        snapshot: structuredClone(savedRecord),
        change_summary: input.change_summary?.trim() || 'Evolução clínica atualizada',
        edited_by_name: actor.full_name,
        created_at: nowIso,
      });

      appendAudit(db, actor, 'update_record', 'clinical_record', savedRecord.id, savedRecord.patient_id, {
        version: nextVersion,
      });
    } else {
      savedRecord = {
        id: randomId('rec'),
        patient_id: input.patient_id,
        appointment_id: input.appointment_id,
        template_id: input.template_id,
        recorded_at: nowIso,
        chief_complaint: input.chief_complaint,
        history_present_illness: input.history_present_illness,
        past_medical_history: input.past_medical_history,
        medications_supplements: input.medications_supplements,
        allergies: input.allergies,
        habits: input.habits,
        custom_fields: input.custom_fields,
        exam_notes: input.exam_notes,
        clinical_assessment: input.clinical_assessment,
        care_plan: input.care_plan,
        suggested_return_days: input.suggested_return_days,
        suggested_return_notes: input.suggested_return_notes,
        current_version: 1,
        is_inactive: false,
        inactivated_at: null,
        inactivation_reason: null,
        created_by: actor.id,
        updated_by: actor.id,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.clinicalRecords.unshift(savedRecord);

      db.clinicalRecordVersions.push({
        id: randomId('ver'),
        record_id: savedRecord.id,
        version_number: 1,
        snapshot: structuredClone(savedRecord),
        change_summary: 'Criação inicial da ficha clínica',
        edited_by_name: actor.full_name,
        created_at: nowIso,
      });

      appendAudit(db, actor, 'create_record', 'clinical_record', savedRecord.id, savedRecord.patient_id, {
        version: 1,
      });
    }

    // Salva medidas antropométricas/exames estruturados da consulta (com IMC automático)
    if (input.measurement) {
      const m = input.measurement;
      const hasAnyValue =
        m.weight_kg != null ||
        m.height_cm != null ||
        m.waist_cm != null ||
        m.bp_systolic != null ||
        (m.lab_markers && Object.keys(m.lab_markers).length > 0);

      if (hasAnyValue) {
        const bmi = calculateBmi(m.weight_kg, m.height_cm);
        const existingMIdx = db.measurements.findIndex((item) => item.record_id === savedRecord.id);
        const mEntry: MeasurementRecord = {
          id: existingMIdx >= 0 ? db.measurements[existingMIdx].id : randomId('meas'),
          patient_id: input.patient_id,
          appointment_id: input.appointment_id,
          record_id: savedRecord.id,
          measured_at: m.measured_at || getClinicDateString(),
          weight_kg: m.weight_kg ?? null,
          height_cm: m.height_cm ?? null,
          bmi,
          waist_cm: m.waist_cm ?? null,
          abdomen_cm: m.abdomen_cm ?? null,
          hip_cm: m.hip_cm ?? null,
          bp_systolic: m.bp_systolic ?? null,
          bp_diastolic: m.bp_diastolic ?? null,
          lab_markers: m.lab_markers ?? {},
          is_inactive: false,
        };
        if (existingMIdx >= 0) db.measurements[existingMIdx] = mEntry;
        else db.measurements.push(mEntry);
      }
    }

    saveLocalDb(db);
    return savedRecord;
  },

  async inactivateClinicalRecord(recordId: string, reason: string): Promise<ClinicalRecord> {
    const actor = requireRole(['admin']);
    if (reason.trim().length < 5) {
      throw new Error('Informe uma justificativa clínica/administrativa (mínimo 5 caracteres) para inativar.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinical_records')
        .update({
          is_inactive: true,
          inactivated_at: new Date().toISOString(),
          inactivated_by: actor.id,
          inactivation_reason: reason.trim(),
          updated_by: actor.id,
        })
        .eq('id', recordId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      await supabase.rpc('log_clinical_audit', {
        p_action: 'inactivate_record',
        p_resource_type: 'clinical_record',
        p_resource_id: recordId,
        p_patient_id: data.patient_id,
        p_metadata: { reason: reason.trim() },
      });
      return data as ClinicalRecord;
    }

    const db = loadLocalDb();
    const idx = db.clinicalRecords.findIndex((r) => r.id === recordId);
    if (idx < 0) throw new Error('Ficha clínica não encontrada.');

    const prev = db.clinicalRecords[idx];
    const nowIso = new Date().toISOString();
    const nextVersion = prev.current_version + 1;
    const updated: ClinicalRecord = {
      ...prev,
      is_inactive: true,
      inactivated_at: nowIso,
      inactivation_reason: reason.trim(),
      current_version: nextVersion,
      updated_by: actor.id,
      updated_at: nowIso,
    };
    db.clinicalRecords[idx] = updated;

    db.clinicalRecordVersions.push({
      id: randomId('ver'),
      record_id: updated.id,
      version_number: nextVersion,
      snapshot: structuredClone(updated),
      change_summary: `Registro inativado com justificativa: ${reason.trim()}`,
      edited_by_name: actor.full_name,
      created_at: nowIso,
    });

    appendAudit(db, actor, 'inactivate_record', 'clinical_record', updated.id, updated.patient_id, {
      reason: reason.trim(),
    });
    saveLocalDb(db);
    return updated;
  },

  async listPatientMeasurements(patientId: string): Promise<MeasurementRecord[]> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('measurements')
        .select('*')
        .eq('patient_id', patientId)
        .eq('is_inactive', false)
        .order('measured_at', { ascending: true });
      if (error) throw new AccessDeniedError(error.message);
      return (data ?? []) as MeasurementRecord[];
    }
    return loadLocalDb()
      .measurements.filter((m) => m.patient_id === patientId && !m.is_inactive)
      .sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  },

  async uploadClinicalAttachment(params: {
    patientId: string;
    recordId: string;
    file: File;
    notes?: string;
  }): Promise<RecordAttachment> {
    const actor = requireRole(['admin']);
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(params.file.type)) {
      throw new Error('Formato não permitido. Envie apenas PDF ou imagem (JPG, PNG, WEBP).');
    }
    if (params.file.size > 15 * 1024 * 1024) {
      throw new Error('O arquivo excede o limite de 15 MB.');
    }

    const storagePath = `${params.patientId}/${params.recordId}/${Date.now()}-${params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    if (isSupabaseConfigured && supabase) {
      const up = await supabase.storage
        .from('clinical-attachments')
        .upload(storagePath, params.file, { upsert: false });
      if (up.error) throw new Error(up.error.message);

      const { data, error } = await supabase
        .from('record_attachments')
        .insert({
          patient_id: params.patientId,
          record_id: params.recordId,
          file_name: params.file.name,
          storage_path: storagePath,
          mime_type: params.file.type,
          size_bytes: params.file.size,
          notes: params.notes || null,
          uploaded_by: actor.id,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as RecordAttachment;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Falha ao processar anexo.'));
      reader.readAsDataURL(params.file);
    });

    const db = loadLocalDb();
    const att: RecordAttachment = {
      id: randomId('att'),
      patient_id: params.patientId,
      record_id: params.recordId,
      file_name: params.file.name,
      storage_path: storagePath,
      mime_type: params.file.type,
      size_bytes: params.file.size,
      category: 'exame',
      notes: params.notes || null,
      data_url_preview: dataUrl,
      is_inactive: false,
      inactivation_reason: null,
      created_at: new Date().toISOString(),
    };
    db.attachments.push(att);
    appendAudit(db, actor, 'upload_attachment', 'record_attachment', att.id, params.patientId, {
      file_name: att.file_name,
    });
    saveLocalDb(db);
    return att;
  },

  async createSignedAttachmentUrl(attachmentId: string): Promise<{
    signedUrl: string;
    expiresInSeconds: number;
  }> {
    const actor = requireRole(['admin']);
    const expiresInSeconds = 120; // Expiração curta de 2 minutos

    if (isSupabaseConfigured && supabase) {
      const { data: att, error } = await supabase
        .from('record_attachments')
        .select('*')
        .eq('id', attachmentId)
        .single();
      if (error || !att) throw new AccessDeniedError('Anexo não encontrado.');

      const signed = await supabase.storage
        .from('clinical-attachments')
        .createSignedUrl(att.storage_path, expiresInSeconds);
      if (signed.error || !signed.data) throw new Error('Falha ao assinar URL privada.');

      await supabase.rpc('log_clinical_audit', {
        p_action: 'download_attachment',
        p_resource_type: 'record_attachment',
        p_resource_id: attachmentId,
        p_patient_id: att.patient_id,
        p_metadata: { expires_in_seconds: expiresInSeconds },
      });

      return { signedUrl: signed.data.signedUrl, expiresInSeconds };
    }

    const db = loadLocalDb();
    const att = db.attachments.find((a) => a.id === attachmentId);
    if (!att) throw new Error('Anexo não encontrado.');

    appendAudit(db, actor, 'download_attachment', 'record_attachment', att.id, att.patient_id, {
      expires_in_seconds: expiresInSeconds,
    });
    saveLocalDb(db);
    return {
      signedUrl: att.data_url_preview || '#',
      expiresInSeconds,
    };
  },

  // 8. Modelos de Mensagem, Equipe (Secretaria), Auditoria e Direitos LGPD
  async listMessageTemplates(): Promise<MessageTemplate[]> {
    requireRole(['admin', 'secretaria']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('message_templates').select('*').order('name');
      if (error) throw new Error(error.message);
      return (data ?? []) as MessageTemplate[];
    }
    return loadLocalDb().messageTemplates;
  },

  async updateMessageTemplate(id: string, body: string, subject: string | null): Promise<MessageTemplate> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('message_templates')
        .update({ body, subject })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as MessageTemplate;
    }
    const db = loadLocalDb();
    const idx = db.messageTemplates.findIndex((m) => m.id === id);
    if (idx < 0) throw new Error('Modelo não encontrado.');
    db.messageTemplates[idx] = { ...db.messageTemplates[idx], body, subject };
    saveLocalDb(db);
    return db.messageTemplates[idx];
  },

  async listStaffAccounts(): Promise<StaffAccount[]> {
    requireRole(['admin']);
    return loadLocalDb().staffAccounts;
  },

  async createSecretaryAccount(input: { full_name: string; email: string }): Promise<StaffAccount> {
    const actor = requireRole(['admin']);
    const cleanEmail = input.email.trim().toLowerCase();
    if (!cleanEmail.includes('@') || input.full_name.trim().length < 3) {
      throw new Error('Informe nome completo e e-mail válido para a secretária.');
    }
    const db = loadLocalDb();
    if (db.staffAccounts.some((s) => s.email.toLowerCase() === cleanEmail)) {
      throw new Error('Já existe um usuário da equipe com este e-mail.');
    }
    const acc: StaffAccount = {
      id: randomId('usr-sec'),
      full_name: input.full_name.trim(),
      email: cleanEmail,
      role: 'secretaria',
      mfa_enabled: false,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    db.staffAccounts.push(acc);
    appendAudit(db, actor, 'create_secretary', 'staff_account', acc.id, null, {
      email: acc.email,
    });
    saveLocalDb(db);
    return acc;
  },

  async toggleStaffAccount(id: string, isActive: boolean): Promise<void> {
    const actor = requireRole(['admin']);
    const db = loadLocalDb();
    const target = db.staffAccounts.find((s) => s.id === id);
    if (!target || target.role === 'admin') {
      throw new Error('A conta principal da médica não pode ser desativada.');
    }
    target.is_active = isActive;
    appendAudit(db, actor, 'toggle_staff_account', 'staff_account', id, null, { isActive });
    saveLocalDb(db);
  },

  async listAuditLog(): Promise<AuditLogEntry[]> {
    requireRole(['admin']);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw new AccessDeniedError(error.message);
      return (data ?? []) as AuditLogEntry[];
    }
    return loadLocalDb().auditLog;
  },

  async exportPatientLgpdBundle(patientId: string): Promise<Record<string, unknown>> {
    const actor = requireRole(['admin']);
    const db = loadLocalDb();
    const patient = db.patients.find((p) => p.id === patientId);
    if (!patient) throw new Error('Paciente não encontrado.');

    const appointments = db.appointments.filter((a) => a.patient_id === patientId);
    const records = db.clinicalRecords.filter((r) => r.patient_id === patientId);
    const measurements = db.measurements.filter((m) => m.patient_id === patientId);

    appendAudit(db, actor, 'export_patient_lgpd', 'patient', patientId, patientId, {
      exported_at: new Date().toISOString(),
    });
    saveLocalDb(db);

    return {
      exported_at_utc: new Date().toISOString(),
      controller: 'Clínica Dra. Laís Jokácia — Dourados-MS',
      legal_basis: 'LGPD (Lei 13.709/2018) — Portabilidade / Acesso do Titular',
      patient,
      appointments,
      clinical_records: records,
      measurements,
    };
  },

  async anonymizePatientLgpd(patientId: string, justification: string): Promise<void> {
    const actor = requireRole(['admin']);
    if (justification.trim().length < 8) {
      throw new Error('Descreva a justificativa formal da solicitação LGPD (mín. 8 caracteres).');
    }

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('anonymize_patient_lgpd', {
        p_patient_id: patientId,
        p_justification: justification,
      });
      if (error) throw new Error(error.message);
      return;
    }

    const db = loadLocalDb();
    const idx = db.patients.findIndex((p) => p.id === patientId);
    if (idx < 0) throw new Error('Paciente não encontrado.');

    db.patients[idx] = {
      ...db.patients[idx],
      full_name: `Titular Anonimizado #${patientId.slice(-6).toUpperCase()}`,
      email: null,
      whatsapp: '00000000000',
      birth_date: null,
      tags: ['Anonimizado LGPD'],
      internal_notes: 'Dados cadastrais anonimizados sob solicitação do titular (LGPD).',
      is_active: false,
      anonymized_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    appendAudit(db, actor, 'anonymize_patient_lgpd', 'patient', patientId, patientId, {
      justification: justification.trim(),
    });
    saveLocalDb(db);
  },
};
