-- ============================================================================
-- SETUP COMPLETO DE PRODUÇÃO (100% IDEMPOTENTE) — DRA. LAÍS JOKÁCIA
-- Pode rodar quantas vezes quiser no SQL Editor do Supabase sem erro de duplicidade!
-- ============================================================================
-- ============================================================================
-- Migration 00001: Schema Inicial â€” Sistema de GestÃ£o e Agendamento
-- Dra. LaÃ­s JokÃ¡cia Â· MÃ©dica ClÃ­nica Geral Â· Dourados-MS
-- Fuso horÃ¡rio padrÃ£o de negÃ³cio: America/Campo_Grande (armazenamento em UTC)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ----------------------------------------------------------------------------
-- 1. ENUMS DE DOMÃNIO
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
-- 2. FUNÃ‡ÃƒO UTILITÃRIA DE UPDATED_AT E BLOQUEIO DE EXCLUSÃƒO FÃSICA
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
  RAISE EXCEPTION 'OperaÃ§Ã£o nÃ£o permitida: registros clÃ­nicos e logs de auditoria nÃ£o podem ser apagados definitivamente.';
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
-- 4. CONFIGURAÃ‡Ã•ES DA CLÃNICA (SINGLETON ID = 1)
-- Regra obrigatÃ³ria: agenda_aberta sÃ³ pode ser TRUE se crm_numero estiver preenchido
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clinic_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  doctor_name TEXT NOT NULL DEFAULT 'Dra. LaÃ­s JokÃ¡cia',
  doctor_title TEXT NOT NULL DEFAULT 'MÃ©dica ClÃ­nica Geral',
  city_state TEXT NOT NULL DEFAULT 'Dourados-MS',
  clinic_address TEXT DEFAULT 'Dourados-MS Â· EndereÃ§o enviado na confirmaÃ§Ã£o',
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
  consent_text TEXT NOT NULL DEFAULT 'Autorizo o tratamento dos meus dados pessoais e de contato pela clÃ­nica da Dra. LaÃ­s JokÃ¡cia exclusivamente para agendamento, comunicaÃ§Ã£o assistencial e organizaÃ§Ã£o do meu atendimento mÃ©dico, nos termos da PolÃ­tica de Privacidade (LGPD - Lei 13.709/2018).',
  cancellation_policy_text TEXT NOT NULL DEFAULT 'RemarcaÃ§Ãµes e cancelamentos podem ser feitos diretamente pelo link da consulta com atÃ© 24 horas de antecedÃªncia. ApÃ³s esse prazo, fale com nossa equipe pelo WhatsApp para avaliarmos o encaixe.',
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
-- 5. TIPOS DE ATENDIMENTO E DURAÃ‡Ã•ES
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
-- 6. DISPONIBILIDADE SEMANAL, EXCEÃ‡Ã•ES E FERIADOS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.availability_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Domingo, 6 = SÃ¡bado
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
  internal_notes TEXT, -- ObservaÃ§Ãµes administrativas (nÃ£o clÃ­nicas)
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
-- 8. RESERVA TEMPORÃRIA DE HORÃRIO (10 MINUTOS) & AGENDAMENTOS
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
  reason_notes TEXT, -- Campo curto sem dados clÃ­nicos sensÃ­veis extensos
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

-- Impede qualquer sobreposiÃ§Ã£o de intervalo entre agendamentos ativos (solicitada ou confirmada)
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
-- 9. PRONTUÃRIO CLÃNICO, MODELOS POR CASO, VERSÃ•ES, MEDIDAS E ANEXOS
-- Acesso estritamente restrito Ã  role 'admin' (Dra. LaÃ­s)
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

-- Trigger automÃ¡tico de versionamento: nenhuma ediÃ§Ã£o sobrescreve em silÃªncio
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
      NEW.id, 1, to_jsonb(NEW), 'CriaÃ§Ã£o inicial da ficha clÃ­nica', COALESCE(NEW.created_by, auth.uid())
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
        WHEN NEW.is_inactive AND NOT OLD.is_inactive THEN 'InativaÃ§Ã£o justificada: ' || COALESCE(NEW.inactivation_reason, '')
        ELSE 'AtualizaÃ§Ã£o evolutiva da ficha clÃ­nica'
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
-- 10. COMUNICAÃ‡ÃƒO, LOGS E AUDITORIA LGPD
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

-- Rate limiting para rotas pÃºblicas (agendamento e lista de espera)
CREATE TABLE IF NOT EXISTS public.public_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_rate_limits_lookup
  ON public.public_rate_limits(action_key, fingerprint, created_at DESC);

-- ============================================================================
-- Migration 00002: Row Level Security (RLS) & Bucket Privado de Exames
-- Regras estritas:
--   * admin (Dra. LaÃ­s): acesso total + prontuÃ¡rio + anexos + auditoria (exige AAL2 quando MFA ativo)
--   * secretaria: agenda, pacientes, lista de espera e mensagens; NUNCA lÃª clinical_records,
--     clinical_record_versions, clinical_templates, measurements, record_attachments nem audit_log.
--   * paciente: lÃª apenas seus prÃ³prios dados e consultas; sem acesso a prontuÃ¡rio na v1.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FUNÃ‡Ã•ES AUXILIARES DE SEGURANÃ‡A (SECURITY DEFINER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(target_role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = target_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role('admin'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin'::public.app_role, 'secretaria'::public.app_role)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.patients p
  WHERE p.user_id = auth.uid()
     OR (p.email IS NOT NULL AND LOWER(p.email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')))
  ORDER BY (p.user_id = auth.uid()) DESC, p.created_at ASC
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 2. HABILITAR RLS EM TODAS AS TABELAS DO SCHEMA PUBLIC
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slot_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_record_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.record_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_rate_limits ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. POLICIES: PROFILES & USER_ROLES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_staff" ON public.profiles;
CREATE POLICY "profiles_select_own_or_staff" ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_insert_own_or_admin" ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "user_roles_select_own_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "user_roles_manage_admin_only" ON public.user_roles;
CREATE POLICY "user_roles_manage_admin_only" ON public.user_roles FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. POLICIES: CONFIGURAÃ‡Ã•ES, TIPOS, DISPONIBILIDADE E FERIADOS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "clinic_settings_select_public" ON public.clinic_settings;
CREATE POLICY "clinic_settings_select_public" ON public.clinic_settings FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "clinic_settings_write_admin" ON public.clinic_settings;
CREATE POLICY "clinic_settings_write_admin" ON public.clinic_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "appointment_types_select_public" ON public.appointment_types;
CREATE POLICY "appointment_types_select_public" ON public.appointment_types FOR SELECT
  USING (is_active = TRUE OR public.is_staff());

DROP POLICY IF EXISTS "appointment_types_write_admin" ON public.appointment_types;
CREATE POLICY "appointment_types_write_admin" ON public.appointment_types FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "availability_rules_select_public" ON public.availability_rules;
CREATE POLICY "availability_rules_select_public" ON public.availability_rules FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "availability_rules_write_admin" ON public.availability_rules;
CREATE POLICY "availability_rules_write_admin" ON public.availability_rules FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "availability_exceptions_select_public" ON public.availability_exceptions;
CREATE POLICY "availability_exceptions_select_public" ON public.availability_exceptions FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "availability_exceptions_write_admin" ON public.availability_exceptions;
CREATE POLICY "availability_exceptions_write_admin" ON public.availability_exceptions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "holidays_select_public" ON public.holidays;
CREATE POLICY "holidays_select_public" ON public.holidays FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "holidays_write_admin" ON public.holidays;
CREATE POLICY "holidays_write_admin" ON public.holidays FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. POLICIES: PACIENTES, CONSENTIMENTOS, LISTA DE ESPERA E CONSULTAS
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "patients_select_staff_or_own" ON public.patients;
CREATE POLICY "patients_select_staff_or_own" ON public.patients FOR SELECT
  USING (
    public.is_staff()
    OR id = public.current_patient_id()
  );

DROP POLICY IF EXISTS "patients_write_staff" ON public.patients;
CREATE POLICY "patients_write_staff" ON public.patients FOR INSERT
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "patients_update_staff_or_own_contact" ON public.patients;
CREATE POLICY "patients_update_staff_or_own_contact" ON public.patients FOR UPDATE
  USING (public.is_staff() OR id = public.current_patient_id())
  WITH CHECK (public.is_staff() OR id = public.current_patient_id());

DROP POLICY IF EXISTS "waitlist_staff_manage" ON public.waitlist;
CREATE POLICY "waitlist_staff_manage" ON public.waitlist FOR ALL
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "patient_consents_select_admin_or_own" ON public.patient_consents;
CREATE POLICY "patient_consents_select_admin_or_own" ON public.patient_consents FOR SELECT
  USING (
    public.is_admin()
    OR (patient_id IS NOT NULL AND patient_id = public.current_patient_id())
  );

DROP POLICY IF EXISTS "appointments_select_staff_or_own" ON public.appointments;
CREATE POLICY "appointments_select_staff_or_own" ON public.appointments FOR SELECT
  USING (
    public.is_staff()
    OR patient_id = public.current_patient_id()
  );

DROP POLICY IF EXISTS "appointments_insert_staff" ON public.appointments;
CREATE POLICY "appointments_insert_staff" ON public.appointments FOR INSERT
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "appointments_update_staff" ON public.appointments;
CREATE POLICY "appointments_update_staff" ON public.appointments FOR UPDATE
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- slot_holds sÃ³ Ã© acessado via RPCs SECURITY DEFINER (ou visualizaÃ§Ã£o staff)
DROP POLICY IF EXISTS "slot_holds_staff_view" ON public.slot_holds;
CREATE POLICY "slot_holds_staff_view" ON public.slot_holds FOR SELECT
  USING (public.is_staff());

-- ----------------------------------------------------------------------------
-- 6. POLICIES CLÃNICAS SENSÃVEIS (EXCLUSIVO ADMIN â€” BLOQUEIO TOTAL Ã€ SECRETARIA E PACIENTE)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "clinical_templates_admin_only" ON public.clinical_templates;
CREATE POLICY "clinical_templates_admin_only" ON public.clinical_templates FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "clinical_records_admin_only" ON public.clinical_records;
CREATE POLICY "clinical_records_admin_only" ON public.clinical_records FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "clinical_record_versions_admin_only" ON public.clinical_record_versions;
CREATE POLICY "clinical_record_versions_admin_only" ON public.clinical_record_versions FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "measurements_admin_only" ON public.measurements;
CREATE POLICY "measurements_admin_only" ON public.measurements FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "record_attachments_admin_only" ON public.record_attachments;
CREATE POLICY "record_attachments_admin_only" ON public.record_attachments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. POLICIES: COMUNICAÃ‡ÃƒO E AUDITORIA
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "message_templates_select_staff" ON public.message_templates;
CREATE POLICY "message_templates_select_staff" ON public.message_templates FOR SELECT
  USING (public.is_staff());

DROP POLICY IF EXISTS "message_templates_write_admin" ON public.message_templates;
CREATE POLICY "message_templates_write_admin" ON public.message_templates FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "notifications_log_staff" ON public.notifications_log;
CREATE POLICY "notifications_log_staff" ON public.notifications_log FOR ALL
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "audit_log_select_admin_only" ON public.audit_log;
CREATE POLICY "audit_log_select_admin_only" ON public.audit_log FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "audit_log_insert_admin_only" ON public.audit_log;
CREATE POLICY "audit_log_insert_admin_only" ON public.audit_log FOR INSERT
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. STORAGE PRIVADO PARA EXAMES E ANEXOS CLÃNICOS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'clinical-attachments',
  'clinical-attachments',
  FALSE,
  15728640,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 15728640,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
DROP POLICY IF EXISTS "clinical_storage_admin_select" ON storage.objects;
CREATE POLICY "clinical_storage_admin_select" ON storage.objects FOR SELECT
  USING (bucket_id = 'clinical-attachments' AND public.is_admin());
DROP POLICY IF EXISTS "clinical_storage_admin_insert" ON storage.objects;
CREATE POLICY "clinical_storage_admin_insert" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'clinical-attachments' AND public.is_admin());
DROP POLICY IF EXISTS "clinical_storage_admin_update" ON storage.objects;
CREATE POLICY "clinical_storage_admin_update" ON storage.objects FOR UPDATE
  USING (bucket_id = 'clinical-attachments' AND public.is_admin())
  WITH CHECK (bucket_id = 'clinical-attachments' AND public.is_admin());


-- ============================================================================
-- Migration 00003: FunÃ§Ãµes RPC Transacionais, CÃ¡lculo de Slots e Feriados
-- Todas as operaÃ§Ãµes de horÃ¡rio usam explicitamente 'America/Campo_Grande'.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ALGORITMO DE PÃSCOA (MEEUS / JONES / BUTCHER) & FERIADOS NACIONAIS DO ANO
-- Gera Carnaval, Sexta-feira Santa, Corpus Christi e todos os nacionais do ano.
-- Nenhuma data estadual/municipal fixa fica no cÃ³digo.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_easter_sunday(target_year INTEGER)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  a INTEGER := target_year % 19;
  b INTEGER := target_year / 100;
  c INTEGER := target_year % 100;
  d INTEGER := b / 4;
  e INTEGER := b % 4;
  f INTEGER := (b + 8) / 25;
  g INTEGER := (b - f + 1) / 3;
  h INTEGER := (19 * a + b - d - g + 15) % 30;
  i INTEGER := c / 4;
  k INTEGER := c % 4;
  l INTEGER := (32 + 2 * e + 2 * i - h - k) % 7;
  m INTEGER := (a + 11 * h + 22 * l) / 451;
  month_num INTEGER := (h + l - 7 * m + 114) / 31;
  day_num INTEGER := ((h + l - 7 * m + 114) % 31) + 1;
BEGIN
  RETURN make_date(target_year, month_num, day_num);
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_national_holidays(target_year INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  easter DATE := public.calculate_easter_sunday(target_year);
  inserted_count INTEGER := 0;
BEGIN
  WITH national_days(h_date, h_name) AS (
    VALUES
      (make_date(target_year, 1, 1),  'ConfraternizaÃ§Ã£o Universal'),
      (easter - INTERVAL '48 days',   'Segunda-feira de Carnaval'),
      (easter - INTERVAL '47 days',   'Carnaval'),
      (easter - INTERVAL '2 days',    'Sexta-feira Santa'),
      (make_date(target_year, 4, 21), 'Tiradentes'),
      (make_date(target_year, 5, 1),  'Dia Mundial do Trabalho'),
      (easter + INTERVAL '60 days',   'Corpus Christi'),
      (make_date(target_year, 9, 7),  'IndependÃªncia do Brasil'),
      (make_date(target_year, 10, 12),'Nossa Senhora Aparecida'),
      (make_date(target_year, 11, 2), 'Finados'),
      (make_date(target_year, 11, 15),'ProclamaÃ§Ã£o da RepÃºblica'),
      (make_date(target_year, 11, 20),'Dia Nacional de Zumbi e da ConsciÃªncia Negra'),
      (make_date(target_year, 12, 25),'Natal')
  ),
  upserted AS (
    INSERT INTO public.holidays (holiday_date, name, scope, source, policy)
    SELECT h_date::date, h_name, 'nacional', 'algoritmo', 'nao_atender'
    FROM national_days
    ON CONFLICT (holiday_date, name) DO NOTHING
    RETURNING 1
  )
  SELECT COUNT(*) INTO inserted_count FROM upserted;

  RETURN inserted_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. RATE LIMITING PÃšBLICO (AGENDAMENTO E LISTA DE ESPERA)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_public_rate_limit(
  p_action_key TEXT,
  p_fingerprint TEXT,
  p_max_attempts INTEGER DEFAULT 6,
  p_window_minutes INTEGER DEFAULT 15
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_count INTEGER;
BEGIN
  DELETE FROM public.public_rate_limits
  WHERE created_at < NOW() - INTERVAL '24 hours';

  SELECT COUNT(*)
    INTO recent_count
    FROM public.public_rate_limits
   WHERE action_key = p_action_key
     AND fingerprint = COALESCE(NULLIF(btrim(p_fingerprint), ''), 'anon')
     AND created_at >= NOW() - make_interval(mins => p_window_minutes);

  IF recent_count >= p_max_attempts THEN
    RAISE EXCEPTION 'Muitas tentativas em poucos minutos. Aguarde alguns instantes antes de tentar novamente.';
  END IF;

  INSERT INTO public.public_rate_limits (action_key, fingerprint)
  VALUES (p_action_key, COALESCE(NULLIF(btrim(p_fingerprint), ''), 'anon'));
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. CÃLCULO DE HORÃRIOS DISPONÃVEIS NO SERVIDOR (America/Campo_Grande)
-- Considera: semana padrÃ£o, exceÃ§Ãµes (bloqueios, fÃ©rias, horÃ¡rios extras),
-- feriados e polÃ­ticas por feriado, consultas ativas, reservas temporÃ¡rias de
-- 10 min, buffer entre consultas, antecedÃªncia mÃ­nima, horizonte mÃ¡ximo e limite diÃ¡rio.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_available_slots(
  p_start_date DATE,
  p_end_date DATE,
  p_modality public.consult_modality DEFAULT 'a_definir',
  p_is_return BOOLEAN DEFAULT FALSE,
  p_session_token TEXT DEFAULT NULL,
  p_exclude_appointment_id UUID DEFAULT NULL
)
RETURNS TABLE (
  local_date DATE,
  local_time TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  slot_modality public.consult_modality
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.clinic_settings%ROWTYPE;
  v_tz TEXT;
  v_duration_min INTEGER;
  v_day DATE;
  v_dow SMALLINT;
  v_holiday public.holidays%ROWTYPE;
  v_has_holiday BOOLEAN;
  v_daily_booked INTEGER;
  v_win RECORD;
  v_cursor_start TIMESTAMPTZ;
  v_cursor_end TIMESTAMPTZ;
  v_win_end TIMESTAMPTZ;
  v_min_allowed TIMESTAMPTZ;
  v_max_allowed DATE;
  v_step_min INTEGER;
BEGIN
  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;
  IF NOT FOUND OR NOT v_settings.agenda_aberta THEN
    RETURN;
  END IF;

  v_tz := COALESCE(v_settings.timezone, 'America/Campo_Grande');

  -- Garante feriados nacionais gerados para os anos consultados
  PERFORM public.ensure_national_holidays(EXTRACT(YEAR FROM p_start_date)::INTEGER);
  IF EXTRACT(YEAR FROM p_end_date) <> EXTRACT(YEAR FROM p_start_date) THEN
    PERFORM public.ensure_national_holidays(EXTRACT(YEAR FROM p_end_date)::INTEGER);
  END IF;

  -- Limpa reservas temporÃ¡rias expiradas
  DELETE FROM public.slot_holds WHERE expires_at <= NOW();

  -- Determina duraÃ§Ã£o pelo tipo de atendimento
  SELECT at.duration_minutes
    INTO v_duration_min
    FROM public.appointment_types at
   WHERE at.is_active = TRUE
     AND at.is_return = p_is_return
     AND (
       at.modality = p_modality
       OR (p_modality = 'a_definir' AND at.modality IN ('ambos', 'a_definir', 'online'))
       OR at.modality = 'ambos'
     )
   ORDER BY (at.modality = p_modality) DESC, at.sort_order ASC
   LIMIT 1;

  v_duration_min := COALESCE(v_duration_min, CASE WHEN p_is_return THEN 30 ELSE 50 END);
  v_step_min := v_duration_min + COALESCE(v_settings.buffer_minutes, 10);

  v_min_allowed := NOW() + make_interval(hours => v_settings.min_advance_hours);
  v_max_allowed := ((NOW() AT TIME ZONE v_tz)::date) + v_settings.max_horizon_days;

  v_day := GREATEST(p_start_date, (NOW() AT TIME ZONE v_tz)::date);
  WHILE v_day <= LEAST(p_end_date, v_max_allowed) LOOP
    -- Verifica bloqueio de dia inteiro (fÃ©rias, congresso, folga)
    IF NOT EXISTS (
      SELECT 1
      FROM public.availability_exceptions ae
      WHERE ae.kind = 'bloqueio'
        AND ae.full_day = TRUE
        AND v_day BETWEEN ae.start_date AND ae.end_date
    ) THEN
      -- Conta limite diÃ¡rio de consultas ativas no fuso da clÃ­nica
      SELECT COUNT(*)
        INTO v_daily_booked
        FROM public.appointments a
       WHERE a.status IN ('solicitada', 'confirmada')
         AND (p_exclude_appointment_id IS NULL OR a.id <> p_exclude_appointment_id)
         AND (a.starts_at AT TIME ZONE v_tz)::date = v_day;

      IF v_daily_booked < v_settings.daily_limit THEN
        SELECT * INTO v_holiday
        FROM public.holidays h
        WHERE h.holiday_date = v_day
        ORDER BY (h.policy = 'nao_atender') DESC
        LIMIT 1;
        v_has_holiday := FOUND;

        IF NOT (v_has_holiday AND v_holiday.policy = 'nao_atender') THEN
          v_dow := EXTRACT(DOW FROM v_day)::SMALLINT;

          FOR v_win IN
            -- Caso 1: Feriado com horÃ¡rio especial substitui a grade padrÃ£o do dia
            SELECT
              v_holiday.special_start_time AS st,
              v_holiday.special_end_time AS et,
              COALESCE(v_holiday.special_modality, 'ambos'::public.consult_modality) AS mod
            WHERE v_has_holiday AND v_holiday.policy = 'especial'
            UNION ALL
            -- Caso 2: Dia comum ou feriado com atendimento normal -> usa semana padrÃ£o
            SELECT ar.start_time AS st, ar.end_time AS et, ar.modality AS mod
            FROM public.availability_rules ar
            WHERE (NOT v_has_holiday OR v_holiday.policy = 'normal')
              AND ar.day_of_week = v_dow
              AND ar.is_active = TRUE
            UNION ALL
            -- HorÃ¡rios extras abertos manualmente para o dia
            SELECT ae.start_time AS st, ae.end_time AS et, ae.modality AS mod
            FROM public.availability_exceptions ae
            WHERE ae.kind = 'extra'
              AND ae.full_day = FALSE
              AND v_day BETWEEN ae.start_date AND ae.end_date
          LOOP
            -- Filtra compatibilidade de modalidade
            IF p_modality = 'a_definir' OR v_win.mod = 'ambos' OR v_win.mod = p_modality THEN
              v_cursor_start := ((v_day::text || ' ' || v_win.st::text)::timestamp AT TIME ZONE v_tz);
              v_win_end      := ((v_day::text || ' ' || v_win.et::text)::timestamp AT TIME ZONE v_tz);

              WHILE v_cursor_start + make_interval(mins => v_duration_min) <= v_win_end LOOP
                v_cursor_end := v_cursor_start + make_interval(mins => v_duration_min);

                IF v_cursor_start >= v_min_allowed
                  -- Sem bloqueio parcial de horÃ¡rio
                  AND NOT EXISTS (
                    SELECT 1
                    FROM public.availability_exceptions blk
                    WHERE blk.kind = 'bloqueio'
                      AND blk.full_day = FALSE
                      AND v_day BETWEEN blk.start_date AND blk.end_date
                      AND tstzrange(
                            ((v_day::text || ' ' || blk.start_time::text)::timestamp AT TIME ZONE v_tz),
                            ((v_day::text || ' ' || blk.end_time::text)::timestamp AT TIME ZONE v_tz),
                            '[)'
                          ) && tstzrange(v_cursor_start, v_cursor_end, '[)')
                  )
                  -- Sem consulta ativa sobreposta (incluindo buffer pÃ³s-consulta)
                  AND NOT EXISTS (
                    SELECT 1
                    FROM public.appointments ap
                    WHERE ap.status IN ('solicitada', 'confirmada')
                      AND (p_exclude_appointment_id IS NULL OR ap.id <> p_exclude_appointment_id)
                      AND tstzrange(
                            ap.starts_at - make_interval(mins => v_settings.buffer_minutes),
                            ap.ends_at + make_interval(mins => v_settings.buffer_minutes),
                            '[)'
                          ) && tstzrange(v_cursor_start, v_cursor_end, '[)')
                  )
                  -- Sem reserva temporÃ¡ria ativa de outro visitante
                  AND NOT EXISTS (
                    SELECT 1
                    FROM public.slot_holds sh
                    WHERE sh.expires_at > NOW()
                      AND (p_session_token IS NULL OR sh.session_token <> p_session_token)
                      AND tstzrange(sh.starts_at, sh.ends_at, '[)') && tstzrange(v_cursor_start, v_cursor_end, '[)')
                  )
                THEN
                  local_date := v_day;
                  local_time := TO_CHAR(v_cursor_start AT TIME ZONE v_tz, 'HH24:MI');
                  starts_at := v_cursor_start;
                  ends_at := v_cursor_end;
                  slot_modality := v_win.mod;
                  RETURN NEXT;
                END IF;

                v_cursor_start := v_cursor_start + make_interval(mins => v_step_min);
              END LOOP;
            END IF;
          END LOOP;
        END IF;
      END IF;
    END IF;

    v_day := v_day + 1;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. RESERVA TEMPORÃRIA DE 10 MINUTOS (create_slot_hold / release_slot_hold)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_slot_hold(
  p_session_token TEXT,
  p_starts_at TIMESTAMPTZ,
  p_ends_at TIMESTAMPTZ,
  p_modality public.consult_modality
)
RETURNS public.slot_holds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold_minutes INTEGER;
  v_hold public.slot_holds%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_starts_at::text));

  DELETE FROM public.slot_holds
  WHERE expires_at <= NOW() OR session_token = p_session_token;

  IF EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.status IN ('solicitada', 'confirmada')
      AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) OR EXISTS (
    SELECT 1 FROM public.slot_holds sh
    WHERE sh.expires_at > NOW()
      AND sh.session_token <> p_session_token
      AND tstzrange(sh.starts_at, sh.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Este horÃ¡rio acabou de ser reservado por outro paciente. Por favor, escolha outro horÃ¡rio disponÃ­vel.';
  END IF;

  SELECT COALESCE(slot_hold_minutes, 10) INTO v_hold_minutes FROM public.clinic_settings WHERE id = 1;

  INSERT INTO public.slot_holds (session_token, starts_at, ends_at, modality, expires_at)
  VALUES (
    p_session_token,
    p_starts_at,
    p_ends_at,
    p_modality,
    NOW() + make_interval(mins => v_hold_minutes)
  )
  RETURNING * INTO v_hold;

  RETURN v_hold;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_slot_hold(p_session_token TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.slot_holds WHERE session_token = p_session_token;
$$;

-- ----------------------------------------------------------------------------
-- 5. SUBMISSÃƒO PÃšBLICA NA LISTA DE ESPERA (agenda_aberta = false)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_public_waitlist(
  p_full_name TEXT,
  p_whatsapp TEXT,
  p_email TEXT,
  p_seeking_care TEXT,
  p_consent_accepted BOOLEAN,
  p_fingerprint TEXT DEFAULT 'anon'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.clinic_settings%ROWTYPE;
  v_waitlist_id UUID;
BEGIN
  IF NOT COALESCE(p_consent_accepted, FALSE) THEN
    RAISE EXCEPTION 'Ã‰ necessÃ¡rio aceitar o termo de consentimento e privacidade (LGPD) para prosseguir.';
  END IF;

  PERFORM public.enforce_public_rate_limit('waitlist', p_fingerprint, 5, 15);

  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;

  INSERT INTO public.waitlist (
    full_name, whatsapp, email, seeking_care, consent_accepted, consent_version, client_fingerprint
  ) VALUES (
    btrim(p_full_name),
    btrim(p_whatsapp),
    NULLIF(LOWER(btrim(COALESCE(p_email, ''))), ''),
    btrim(p_seeking_care),
    TRUE,
    v_settings.privacy_policy_version,
    p_fingerprint
  )
  RETURNING id INTO v_waitlist_id;

  INSERT INTO public.patient_consents (
    waitlist_id, purpose, policy_version, consent_text_snapshot, ip_hash
  ) VALUES (
    v_waitlist_id, 'lista_espera', v_settings.privacy_policy_version, v_settings.consent_text, p_fingerprint
  );

  RETURN v_waitlist_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. AGENDAMENTO PÃšBLICO TRANSACIONAL (ANTI-DOUBLE-BOOKING NO SERVIDOR)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_session_token TEXT,
  p_modality public.consult_modality,
  p_reason_category TEXT,
  p_reason_notes TEXT,
  p_starts_at TIMESTAMPTZ,
  p_full_name TEXT,
  p_whatsapp TEXT,
  p_email TEXT,
  p_birth_date DATE,
  p_consent_accepted BOOLEAN,
  p_fingerprint TEXT DEFAULT 'anon'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.clinic_settings%ROWTYPE;
  v_slot RECORD;
  v_patient_id UUID;
  v_type_id UUID;
  v_status public.appointment_status;
  v_appointment public.appointments%ROWTYPE;
BEGIN
  IF NOT COALESCE(p_consent_accepted, FALSE) THEN
    RAISE EXCEPTION 'O aceite do consentimento LGPD Ã© obrigatÃ³rio para concluir a solicitaÃ§Ã£o.';
  END IF;

  PERFORM public.enforce_public_rate_limit('public_booking', p_fingerprint, 6, 15);

  -- Lock transacional por horÃ¡rio para serializar concorrÃªncia simultÃ¢nea
  PERFORM pg_advisory_xact_lock(hashtext(p_starts_at::text));

  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;
  IF NOT FOUND OR NOT v_settings.agenda_aberta THEN
    RAISE EXCEPTION 'A agenda pÃºblica ainda nÃ£o estÃ¡ aberta para marcaÃ§Ãµes diretas. Cadastre-se na lista de espera.';
  END IF;

  -- Revalida se o slot continua genuinamente disponÃ­vel segundo todas as regras
  SELECT *
    INTO v_slot
    FROM public.get_available_slots(
      (p_starts_at AT TIME ZONE v_settings.timezone)::date,
      (p_starts_at AT TIME ZONE v_settings.timezone)::date,
      p_modality,
      FALSE,
      p_session_token,
      NULL
    ) s
   WHERE s.starts_at = p_starts_at
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este horÃ¡rio nÃ£o estÃ¡ mais disponÃ­vel. Por favor, selecione outro horÃ¡rio no calendÃ¡rio.';
  END IF;

  -- Localiza ou cria cadastro do paciente
  SELECT p.id INTO v_patient_id
  FROM public.patients p
  WHERE p.anonymized_at IS NULL
    AND (
      LOWER(p.email) = LOWER(btrim(p_email))
      OR regexp_replace(p.whatsapp, '\D', '', 'g') = regexp_replace(p_whatsapp, '\D', '', 'g')
    )
  ORDER BY (LOWER(p.email) = LOWER(btrim(p_email))) DESC
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    INSERT INTO public.patients (full_name, email, whatsapp, birth_date)
    VALUES (btrim(p_full_name), LOWER(btrim(p_email)), btrim(p_whatsapp), p_birth_date)
    RETURNING id INTO v_patient_id;
  ELSE
    UPDATE public.patients
       SET full_name = btrim(p_full_name),
           whatsapp = btrim(p_whatsapp),
           email = COALESCE(NULLIF(LOWER(btrim(p_email)), ''), email),
           birth_date = COALESCE(p_birth_date, birth_date)
     WHERE id = v_patient_id;
  END IF;

  INSERT INTO public.patient_consents (
    patient_id, purpose, policy_version, consent_text_snapshot, ip_hash
  ) VALUES (
    v_patient_id, 'agendamento', v_settings.privacy_policy_version, v_settings.consent_text, p_fingerprint
  );

  SELECT at.id INTO v_type_id
  FROM public.appointment_types at
  WHERE at.is_active = TRUE AND at.is_return = FALSE
    AND (at.modality = p_modality OR at.modality = 'ambos' OR (p_modality = 'a_definir' AND at.slug = 'avaliar_formato'))
  ORDER BY (at.modality = p_modality) DESC, at.sort_order ASC
  LIMIT 1;

  v_status := CASE
    WHEN v_settings.modo_confirmacao = 'confirmacao_automatica' THEN 'confirmada'::public.appointment_status
    ELSE 'solicitada'::public.appointment_status
  END;

  INSERT INTO public.appointments (
    patient_id,
    appointment_type_id,
    modality,
    status,
    reason_category,
    reason_notes,
    starts_at,
    ends_at,
    confirmed_at,
    source
  ) VALUES (
    v_patient_id,
    v_type_id,
    p_modality,
    v_status,
    p_reason_category,
    NULLIF(btrim(COALESCE(p_reason_notes, '')), ''),
    v_slot.starts_at,
    v_slot.ends_at,
    CASE WHEN v_status = 'confirmada' THEN NOW() ELSE NULL END,
    'publico'
  )
  RETURNING * INTO v_appointment;

  DELETE FROM public.slot_holds WHERE session_token = p_session_token;

  RETURN jsonb_build_object(
    'appointment_id', v_appointment.id,
    'booking_code', v_appointment.booking_code,
    'manage_token', v_appointment.manage_token,
    'status', v_appointment.status,
    'modality', v_appointment.modality,
    'starts_at', v_appointment.starts_at,
    'ends_at', v_appointment.ends_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. GERENCIAMENTO SEGURO DE CONSULTA PELO PACIENTE (TOKEN OU SESSÃƒO)
-- Respeita prazo configurÃ¡vel de cancelamento/remarcaÃ§Ã£o e sem expor prontuÃ¡rio.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_appointment_by_manage_token(p_manage_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ap RECORD;
  v_settings public.clinic_settings%ROWTYPE;
  v_can_modify BOOLEAN;
BEGIN
  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;

  SELECT
    a.id, a.booking_code, a.modality, a.status, a.starts_at, a.ends_at,
    a.is_return, a.video_link, a.proposed_starts_at, a.proposed_modality, a.proposal_message,
    a.return_eligible, a.return_window_expires_at,
    p.full_name AS patient_name, p.email AS patient_email, p.whatsapp AS patient_whatsapp
  INTO v_ap
  FROM public.appointments a
  JOIN public.patients p ON p.id = a.patient_id
  WHERE a.manage_token = p_manage_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link de consulta invÃ¡lido ou expirado.';
  END IF;

  v_can_modify := v_ap.status IN ('solicitada', 'confirmada')
    AND v_ap.starts_at >= NOW() + make_interval(hours => v_settings.cancellation_deadline_hours);

  RETURN jsonb_build_object(
    'id', v_ap.id,
    'booking_code', v_ap.booking_code,
    'patient_name', v_ap.patient_name,
    'modality', v_ap.modality,
    'status', v_ap.status,
    'starts_at', v_ap.starts_at,
    'ends_at', v_ap.ends_at,
    'is_return', v_ap.is_return,
    'video_link', CASE WHEN v_ap.status = 'confirmada' THEN v_ap.video_link ELSE NULL END,
    'proposed_starts_at', v_ap.proposed_starts_at,
    'proposed_modality', v_ap.proposed_modality,
    'proposal_message', v_ap.proposal_message,
    'return_eligible', v_ap.return_eligible,
    'return_window_expires_at', v_ap.return_window_expires_at,
    'can_modify', v_can_modify,
    'cancellation_deadline_hours', v_settings.cancellation_deadline_hours,
    'whatsapp_number', v_settings.whatsapp_number
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.patient_cancel_or_reschedule(
  p_manage_token TEXT,
  p_action TEXT, -- 'cancelar' | 'remarcar'
  p_new_starts_at TIMESTAMPTZ DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.clinic_settings%ROWTYPE;
  v_ap public.appointments%ROWTYPE;
  v_slot RECORD;
BEGIN
  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;
  SELECT * INTO v_ap FROM public.appointments WHERE manage_token = p_manage_token FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Consulta nÃ£o localizada.';
  END IF;

  IF v_ap.status NOT IN ('solicitada', 'confirmada') THEN
    RAISE EXCEPTION 'Esta consulta nÃ£o pode mais ser alterada online.';
  END IF;

  IF v_ap.starts_at < NOW() + make_interval(hours => v_settings.cancellation_deadline_hours) THEN
    RAISE EXCEPTION 'O prazo para alteraÃ§Ã£o online (% horas de antecedÃªncia) jÃ¡ encerrou. Por favor, fale diretamente pelo WhatsApp.', v_settings.cancellation_deadline_hours;
  END IF;

  IF p_action = 'cancelar' THEN
    UPDATE public.appointments
       SET status = 'cancelada',
           cancellation_reason = COALESCE(NULLIF(btrim(p_reason), ''), 'Cancelado pelo paciente'),
           cancelled_at = NOW(),
           version = version + 1
     WHERE id = v_ap.id
     RETURNING * INTO v_ap;

    RETURN jsonb_build_object('status', v_ap.status, 'id', v_ap.id);
  ELSIF p_action = 'remarcar' THEN
    IF p_new_starts_at IS NULL THEN
      RAISE EXCEPTION 'Informe o novo horÃ¡rio desejado para remarcar.';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(p_new_starts_at::text));

    SELECT *
      INTO v_slot
      FROM public.get_available_slots(
        (p_new_starts_at AT TIME ZONE v_settings.timezone)::date,
        (p_new_starts_at AT TIME ZONE v_settings.timezone)::date,
        v_ap.modality,
        v_ap.is_return,
        NULL,
        v_ap.id
      ) s
     WHERE s.starts_at = p_new_starts_at
     LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'O novo horÃ¡rio escolhido nÃ£o estÃ¡ mais disponÃ­vel.';
    END IF;

    UPDATE public.appointments
       SET starts_at = v_slot.starts_at,
           ends_at = v_slot.ends_at,
           status = CASE
             WHEN v_settings.modo_confirmacao = 'confirmacao_automatica' THEN 'confirmada'::public.appointment_status
             ELSE 'solicitada'::public.appointment_status
           END,
           version = version + 1
     WHERE id = v_ap.id
     RETURNING * INTO v_ap;

    RETURN jsonb_build_object('status', v_ap.status, 'starts_at', v_ap.starts_at, 'ends_at', v_ap.ends_at);
  ELSE
    RAISE EXCEPTION 'AÃ§Ã£o invÃ¡lida.';
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. CONCLUSÃƒO DE CONSULTA E REGRA AUTOMÃTICA DE RETORNO + AUDITORIA LGPD
-- Presencial: habilita janela automÃ¡tica de 15 dias (configurÃ¡vel).
-- Online: habilita retorno apenas se p_offer_online_return = TRUE.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_appointment_with_return_policy(
  p_appointment_id UUID,
  p_offer_online_return BOOLEAN DEFAULT FALSE
)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.clinic_settings%ROWTYPE;
  v_ap public.appointments%ROWTYPE;
  v_eligible BOOLEAN := FALSE;
  v_expires TIMESTAMPTZ := NULL;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'Acesso negado.';
  END IF;

  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;
  SELECT * INTO v_ap FROM public.appointments WHERE id = p_appointment_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Consulta nÃ£o encontrada.';
  END IF;

  IF NOT v_ap.is_return THEN
    IF v_ap.modality = 'presencial' THEN
      v_eligible := TRUE;
      v_expires := NOW() + make_interval(days => v_settings.presencial_return_days);
    ELSIF v_ap.modality = 'online' AND p_offer_online_return THEN
      v_eligible := TRUE;
      v_expires := NOW() + make_interval(days => v_settings.presencial_return_days);
    END IF;
  END IF;

  UPDATE public.appointments
     SET status = 'realizada',
         completed_at = NOW(),
         return_eligible = v_eligible,
         return_window_expires_at = v_expires,
         version = version + 1
   WHERE id = p_appointment_id
   RETURNING * INTO v_ap;

  RETURN v_ap;
END;
$$;

-- Auditoria de leitura/ediÃ§Ã£o clÃ­nica e direitos LGPD (exportaÃ§Ã£o e anonimizaÃ§Ã£o)
CREATE OR REPLACE FUNCTION public.log_clinical_audit(
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id UUID,
  p_patient_id UUID,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Somente a mÃ©dica (admin) possui permissÃ£o para acessar e auditar prontuÃ¡rio.';
  END IF;

  INSERT INTO public.audit_log (
    actor_user_id, actor_role, action, resource_type, resource_id, patient_id, metadata
  ) VALUES (
    auth.uid(), 'admin', p_action, p_resource_type, p_resource_id, p_patient_id, COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.anonymize_patient_lgpd(
  p_patient_id UUID,
  p_justification TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Somente a mÃ©dica administradora pode executar anonimizaÃ§Ã£o LGPD.';
  END IF;

  IF length(btrim(COALESCE(p_justification, ''))) < 8 THEN
    RAISE EXCEPTION 'Informe uma justificativa detalhada para registrar na auditoria LGPD.';
  END IF;

  UPDATE public.patients
     SET full_name = 'Titular Anonimizado #' || SUBSTRING(id::text FROM 1 FOR 8),
         email = NULL,
         whatsapp = '00000000000',
         birth_date = NULL,
         cpf_optional = NULL,
         internal_notes = 'Dados pessoais anonimizados por solicitaÃ§Ã£o formal LGPD.',
         tags = ARRAY['anonimizado_lgpd'],
         is_active = FALSE,
         anonymized_at = NOW()
   WHERE id = p_patient_id;

  INSERT INTO public.audit_log (
    actor_user_id, actor_role, action, resource_type, resource_id, patient_id, metadata
  ) VALUES (
    auth.uid(),
    'admin',
    'anonymize_patient_lgpd',
    'patient',
    p_patient_id,
    p_patient_id,
    jsonb_build_object('justification', p_justification)
  );
END;
$$;

-- ============================================================================
-- Seed de DemonstraÃ§Ã£o â€” Dra. LaÃ­s JokÃ¡cia (ClÃ­nica Geral Â· Dourados-MS)
-- PadrÃ£o obrigatÃ³rio de lanÃ§amento: agenda_aberta = FALSE e crm_numero = NULL
-- Inclui: tipos de atendimento, semana padrÃ£o hÃ­brida, feriados nacionais por
-- algoritmo, 5 modelos de ficha tÃ©cnica/clÃ­nica, modelos de mensagem (sem dados
-- clÃ­nicos), pacientes fictÃ­cios, lista de espera e consultas de exemplo.
-- ============================================================================

-- 1. ConfiguraÃ§Ã£o inicial da clÃ­nica (Modo prÃ©-lanÃ§amento ativo por padrÃ£o)
INSERT INTO public.clinic_settings (
  id,
  doctor_name,
  doctor_title,
  city_state,
  clinic_address,
  whatsapp_number,
  instagram_handle,
  instagram_url,
  contact_email,
  crm_uf,
  crm_numero,
  agenda_aberta,
  modo_confirmacao,
  timezone,
  min_advance_hours,
  max_horizon_days,
  daily_limit,
  buffer_minutes,
  cancellation_deadline_hours,
  presencial_return_days,
  slot_hold_minutes,
  require_admin_2fa
) VALUES (
  1,
  'Dra. LaÃ­s JokÃ¡cia',
  'MÃ©dica ClÃ­nica Geral',
  'Dourados-MS',
  'Centro MÃ©dico Â· Dourados-MS (endereÃ§o completo enviado na confirmaÃ§Ã£o)',
  '5567996256393',
  '@laisjokacia',
  'https://www.instagram.com/laisjokacia/',
  'contato@dralaisjokacia.com.br',
  'MS',
  NULL,
  FALSE,
  'aprovacao',
  'America/Campo_Grande',
  4,
  45,
  8,
  10,
  24,
  15,
  10,
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 2. Tipos de atendimento e duraÃ§Ãµes
INSERT INTO public.appointment_types (slug, name, description, modality, is_return, duration_minutes, internal_price_cents, sort_order)
VALUES
  ('primeira_online', 'Consulta Online', 'Atendimento individual por videochamada com escuta detalhada.', 'online', FALSE, 50, NULL, 1),
  ('primeira_presencial', 'Consulta Presencial (Dourados-MS)', 'Atendimento presencial em consultÃ³rio com anamnese e exame fÃ­sico.', 'presencial', FALSE, 60, NULL, 2),
  ('avaliar_formato', 'AvaliaÃ§Ã£o de Formato pela Dra. LaÃ­s', 'A Dra. LaÃ­s analisa seu motivo e orienta se o melhor caminho Ã© online ou presencial.', 'a_definir', FALSE, 50, NULL, 3),
  ('retorno_presencial', 'Retorno Presencial (atÃ© 15 dias)', 'ReavaliaÃ§Ã£o vinculada ao atendimento presencial.', 'presencial', TRUE, 30, 0, 4),
  ('retorno_online', 'Retorno Online', 'ReavaliaÃ§Ã£o por videochamada quando indicada pela mÃ©dica.', 'online', TRUE, 30, 0, 5)
ON CONFLICT (slug) DO NOTHING;

-- 3. Semana padrÃ£o hÃ­brida (Segunda a Sexta em America/Campo_Grande)
DELETE FROM public.availability_rules;
INSERT INTO public.availability_rules (day_of_week, start_time, end_time, modality, is_active)
VALUES
  (1, '08:00', '12:00', 'online', TRUE),
  (1, '14:00', '18:00', 'presencial', TRUE),
  (2, '08:00', '12:00', 'presencial', TRUE),
  (2, '14:00', '18:00', 'ambos', TRUE),
  (3, '08:00', '12:00', 'online', TRUE),
  (3, '14:00', '18:00', 'online', TRUE),
  (4, '08:00', '12:00', 'presencial', TRUE),
  (4, '14:00', '18:00', 'presencial', TRUE),
  (5, '08:00', '12:00', 'ambos', TRUE),
  (5, '14:00', '17:00', 'online', TRUE);

-- 4. Gera feriados nacionais do ano corrente e prÃ³ximo via algoritmo (sem datas locais fixas)
SELECT public.ensure_national_holidays(EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER);
SELECT public.ensure_national_holidays((EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) + 1);

-- 5. Modelos de Ficha ClÃ­nica e TÃ©cnica por Caso (editÃ¡veis pela mÃ©dica)
INSERT INTO public.clinical_templates (slug, name, case_category, description, is_system_default, schema_fields)
VALUES
  (
    'emagrecimento',
    'Emagrecimento com SaÃºde',
    'emagrecimento',
    'InvestigaÃ§Ã£o metabÃ³lica, saciedade, rotina alimentar, sono e barreiras de constÃ¢ncia.',
    TRUE,
    '[
      {"id": "peso_meta_conforto", "label": "Peso de conforto relatado (kg)", "type": "number", "required": false},
      {"id": "padrao_fome", "label": "PadrÃ£o predominante de fome/saciedade", "type": "select", "options": ["Fome fÃ­sica estruturada", "Beliscos noturnos / cansaÃ§o", "Fome emocional / ansiedade", "Baixa saciedade pÃ³s-refeiÃ§Ã£o"], "required": true},
      {"id": "tentativas_previas", "label": "EstratÃ©gias e tratamentos anteriores", "type": "textarea", "required": false},
      {"id": "barreiras_rotina", "label": "Fatores que dificultam a constÃ¢ncia", "type": "multiselect", "options": ["Sono irregular", "Falta de organizaÃ§Ã£o semanal", "Turnos longos de trabalho", "Baixa ingestÃ£o hÃ­drica", "Sedentarismo", "CompulsÃ£o/beliscos"]},
      {"id": "exames_metabolicos", "label": "Marcadores metabÃ³licos relevantes", "type": "textarea", "required": false}
    ]'::jsonb
  ),
  (
    'hormonal_menopausa',
    'SaÃºde Hormonal e Menopausa',
    'hormonal_menopausa',
    'Rastreio de climatÃ©rio, menopausa, fogachos, qualidade do sono, humor e saÃºde Ã³ssea/metabÃ³lica.',
    TRUE,
    '[
      {"id": "fase_reprodutiva", "label": "Fase atual", "type": "select", "options": ["Ciclos regulares", "Irregularidade menstrual / Perimenopausa", "Menopausa confirmada (>12 meses)", "PÃ³s-menopausa tardia", "SaÃºde hormonal masculina"], "required": true},
      {"id": "data_ultima_menstruacao", "label": "Data da Ãºltima menstruaÃ§Ã£o (se aplicÃ¡vel)", "type": "date", "required": false},
      {"id": "sintomas_predominantes", "label": "Sintomas relatados", "type": "multiselect", "options": ["Fogachos / calorÃµes", "Sudorese noturna", "InsÃ´nia / despertar precoce", "OscilaÃ§Ã£o de humor / irritabilidade", "Ressecamento / queda de libido", "Fadiga persistente", "NÃ©voa mental"]},
      {"id": "contraindicacoes_avaliadas", "label": "Rastreio de seguranÃ§a / antecedentes mamÃ¡rios e vasculares", "type": "textarea", "required": true},
      {"id": "mamografia_preventivo", "label": "Exames preventivos atualizados (anexo/notas)", "type": "attachment", "required": false}
    ]'::jsonb
  ),
  (
    'checkup_exames',
    'Check-up e InterpretaÃ§Ã£o de Exames',
    'checkup_exames',
    'CorrelaÃ§Ã£o clÃ­nica entre sintomas inespecÃ­ficos (cansaÃ§o, queda capilar, indisposiÃ§Ã£o) e biomarcadores.',
    TRUE,
    '[
      {"id": "motivo_checkup", "label": "Foco principal do check-up", "type": "select", "options": ["PrevenÃ§Ã£o anual", "InvestigaÃ§Ã£o de cansaÃ§o/fadiga", "Queda de cabelo / unhas", "Risco cardiometabÃ³lico", "PrÃ©-operatÃ³rio / rotina"], "required": true},
      {"id": "data_ultimos_exames", "label": "Data da coleta laboratorial analisada", "type": "date", "required": false},
      {"id": "marcadores_atencao", "label": "Eixos laboratoriais em investigaÃ§Ã£o", "type": "multiselect", "options": ["Perfil fÃ©rrico / Ferritina", "Vitamina D e B12", "FunÃ§Ã£o tireoidiana (TSH/T4L)", "Glicemia / Insulina / HbA1c", "Perfil lipÃ­dico", "FunÃ§Ã£o hepÃ¡tica e renal"]},
      {"id": "correlacao_clinica", "label": "SÃ­ntese da correlaÃ§Ã£o clÃ­nica x exames", "type": "textarea", "required": true}
    ]'::jsonb
  ),
  (
    'medicamentos_suplementos',
    'RevisÃ£o de Medicamentos e Suplementos',
    'medicamentos_suplementos',
    'ConciliaÃ§Ã£o medicamentosa, rastreio de depleÃ§Ã£o nutricional por uso contÃ­nuo e organizaÃ§Ã£o de horÃ¡rios.',
    TRUE,
    '[
      {"id": "lista_uso_continuo", "label": "FÃ¡rmacos de uso contÃ­nuo (dose e horÃ¡rio atual)", "type": "textarea", "required": true},
      {"id": "suplementos_atuais", "label": "Suplementos/fitoterÃ¡picos por conta prÃ³pria", "type": "textarea", "required": false},
      {"id": "risco_deplecao", "label": "DepleÃ§Ãµes nutricionais monitoradas", "type": "multiselect", "options": ["Vitamina B12 (ex.: Metformina / IBP)", "MagnÃ©sio e Ferro (ex.: Omeprazol)", "Coenzima Q10 (ex.: Estatinas)", "Complexo B / Zinco", "Sem depleÃ§Ã£o identificada"]},
      {"id": "grade_horarios_proposta", "label": "OrganizaÃ§Ã£o prÃ¡tica de horÃ¡rios orientada", "type": "textarea", "required": true}
    ]'::jsonb
  ),
  (
    'clinica_geral',
    'ClÃ­nica Geral (PadrÃ£o)',
    'clinica_geral',
    'Anamnese integral em ClÃ­nica Geral com revisÃ£o de sistemas, hÃ¡bitos e plano de cuidado individual.',
    TRUE,
    '[
      {"id": "revisao_sistemas", "label": "RevisÃ£o de sistemas complementar", "type": "textarea", "required": false},
      {"id": "exame_fisico_direcionado", "label": "Exame fÃ­sico / observaÃ§Ã£o clÃ­nica", "type": "textarea", "required": false},
      {"id": "hipoteses_diagnosticas", "label": "HipÃ³teses diagnÃ³sticas", "type": "textarea", "required": true}
    ]'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

-- 6. Modelos de Mensagem (WhatsApp & E-mail â€” ZERO dados clÃ­nicos por regra LGPD)
INSERT INTO public.message_templates (slug, name, channel, subject, body)
VALUES
  (
    'confirmacao',
    'ConfirmaÃ§Ã£o de Consulta',
    'ambos',
    'Sua consulta com a Dra. LaÃ­s JokÃ¡cia estÃ¡ confirmada',
    'OlÃ¡, {{nome}}! Tudo bem? Sua consulta ({{modalidade}}) com a Dra. LaÃ­s JokÃ¡cia estÃ¡ confirmada para {{data}} Ã s {{hora}} (horÃ¡rio de Dourados-MS). VocÃª pode visualizar detalhes ou gerenciar pelo link: {{link_gerenciar}}'
  ),
  (
    'lembrete_24h',
    'Lembrete 24h antes',
    'ambos',
    'Lembrete: sua consulta com a Dra. LaÃ­s JokÃ¡cia Ã© amanhÃ£',
    'OlÃ¡, {{nome}}! Passando para lembrar da sua consulta ({{modalidade}}) com a Dra. LaÃ­s JokÃ¡cia amanhÃ£, {{data}}, Ã s {{hora}} (horÃ¡rio de Campo Grande/Dourados-MS). Caso tenha exames recentes, deixe-os separados. Detalhes: {{link_gerenciar}}'
  ),
  (
    'lembrete_2h',
    'Lembrete 2h antes',
    'ambos',
    'Sua consulta comeÃ§a em breve â€” Dra. LaÃ­s JokÃ¡cia',
    'OlÃ¡, {{nome}}! Sua consulta ({{modalidade}}) com a Dra. LaÃ­s JokÃ¡cia acontece hoje Ã s {{hora}} (fuso MS). Link da sala/detalhes: {{link_video}} Â· Gerenciar: {{link_gerenciar}}'
  ),
  (
    'remarcacao',
    'Proposta / Aviso de RemarcaÃ§Ã£o',
    'ambos',
    'Ajuste de horÃ¡rio da sua consulta â€” Dra. LaÃ­s JokÃ¡cia',
    'OlÃ¡, {{nome}}! Precisamos alinhar um novo horÃ¡rio para o seu atendimento com a Dra. LaÃ­s JokÃ¡cia (anteriormente em {{data}} Ã s {{hora}}). Acesse {{link_gerenciar}} para escolher o melhor horÃ¡rio ou responda por aqui.'
  ),
  (
    'cancelamento',
    'ConfirmaÃ§Ã£o de Cancelamento',
    'ambos',
    'Consulta cancelada â€” Dra. LaÃ­s JokÃ¡cia',
    'OlÃ¡, {{nome}}. Confirmamos o cancelamento da sua consulta agendada para {{data}} Ã s {{hora}}. Quando desejar reagendar, estaremos Ã  disposiÃ§Ã£o em {{link_gerenciar}}.'
  ),
  (
    'retorno',
    'Convite para Agendamento de Retorno',
    'ambos',
    'Retorno disponÃ­vel â€” Dra. LaÃ­s JokÃ¡cia',
    'OlÃ¡, {{nome}}! Seu retorno com a Dra. LaÃ­s JokÃ¡cia estÃ¡ liberado para acompanhamento. Acesse sua Ã¡rea para escolher o melhor dia e horÃ¡rio: {{link_gerenciar}}'
  )
ON CONFLICT (slug) DO NOTHING;

-- 7. Pacientes fictÃ­cios de demonstraÃ§Ã£o
INSERT INTO public.patients (id, full_name, email, whatsapp, birth_date, city, tags, internal_notes)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'Mariana Albuquerque Souza',
    'mariana.demo@exemplo.com.br',
    '5567998123401',
    '1984-05-14',
    'Dourados-MS',
    ARRAY['Menopausa', 'Presencial'],
    'Prefere horÃ¡rios no inÃ­cio da tarde.'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Camila Ferreira Mendes',
    'camila.demo@exemplo.com.br',
    '5567998123402',
    '1991-09-22',
    'Campo Grande-MS',
    ARRAY['Emagrecimento', 'Online'],
    'Atendimento online â€” rotina intensa em escritÃ³rio.'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Roberto Carlos Nogueira',
    'roberto.demo@exemplo.com.br',
    '5567998123403',
    '1976-02-08',
    'Dourados-MS',
    ARRAY['Check-up', 'Medicamentos'],
    'Encaminhado por familiar.'
  )
ON CONFLICT (id) DO NOTHING;

-- 8. Lista de espera de demonstraÃ§Ã£o (sÃ³ insere se ainda estiver vazia)
INSERT INTO public.waitlist (full_name, whatsapp, email, seeking_care, preferred_modality, status)
SELECT * FROM (
  VALUES
    ('Fernanda Oliveira Lima', '5567999112233', 'fernanda.lima@exemplo.com.br', 'SaÃºde hormonal e cansaÃ§o persistente', 'presencial'::public.consult_modality, 'aguardando'),
    ('Juliana Costa Martins', '5567999445566', 'juliana.martins@exemplo.com.br', 'Emagrecimento com saÃºde e revisÃ£o de exames', 'online'::public.consult_modality, 'aguardando'),
    ('PatrÃ­cia Gomes Ribeiro', '5567999778899', NULL, 'RevisÃ£o de suplementaÃ§Ã£o e tireoide', 'a_definir'::public.consult_modality, 'contatado')
) AS demo_wl(full_name, whatsapp, email, seeking_care, preferred_modality, status)
WHERE NOT EXISTS (SELECT 1 FROM public.waitlist LIMIT 1);


-- ============================================================================
-- GRANTS DATA API & BOOTSTRAP AUTOMÁTICO DA PRIMEIRA CONTA ADMIN
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.tg_bootstrap_first_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', 'Dra. Laís Jokácia'),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_bootstrap ON auth.users;
CREATE TRIGGER on_auth_user_created_bootstrap
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.tg_bootstrap_first_admin();

DO $$
DECLARE
  v_first_user UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    SELECT id INTO v_first_user FROM auth.users ORDER BY created_at ASC LIMIT 1;
    IF v_first_user IS NOT NULL THEN
      INSERT INTO public.profiles (id, full_name, email)
      SELECT id, COALESCE(raw_user_meta_data ->> 'full_name', 'Dra. Laís Jokácia'), COALESCE(email, '')
      FROM auth.users WHERE id = v_first_user
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.user_roles (user_id, role)
      VALUES (v_first_user, 'admin')
      ON CONFLICT (user_id, role) DO NOTHING;
    END IF;
  END IF;
END;
$$;
