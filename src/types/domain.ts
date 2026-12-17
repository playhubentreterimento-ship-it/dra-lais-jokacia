// ============================================================================
// Tipos de Domínio — Sistema Dra. Laís Jokácia
// ============================================================================

export type AppRole = 'admin' | 'secretaria' | 'paciente';

export type ConsultModality = 'online' | 'presencial' | 'ambos' | 'a_definir';
export type BookingModality = 'online' | 'presencial' | 'a_definir';

export type ConfirmationMode = 'aprovacao' | 'confirmacao_automatica';

export type AppointmentStatus =
  | 'solicitada'
  | 'confirmada'
  | 'realizada'
  | 'cancelada'
  | 'faltou'
  | 'remarcada';

export type HolidayPolicy = 'nao_atender' | 'normal' | 'especial';
export type HolidayScope = 'nacional' | 'estadual' | 'municipal';
export type ExceptionKind = 'bloqueio' | 'extra';

export type ReasonCategory =
  | 'emagrecimento'
  | 'hormonal_menopausa'
  | 'checkup_exames'
  | 'medicamentos_suplementos'
  | 'clinica_geral'
  | 'outro'
  | 'retorno';

export interface ClinicSettings {
  id: number;
  doctor_name: string;
  doctor_title: string;
  city_state: string;
  clinic_address: string;
  whatsapp_number: string;
  instagram_handle: string;
  instagram_url: string;
  contact_email: string;
  crm_uf: string;
  crm_numero: string | null;
  agenda_aberta: boolean;
  modo_confirmacao: ConfirmationMode;
  timezone: string; // Sempre 'America/Campo_Grande'
  min_advance_hours: number;
  max_horizon_days: number;
  daily_limit: number;
  buffer_minutes: number;
  cancellation_deadline_hours: number;
  presencial_return_days: number;
  slot_hold_minutes: number;
  privacy_policy_version: string;
  consent_text: string;
  cancellation_policy_text: string;
  require_admin_2fa: boolean;
  updated_at: string;
}

export interface AppointmentType {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  modality: ConsultModality;
  is_return: boolean;
  duration_minutes: number;
  internal_price_cents: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface AvailabilityRule {
  id: string;
  day_of_week: number; // 0 = Dom .. 6 = Sáb
  start_time: string; // 'HH:mm'
  end_time: string; // 'HH:mm'
  modality: 'online' | 'presencial' | 'ambos';
  is_active: boolean;
}

export interface AvailabilityException {
  id: string;
  kind: ExceptionKind;
  title: string;
  start_date: string; // 'YYYY-MM-DD'
  end_date: string; // 'YYYY-MM-DD'
  full_day: boolean;
  start_time: string | null;
  end_time: string | null;
  modality: 'online' | 'presencial' | 'ambos';
  notes: string | null;
}

export interface HolidayItem {
  id: string;
  holiday_date: string; // 'YYYY-MM-DD'
  name: string;
  scope: HolidayScope;
  source: 'algoritmo' | 'manual';
  policy: HolidayPolicy;
  special_start_time: string | null;
  special_end_time: string | null;
  special_modality: 'online' | 'presencial' | 'ambos' | null;
}

export interface AvailableSlot {
  local_date: string; // 'YYYY-MM-DD' em America/Campo_Grande
  local_time: string; // 'HH:mm' em America/Campo_Grande
  starts_at: string; // ISO UTC
  ends_at: string; // ISO UTC
  slot_modality: 'online' | 'presencial' | 'ambos';
}

export interface SlotHold {
  id: string;
  session_token: string;
  starts_at: string;
  ends_at: string;
  modality: ConsultModality;
  expires_at: string;
}

export interface Patient {
  id: string;
  user_id?: string | null;
  full_name: string;
  email: string | null;
  whatsapp: string;
  birth_date: string | null;
  cpf_optional?: string | null;
  city: string | null;
  tags: string[];
  internal_notes: string | null;
  is_active: boolean;
  anonymized_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WaitlistEntry {
  id: string;
  full_name: string;
  whatsapp: string;
  email: string | null;
  seeking_care: string;
  preferred_modality: ConsultModality;
  status: 'aguardando' | 'contatado' | 'convertido' | 'arquivado';
  internal_notes: string | null;
  converted_patient_id: string | null;
  consent_accepted: boolean;
  consent_version: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  booking_code: string;
  patient_id: string;
  patient?: Patient;
  appointment_type_id: string | null;
  parent_appointment_id: string | null;
  is_return: boolean;
  modality: BookingModality;
  status: AppointmentStatus;
  reason_category: ReasonCategory;
  reason_notes: string | null;
  starts_at: string; // UTC ISO
  ends_at: string; // UTC ISO
  video_link: string | null;
  internal_price_cents: number | null;
  admin_notes: string | null;
  proposed_starts_at: string | null;
  proposed_ends_at: string | null;
  proposed_modality: BookingModality | null;
  proposal_message: string | null;
  cancellation_reason: string | null;
  return_eligible: boolean;
  return_window_expires_at: string | null;
  manage_token: string;
  source: 'publico' | 'painel' | 'paciente' | 'lista_espera';
  version: number;
  confirmed_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export type TemplateFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'date'
  | 'attachment';

export interface ClinicalTemplateField {
  id: string;
  label: string;
  type: TemplateFieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export interface ClinicalTemplate {
  id: string;
  slug: string;
  name: string;
  case_category: string;
  description: string | null;
  is_system_default: boolean;
  is_active: boolean;
  schema_fields: ClinicalTemplateField[];
  updated_at: string;
}

export interface ClinicalHabits {
  sleep: string;
  nutrition: string;
  physical_activity: string;
  hydration: string;
}

export interface ClinicalRecord {
  id: string;
  patient_id: string;
  appointment_id: string | null;
  template_id: string | null;
  recorded_at: string;
  chief_complaint: string;
  history_present_illness: string;
  past_medical_history: string;
  medications_supplements: string;
  allergies: string;
  habits: ClinicalHabits;
  custom_fields: Record<string, unknown>;
  exam_notes: string;
  clinical_assessment: string;
  care_plan: string;
  suggested_return_days: number | null;
  suggested_return_notes: string | null;
  current_version: number;
  is_inactive: boolean;
  inactivated_at: string | null;
  inactivation_reason: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicalRecordVersion {
  id: string;
  record_id: string;
  version_number: number;
  snapshot: Partial<ClinicalRecord>;
  change_summary: string;
  edited_by_name: string;
  created_at: string;
}

export interface MeasurementRecord {
  id: string;
  patient_id: string;
  appointment_id: string | null;
  record_id: string | null;
  measured_at: string; // 'YYYY-MM-DD'
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  waist_cm: number | null;
  abdomen_cm: number | null;
  hip_cm: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  lab_markers: Record<string, number>;
  is_inactive: boolean;
}

export interface RecordAttachment {
  id: string;
  patient_id: string;
  record_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  category: string;
  notes: string | null;
  data_url_preview?: string; // Usado no modo local/demo com expiração assinada simulada
  is_inactive: boolean;
  inactivation_reason: string | null;
  created_at: string;
}

export interface MessageTemplate {
  id: string;
  slug: string;
  name: string;
  channel: 'whatsapp' | 'email' | 'ambos';
  subject: string | null;
  body: string;
  available_variables: string[];
  is_active: boolean;
}

export interface AuditLogEntry {
  id: string;
  actor_user_id: string | null;
  actor_name: string;
  actor_role: AppRole;
  action: string;
  resource_type: string;
  resource_id: string | null;
  patient_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface StaffAccount {
  id: string;
  full_name: string;
  email: string;
  role: 'admin' | 'secretaria';
  mfa_enabled: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  full_name: string;
  role: AppRole;
  patient_id?: string | null;
  mfa_enrolled: boolean;
  mfa_verified: boolean;
  expires_at: number;
}
