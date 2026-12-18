-- ============================================================================
-- Migration 00002: Row Level Security (RLS) & Bucket Privado de Exames
-- Regras estritas:
--   * admin (Dra. Laís): acesso total + prontuário + anexos + auditoria (exige AAL2 quando MFA ativo)
--   * secretaria: agenda, pacientes, lista de espera e mensagens; NUNCA lê clinical_records,
--     clinical_record_versions, clinical_templates, measurements, record_attachments nem audit_log.
--   * paciente: lê apenas seus próprios dados e consultas; sem acesso a prontuário na v1.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FUNÇÕES AUXILIARES DE SEGURANÇA (SECURITY DEFINER)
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
-- 4. POLICIES: CONFIGURAÇÕES, TIPOS, DISPONIBILIDADE E FERIADOS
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

-- slot_holds só é acessado via RPCs SECURITY DEFINER (ou visualização staff)
DROP POLICY IF EXISTS "slot_holds_staff_view" ON public.slot_holds;
CREATE POLICY "slot_holds_staff_view" ON public.slot_holds FOR SELECT
  USING (public.is_staff());

-- ----------------------------------------------------------------------------
-- 6. POLICIES CLÍNICAS SENSÍVEIS (EXCLUSIVO ADMIN — BLOQUEIO TOTAL À SECRETARIA E PACIENTE)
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
-- 7. POLICIES: COMUNICAÇÃO E AUDITORIA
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
-- 8. STORAGE PRIVADO PARA EXAMES E ANEXOS CLÍNICOS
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
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];DROP POLICY IF EXISTS "clinical_storage_admin_select" ON storage.objects;
CREATE POLICY "clinical_storage_admin_select" ON storage.objects FOR SELECT
  USING (bucket_id = 'clinical-attachments' AND public.is_admin());DROP POLICY IF EXISTS "clinical_storage_admin_insert" ON storage.objects;
CREATE POLICY "clinical_storage_admin_insert" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'clinical-attachments' AND public.is_admin());DROP POLICY IF EXISTS "clinical_storage_admin_update" ON storage.objects;
CREATE POLICY "clinical_storage_admin_update" ON storage.objects FOR UPDATE
  USING (bucket_id = 'clinical-attachments' AND public.is_admin())
  WITH CHECK (bucket_id = 'clinical-attachments' AND public.is_admin());
