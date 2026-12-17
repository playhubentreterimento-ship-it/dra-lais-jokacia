-- ============================================================================
-- Migration 00001: Schema Inicial — Sistema de Gestão e Agendamento
-- Dra. Laís Jokácia · Médica Clínica Geral · Dourados-MS
-- Fuso horário padrão de negócio: America/Campo_Grande (armazenamento em UTC)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ----------------------------------------------------------------------------
-- 1. ENUMS DE DOMÍNIO
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'secretaria', 'paciente');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.consult_modality AS ENUM ('online', 'presencial', 'ambos', 'a_definir');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.confirmation_mode AS ENUM ('aprovacao', 'confirmacao_automatica');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM (
    'solicitada',
    'confirmada',
    'realizada',
    'cancelada',
    'faltou',
    'remarcada'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.holiday_policy AS ENUM ('nao_atender', 'normal', 'especial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.exception_kind AS ENUM ('bloqueio', 'extra');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 2. FUNÇÃO UTILITÁRIA DE UPDATED_AT E BLOQUEIO DE EXCLUSÃO FÍSICA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_prevent_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Operação não permitida: registros clínicos e logs de auditoria não podem ser apagados definitivamente.';
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. PROFILES & USER ROLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  mfa_verified_at TIMESTAMPTZ,
  session_timeout_minutes INTEGER NOT NULL DEFAULT 60,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);

-- ----------------------------------------------------------------------------
-- 4. CONFIGURAÇÕES DA CLÍNICA (SINGLETON ID = 1)
-- Regra obrigatória: agenda_aberta só pode ser TRUE se crm_numero estiver preenchido
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clinic_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  doctor_name TEXT NOT NULL DEFAULT 'Dra. Laís Jokácia',
  doctor_title TEXT NOT NULL DEFAULT 'Médica Clínica Geral',
  city_state TEXT NOT NULL DEFAULT 'Dourados-MS',
  clinic_address TEXT DEFAULT 'Dourados-MS · Endereço enviado na confirmação',
  whatsapp_number TEXT NOT NULL DEFAULT '5567996256393',
  instagram_handle TEXT NOT NULL DEFAULT '@laisjokacia',
  instagram_url TEXT NOT NULL DEFAULT 'https://www.instagram.com/laisjokacia/',
  contact_email TEXT NOT NULL DEFAULT 'contato@dralaisjokacia.com.br',
  crm_uf CHAR(2) NOT NULL DEFAULT 'MS',
  crm_numero TEXT DEFAULT NULL,
  agenda_aberta BOOLEAN NOT NULL DEFAULT FALSE,
  modo_confirmacao public.confirmation_mode NOT NULL DEFAULT 'aprovacao',
  timezone TEXT NOT NULL DEFAULT 'America/Campo_Grande',
  min_advance_hours INTEGER NOT NULL DEFAULT 4 CHECK (min_advance_hours >= 0),
  max_horizon_days INTEGER NOT NULL DEFAULT 45 CHECK (max_horizon_days BETWEEN 1 AND 365),
  daily_limit INTEGER NOT NULL DEFAULT 10 CHECK (daily_limit BETWEEN 1 AND 50),
  buffer_minutes INTEGER NOT NULL DEFAULT 10 CHECK (buffer_minutes BETWEEN 0 AND 120),
  cancellation_deadline_hours INTEGER NOT NULL DEFAULT 24 CHECK (cancellation_deadline_hours >= 0),
  presencial_return_days INTEGER NOT NULL DEFAULT 15 CHECK (presencial_return_days BETWEEN 1 AND 60),
  slot_hold_minutes INTEGER NOT NULL DEFAULT 10 CHECK (slot_hold_minutes BETWEEN 3 AND 30),
  privacy_policy_version TEXT NOT NULL DEFAULT '1.0.0',
  consent_text TEXT NOT NULL DEFAULT 'Autorizo o tratamento dos meus dados pessoais e de contato pela clínica da Dra. Laís Jokácia exclusivamente para agendamento, comunicação assistencial e organização do meu atendimento médico, nos termos da Política de Privacidade (LGPD - Lei 13.709/2018).',
  cancellation_policy_text TEXT NOT NULL DEFAULT 'Remarcações e cancelamentos podem ser feitos diretamente pelo link da consulta com até 24 horas de antecedência. Após esse prazo, fale com nossa equipe pelo WhatsApp para avaliarmos o encaixe.',
  require_admin_2fa BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_agenda_requires_crm CHECK (
    NOT agenda_aberta OR (crm_numero IS NOT NULL AND btrim(crm_numero) <> '')
  )
);

DROP TRIGGER IF EXISTS set_clinic_settings_updated_at ON public.clinic_settings;
CREATE TRIGGER set_clinic_settings_updated_at
  BEFORE UPDATE ON public.clinic_settings
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. TIPOS DE ATENDIMENTO E DURAÇÕES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointment_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  modality public.consult_modality NOT NULL,
  is_return BOOLEAN NOT NULL DEFAULT FALSE,
  duration_minutes INTEGER NOT NULL DEFAULT 50 CHECK (duration_minutes BETWEEN 15 AND 180),
  internal_price_cents INTEGER CHECK (internal_price_cents IS NULL OR internal_price_cents >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_appointment_types_updated_at ON public.appointment_types;
CREATE TRIGGER set_appointment_types_updated_at
  BEFORE UPDATE ON public.appointment_types
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. DISPONIBILIDADE SEMANAL, EXCEÇÕES E FERIADOS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.availability_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Domingo, 6 = Sábado
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  modality public.consult_modality NOT NULL DEFAULT 'ambos' CHECK (modality IN ('online', 'presencial', 'ambos')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_availability_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_availability_rules_dow ON public.availability_rules(day_of_week, is_active);

DROP TRIGGER IF EXISTS set_availability_rules_updated_at ON public.availability_rules;
CREATE TRIGGER set_availability_rules_updated_at
  BEFORE UPDATE ON public.availability_rules
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE IF NOT EXISTS public.availability_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.exception_kind NOT NULL, -- 'bloqueio' ou 'extra'
  title TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  full_day BOOLEAN NOT NULL DEFAULT TRUE,
  start_time TIME,
  end_time TIME,
  modality public.consult_modality NOT NULL DEFAULT 'ambos' CHECK (modality IN ('online', 'presencial', 'ambos')),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exception_date_order CHECK (end_date >= start_date),
  CONSTRAINT chk_exception_times CHECK (
    full_day OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
  )
);

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_dates ON public.availability_exceptions(start_date, end_date);

CREATE TABLE IF NOT EXISTS public.holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date DATE NOT NULL,
  name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'nacional' CHECK (scope IN ('nacional', 'estadual', 'municipal')),
  source TEXT NOT NULL DEFAULT 'algoritmo' CHECK (source IN ('algoritmo', 'manual')),
  policy public.holiday_policy NOT NULL DEFAULT 'nao_atender',
  special_start_time TIME,
  special_end_time TIME,
  special_modality public.consult_modality DEFAULT 'ambos' CHECK (special_modality IN ('online', 'presencial', 'ambos')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (holiday_date, name),
  CONSTRAINT chk_holiday_special_hours CHECK (
    policy <> 'especial' OR (
      special_start_time IS NOT NULL AND
      special_end_time IS NOT NULL AND
      special_end_time > special_start_time
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_holidays_date ON public.holidays(holiday_date);

-- ----------------------------------------------------------------------------
-- 7. PACIENTES, LISTA DE ESPERA E CONSENTIMENTOS LGPD
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  whatsapp TEXT NOT NULL,
  birth_date DATE,
  cpf_optional TEXT,
  city TEXT DEFAULT 'Dourados-MS',
  tags TEXT[] NOT NULL DEFAULT '{}',
  internal_notes TEXT, -- Observações administrativas (não clínicas)
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  anonymized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patients_email ON public.patients(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_patients_whatsapp ON public.patients(whatsapp);
CREATE INDEX IF NOT EXISTS idx_patients_full_name ON public.patients(full_name);

DROP TRIGGER IF EXISTS set_patients_updated_at ON public.patients;
CREATE TRIGGER set_patients_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE IF NOT EXISTS public.waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  email TEXT,
  seeking_care TEXT NOT NULL,
  preferred_modality public.consult_modality NOT NULL DEFAULT 'a_definir',
  status TEXT NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'contatado', 'convertido', 'arquivado')),
  internal_notes TEXT,
  converted_patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  consent_accepted BOOLEAN NOT NULL DEFAULT TRUE CHECK (consent_accepted = TRUE),
  consent_version TEXT NOT NULL DEFAULT '1.0.0',
  client_fingerprint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_waitlist_status_created ON public.waitlist(status, created_at DESC);

DROP TRIGGER IF EXISTS set_waitlist_updated_at ON public.waitlist;
CREATE TRIGGER set_waitlist_updated_at
  BEFORE UPDATE ON public.waitlist
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE IF NOT EXISTS public.patient_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  waitlist_id UUID REFERENCES public.waitlist(id) ON DELETE SET NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('agendamento', 'lista_espera', 'portal_paciente', 'telemedicina')),
  policy_version TEXT NOT NULL,
  consent_text_snapshot TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_hash TEXT,
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_patient_consents_patient ON public.patient_consents(patient_id, accepted_at DESC);

-- ----------------------------------------------------------------------------
-- 8. RESERVA TEMPORÁRIA DE HORÁRIO (10 MINUTOS) & AGENDAMENTOS
-- Garantia transacional anti-agendamento duplo com UNIQUE e EXCLUDE GIST
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.slot_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  modality public.consult_modality NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_slot_hold_order CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_slot_holds_active ON public.slot_holds(starts_at, expires_at);

CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT NOT NULL UNIQUE DEFAULT UPPER(SUBSTRING(ENCODE(gen_random_bytes(4), 'hex') FROM 1 FOR 8)),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  appointment_type_id UUID REFERENCES public.appointment_types(id) ON DELETE SET NULL,
  parent_appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  is_return BOOLEAN NOT NULL DEFAULT FALSE,
  modality public.consult_modality NOT NULL CHECK (modality IN ('online', 'presencial', 'a_definir')),
  status public.appointment_status NOT NULL DEFAULT 'solicitada',
  reason_category TEXT NOT NULL CHECK (
    reason_category IN ('emagrecimento', 'hormonal_menopausa', 'checkup_exames', 'medicamentos_suplementos', 'clinica_geral', 'outro', 'retorno')
  ),
  reason_notes TEXT, -- Campo curto sem dados clínicos sensíveis extensos
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  video_link TEXT,
  internal_price_cents INTEGER CHECK (internal_price_cents IS NULL OR internal_price_cents >= 0),
  admin_notes TEXT,
  proposed_starts_at TIMESTAMPTZ,
  proposed_ends_at TIMESTAMPTZ,
  proposed_modality public.consult_modality,
  proposal_message TEXT,
  cancellation_reason TEXT,
  return_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  return_window_expires_at TIMESTAMPTZ,
  manage_token TEXT NOT NULL UNIQUE DEFAULT ENCODE(gen_random_bytes(24), 'hex'),
  source TEXT NOT NULL DEFAULT 'publico' CHECK (source IN ('publico', 'painel', 'paciente', 'lista_espera')),
  version INTEGER NOT NULL DEFAULT 1,
  confirmed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_appointment_time_order CHECK (ends_at > starts_at)
);

-- Impede dois agendamentos ativos no mesmo instante exato
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_active_start
  ON public.appointments (starts_at)
  WHERE status IN ('solicitada', 'confirmada');

-- Impede qualquer sobreposição de intervalo entre agendamentos ativos (solicitada ou confirmada)
ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS excl_appointments_no_overlap;

ALTER TABLE public.appointments
  ADD CONSTRAINT excl_appointments_no_overlap
  EXCLUDE USING gist (
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
  WHERE (status IN ('solicitada', 'confirmada'));

CREATE INDEX IF NOT EXISTS idx_appointments_patient ON public.appointments(patient_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_range ON public.appointments(starts_at, ends_at, status);

DROP TRIGGER IF EXISTS set_appointments_updated_at ON public.appointments;
CREATE TRIGGER set_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. PRONTUÁRIO CLÍNICO, MODELOS POR CASO, VERSÕES, MEDIDAS E ANEXOS
-- Acesso estritamente restrito à role 'admin' (Dra. Laís)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clinical_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  case_category TEXT NOT NULL,
  description TEXT,
  is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  schema_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS set_clinical_templates_updated_at ON public.clinical_templates;
CREATE TRIGGER set_clinical_templates_updated_at
  BEFORE UPDATE ON public.clinical_templates
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE TABLE IF NOT EXISTS public.clinical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  appointment_id UUID UNIQUE REFERENCES public.appointments(id) ON DELETE RESTRICT,
  template_id UUID REFERENCES public.clinical_templates(id) ON DELETE SET NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  chief_complaint TEXT NOT NULL DEFAULT '',
  history_present_illness TEXT NOT NULL DEFAULT '',
  past_medical_history TEXT NOT NULL DEFAULT '',
  medications_supplements TEXT NOT NULL DEFAULT '',
  allergies TEXT NOT NULL DEFAULT '',
  habits JSONB NOT NULL DEFAULT '{"sleep": "", "nutrition": "", "physical_activity": "", "hydration": ""}'::jsonb,
  custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  exam_notes TEXT NOT NULL DEFAULT '',
  clinical_assessment TEXT NOT NULL DEFAULT '',
  care_plan TEXT NOT NULL DEFAULT '',
  suggested_return_days INTEGER,
  suggested_return_notes TEXT,
  current_version INTEGER NOT NULL DEFAULT 1,
  is_inactive BOOLEAN NOT NULL DEFAULT FALSE,
  inactivated_at TIMESTAMPTZ,
  inactivated_by UUID REFERENCES auth.users(id),
  inactivation_reason TEXT,
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_clinical_inactivation_reason CHECK (
    NOT is_inactive OR (inactivation_reason IS NOT NULL AND length(btrim(inactivation_reason)) >= 5)
  )
);

CREATE INDEX IF NOT EXISTS idx_clinical_records_patient ON public.clinical_records(patient_id, recorded_at DESC);

DROP TRIGGER IF EXISTS set_clinical_records_updated_at ON public.clinical_records;
CREATE TRIGGER set_clinical_records_updated_at
  BEFORE UPDATE ON public.clinical_records
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

DROP TRIGGER IF EXISTS prevent_clinical_records_delete ON public.clinical_records;
CREATE TRIGGER prevent_clinical_records_delete
  BEFORE DELETE ON public.clinical_records
  FOR EACH ROW EXECUTE FUNCTION public.tg_prevent_hard_delete();

CREATE TABLE IF NOT EXISTS public.clinical_record_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id UUID NOT NULL REFERENCES public.clinical_records(id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  change_summary TEXT,
  edited_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (record_id, version_number)
);

DROP TRIGGER IF EXISTS prevent_clinical_versions_delete ON public.clinical_record_versions;
CREATE TRIGGER prevent_clinical_versions_delete
  BEFORE DELETE ON public.clinical_record_versions
  FOR EACH ROW EXECUTE FUNCTION public.tg_prevent_hard_delete();

-- Trigger automático de versionamento: nenhuma edição sobrescreve em silêncio
CREATE OR REPLACE FUNCTION public.tg_version_clinical_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.clinical_record_versions (
      record_id, version_number, snapshot, change_summary, edited_by
    ) VALUES (
      NEW.id, 1, to_jsonb(NEW), 'Criação inicial da ficha clínica', COALESCE(NEW.created_by, auth.uid())
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.current_version := OLD.current_version + 1;
    INSERT INTO public.clinical_record_versions (
      record_id, version_number, snapshot, change_summary, edited_by
    ) VALUES (
      NEW.id,
      NEW.current_version,
      to_jsonb(NEW),
      CASE
        WHEN NEW.is_inactive AND NOT OLD.is_inactive THEN 'Inativação justificada: ' || COALESCE(NEW.inactivation_reason, '')
        ELSE 'Atualização evolutiva da ficha clínica'
      END,
      COALESCE(NEW.updated_by, auth.uid())
    );
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS version_clinical_record_after_insert ON public.clinical_records;
CREATE TRIGGER version_clinical_record_after_insert
  AFTER INSERT ON public.clinical_records
  FOR EACH ROW EXECUTE FUNCTION public.tg_version_clinical_record();

DROP TRIGGER IF EXISTS version_clinical_record_before_update ON public.clinical_records;
CREATE TRIGGER version_clinical_record_before_update
  BEFORE UPDATE ON public.clinical_records
  FOR EACH ROW EXECUTE FUNCTION public.tg_version_clinical_record();

CREATE TABLE IF NOT EXISTS public.measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  record_id UUID REFERENCES public.clinical_records(id) ON DELETE SET NULL,
  measured_at DATE NOT NULL DEFAULT CURRENT_DATE,
  weight_kg NUMERIC(5,2) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 20 AND 350),
  height_cm NUMERIC(5,2) CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 240),
  bmi NUMERIC(5,2) GENERATED ALWAYS AS (
    CASE
      WHEN weight_kg IS NOT NULL AND height_cm IS NOT NULL AND height_cm > 0
      THEN ROUND((weight_kg / POWER(height_cm / 100.0, 2))::numeric, 2)
      ELSE NULL
    END
  ) STORED,
  waist_cm NUMERIC(5,2),
  abdomen_cm NUMERIC(5,2),
  hip_cm NUMERIC(5,2),
  bp_systolic SMALLINT,
  bp_diastolic SMALLINT,
  lab_markers JSONB NOT NULL DEFAULT '{}'::jsonb, -- Ex.: {"ferritina": 48, "vitamina_d": 36, "tsh": 2.1, "hba1c": 5.4}
  is_inactive BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_measurements_patient_date ON public.measurements(patient_id, measured_at ASC);

CREATE TABLE IF NOT EXISTS public.record_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  record_id UUID REFERENCES public.clinical_records(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 15728640),
  category TEXT NOT NULL DEFAULT 'exame',
  notes TEXT,
  is_inactive BOOLEAN NOT NULL DEFAULT FALSE,
  inactivation_reason TEXT,
  uploaded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS prevent_attachments_delete ON public.record_attachments;
CREATE TRIGGER prevent_attachments_delete
  BEFORE DELETE ON public.record_attachments
  FOR EACH ROW EXECUTE FUNCTION public.tg_prevent_hard_delete();

-- ----------------------------------------------------------------------------
-- 10. COMUNICAÇÃO, LOGS E AUDITORIA LGPD
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'ambos' CHECK (channel IN ('whatsapp', 'email', 'ambos')),
  subject TEXT,
  body TEXT NOT NULL,
  available_variables TEXT[] NOT NULL DEFAULT ARRAY['{{nome}}', '{{data}}', '{{hora}}', '{{modalidade}}', '{{link_gerenciar}}', '{{link_video}}'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  template_slug TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp_link', 'email')),
  recipient TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'enviado' CHECK (status IN ('pendente', 'enviado', 'falhou')),
  provider_response JSONB,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL, -- 'view_record', 'create_record', 'update_record', 'inactivate_record', 'download_attachment', 'export_patient_lgpd', 'anonymize_patient_lgpd', 'update_settings'
  resource_type TEXT NOT NULL,
  resource_id UUID,
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_patient ON public.audit_log(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log(created_at DESC);

DROP TRIGGER IF EXISTS prevent_audit_log_delete ON public.audit_log;
CREATE TRIGGER prevent_audit_log_delete
  BEFORE DELETE OR UPDATE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.tg_prevent_hard_delete();

-- Rate limiting para rotas públicas (agendamento e lista de espera)
CREATE TABLE IF NOT EXISTS public.public_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_rate_limits_lookup
  ON public.public_rate_limits(action_key, fingerprint, created_at DESC);
