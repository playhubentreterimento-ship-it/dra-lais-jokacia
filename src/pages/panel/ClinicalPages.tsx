// ============================================================================
// Ficha Clínica & Ficha Técnica por Caso (`/painel/consultas/:id/ficha`)
// e Editor de Modelos de Ficha (`/painel/modelos-ficha`) — EXCLUSIVO `admin`
// - Modelos editáveis: Emagrecimento, Saúde hormonal e menopausa, Check-up e exames,
//   Revisão de medicamentos e suplementos, Clínica geral (padrão) + criação/duplicação.
// - Campos comuns: queixa principal, HDA, antecedentes, medicamentos/suplementos,
//   alergias, hábitos (sono, alimentação, atividade física, hidratação), medidas
//   (peso, altura, circunferências, PA) com IMC calculado automaticamente,
//   exames (upload PDF/imagem em bucket privado com URL assinada de expiração curta),
//   conduta, plano de cuidado e retorno sugerido.
// - Toda edição cria nova versão no histórico (sem sobrescrever em silêncio) + audit_log.
// - Nunca apaga definitivamente: apenas inativa com justificativa obrigatória.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Save,
  History,
  Paperclip,
  Lock,
  ExternalLink,
  Ban,
  ArrowLeft,
  Plus,
  Copy,
  Trash2,
  Calculator,
  ShieldAlert,
} from 'lucide-react';
import { PanelLayout } from '../../components/panel/PanelLayout';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  useToast,
} from '../../components/ui/primitives';
import { Link } from '../../lib/router';
import { clinicApi, getCurrentSessionUser } from '../../lib/clinicApi';
import { formatInClinicTz, getClinicDateString } from '../../lib/timezone';
import { calculateBmi, classifyBmi } from '../../lib/messaging';
import type {
  ClinicalTemplate,
  ClinicalTemplateField,
  TemplateFieldType,
} from '../../types/domain';

export const ClinicalRecordPage: React.FC<{ appointmentId: string }> = ({ appointmentId }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getCurrentSessionUser();
  const isAdmin = user?.role === 'admin';

  const { data: appointments = [] } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
    enabled: isAdmin,
  });

  const appointment = useMemo(
    () => appointments.find((a) => a.id === appointmentId) ?? null,
    [appointments, appointmentId]
  );

  const { data: templates = [] } = useQuery({
    queryKey: ['clinical-templates'],
    queryFn: () => clinicApi.listClinicalTemplates(),
    enabled: isAdmin,
  });

  const { data: recordBundle } = useQuery({
    queryKey: ['clinical-record-bundle', appointmentId],
    queryFn: () => clinicApi.getClinicalRecordForAppointment(appointmentId),
    enabled: isAdmin,
  });

  const { data: patientMeasurements = [] } = useQuery({
    queryKey: ['patient-measurements', appointment?.patient_id],
    queryFn: () => clinicApi.listPatientMeasurements(appointment!.patient_id),
    enabled: Boolean(isAdmin && appointment?.patient_id),
  });

  const [templateId, setTemplateId] = useState<string>('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [hpi, setHpi] = useState('');
  const [pastHistory, setPastHistory] = useState('');
  const [meds, setMeds] = useState('');
  const [allergies, setAllergies] = useState('');
  const [sleep, setSleep] = useState('');
  const [nutrition, setNutrition] = useState('');
  const [activity, setActivity] = useState('');
  const [hydration, setHydration] = useState('');
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [examNotes, setExamNotes] = useState('');
  const [assessment, setAssessment] = useState('');
  const [carePlan, setCarePlan] = useState('');
  const [returnDays, setReturnDays] = useState<string>('15');
  const [returnNotes, setReturnNotes] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  // Medidas e Biomarcadores
  const [weightKg, setWeightKg] = useState<string>('');
  const [heightCm, setHeightCm] = useState<string>('');
  const [waistCm, setWaistCm] = useState<string>('');
  const [abdomenCm, setAbdomenCm] = useState<string>('');
  const [hipCm, setHipCm] = useState<string>('');
  const [bpSys, setBpSys] = useState<string>('');
  const [bpDia, setBpDia] = useState<string>('');
  const [ferritina, setFerritina] = useState<string>('');
  const [vitaminaD, setVitaminaD] = useState<string>('');

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [inactivateOpen, setInactivateOpen] = useState(false);
  const [inactivateReason, setInactivateReason] = useState('');
  const [uploading, setUploading] = useState(false);

  // Carrega dados existentes ou seleciona automaticamente o modelo conforme o motivo da consulta
  useEffect(() => {
    const rec = recordBundle?.record;
    if (rec) {
      setTemplateId(rec.template_id || '');
      setChiefComplaint(rec.chief_complaint);
      setHpi(rec.history_present_illness);
      setPastHistory(rec.past_medical_history);
      setMeds(rec.medications_supplements);
      setAllergies(rec.allergies);
      setSleep(rec.habits.sleep);
      setNutrition(rec.habits.nutrition);
      setActivity(rec.habits.physical_activity);
      setHydration(rec.habits.hydration);
      setCustomFields(rec.custom_fields || {});
      setExamNotes(rec.exam_notes);
      setAssessment(rec.clinical_assessment);
      setCarePlan(rec.care_plan);
      setReturnDays(rec.suggested_return_days != null ? String(rec.suggested_return_days) : '');
      setReturnNotes(rec.suggested_return_notes || '');
    } else if (appointment && templates.length > 0 && !templateId) {
      const match =
        templates.find((t) => t.case_category === appointment.reason_category) ||
        templates.find((t) => t.slug === 'clinica_geral') ||
        templates[0];
      if (match) setTemplateId(match.id);
    }
  }, [recordBundle, appointment, templates, templateId]);

  useEffect(() => {
    const existingMeas = patientMeasurements.find((m) => m.appointment_id === appointmentId);
    const latestMeas = patientMeasurements[patientMeasurements.length - 1];
    if (existingMeas) {
      setWeightKg(existingMeas.weight_kg != null ? String(existingMeas.weight_kg) : '');
      setHeightCm(existingMeas.height_cm != null ? String(existingMeas.height_cm) : '');
      setWaistCm(existingMeas.waist_cm != null ? String(existingMeas.waist_cm) : '');
      setAbdomenCm(existingMeas.abdomen_cm != null ? String(existingMeas.abdomen_cm) : '');
      setHipCm(existingMeas.hip_cm != null ? String(existingMeas.hip_cm) : '');
      setBpSys(existingMeas.bp_systolic != null ? String(existingMeas.bp_systolic) : '');
      setBpDia(existingMeas.bp_diastolic != null ? String(existingMeas.bp_diastolic) : '');
      setFerritina(
        existingMeas.lab_markers?.ferritina != null
          ? String(existingMeas.lab_markers.ferritina)
          : ''
      );
      setVitaminaD(
        existingMeas.lab_markers?.vitamina_d != null
          ? String(existingMeas.lab_markers.vitamina_d)
          : ''
      );
    } else if (latestMeas?.height_cm && !heightCm) {
      setHeightCm(String(latestMeas.height_cm));
    }
  }, [patientMeasurements, appointmentId, heightCm]);

  if (!isAdmin) {
    return (
      <PanelLayout title="Acesso Restrito ao Prontuário">
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title="Área exclusiva da médica (Dra. Laís Jokácia)"
          description="Perfis de recepção/secretaria não possuem permissão de leitura ou edição de fichas clínicas e anexos."
        />
      </PanelLayout>
    );
  }

  if (!appointment) {
    return (
      <PanelLayout title="Ficha Clínica">
        <p className="text-sm text-[#6B5F55]">Consulta não encontrada.</p>
      </PanelLayout>
    );
  }

  const activeTemplate = templates.find((t) => t.id === templateId) ?? null;
  const computedBmi = calculateBmi(
    weightKg ? Number(weightKg) : null,
    heightCm ? Number(heightCm) : null
  );

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const labMarkers: Record<string, number> = {};
      if (ferritina !== '') labMarkers.ferritina = Number(ferritina);
      if (vitaminaD !== '') labMarkers.vitamina_d = Number(vitaminaD);

      await clinicApi.saveClinicalRecord({
        id: recordBundle?.record?.id,
        patient_id: appointment.patient_id,
        appointment_id: appointment.id,
        template_id: templateId || null,
        chief_complaint: chiefComplaint,
        history_present_illness: hpi,
        past_medical_history: pastHistory,
        medications_supplements: meds,
        allergies,
        habits: {
          sleep,
          nutrition,
          physical_activity: activity,
          hydration,
        },
        custom_fields: customFields,
        exam_notes: examNotes,
        clinical_assessment: assessment,
        care_plan: carePlan,
        suggested_return_days: returnDays ? Number(returnDays) : null,
        suggested_return_notes: returnNotes || null,
        change_summary: changeSummary || undefined,
        measurement: {
          measured_at: getClinicDateString(appointment.starts_at),
          weight_kg: weightKg ? Number(weightKg) : null,
          height_cm: heightCm ? Number(heightCm) : null,
          waist_cm: waistCm ? Number(waistCm) : null,
          abdomen_cm: abdomenCm ? Number(abdomenCm) : null,
          hip_cm: hipCm ? Number(hipCm) : null,
          bp_systolic: bpSys ? Number(bpSys) : null,
          bp_diastolic: bpDia ? Number(bpDia) : null,
          lab_markers: labMarkers,
        },
      });

      setChangeSummary('');
      await queryClient.invalidateQueries({ queryKey: ['clinical-record-bundle', appointmentId] });
      await queryClient.invalidateQueries({
        queryKey: ['patient-measurements', appointment.patient_id],
      });
      toast({
        title: 'Ficha clínica salva e versionada',
        description: 'Registro de auditoria gravado com sucesso.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao salvar ficha clínica',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      let recId = recordBundle?.record?.id;
      if (!recId) {
        const created = await clinicApi.saveClinicalRecord({
          patient_id: appointment.patient_id,
          appointment_id: appointment.id,
          template_id: templateId || null,
          chief_complaint: chiefComplaint || 'Rascunho inicial para anexo de exame',
          history_present_illness: hpi,
          past_medical_history: pastHistory,
          medications_supplements: meds,
          allergies,
          habits: { sleep, nutrition, physical_activity: activity, hydration },
          custom_fields: customFields,
          exam_notes: examNotes,
          clinical_assessment: assessment,
          care_plan: carePlan,
          suggested_return_days: returnDays ? Number(returnDays) : null,
          suggested_return_notes: returnNotes || null,
        });
        recId = created.id;
      }

      await clinicApi.uploadClinicalAttachment({
        patientId: appointment.patient_id,
        recordId: recId,
        file,
      });
      await queryClient.invalidateQueries({ queryKey: ['clinical-record-bundle', appointmentId] });
      toast({
        title: 'Exame anexado em bucket privado',
        description: `${file.name} armazenado com segurança.`,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Falha no upload',
        description: err instanceof Error ? err.message : '',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleOpenSignedAttachment = async (attachmentId: string) => {
    try {
      const { signedUrl, expiresInSeconds } = await clinicApi.createSignedAttachmentUrl(attachmentId);
      toast({
        variant: 'info',
        title: `URL temporária assinada (${expiresInSeconds}s)`,
        description: 'Acesso auditado no prontuário.',
      });
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao abrir anexo',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleInactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordBundle?.record) return;
    try {
      await clinicApi.inactivateClinicalRecord(recordBundle.record.id, inactivateReason);
      await queryClient.invalidateQueries({ queryKey: ['clinical-record-bundle', appointmentId] });
      setInactivateOpen(false);
      toast({ title: 'Registro clínico inativado com justificativa preservada' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível inativar',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const currentRecord = recordBundle?.record;

  return (
    <PanelLayout
      title={`Ficha Clínica — ${appointment.patient?.full_name || 'Paciente'}`}
      subtitle={`Consulta #${appointment.booking_code} · ${formatInClinicTz(appointment.starts_at, "dd/MM/yyyy 'às' HH:mm")} · Sigilo Médico Auditado`}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Link to={`/painel/pacientes/${appointment.patient_id}`}>
            <Button variant="panel-outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Ver Paciente & Gráficos</span>
            </Button>
          </Link>
          {currentRecord && (
            <>
              <Button variant="panel-outline" size="sm" onClick={() => setVersionsOpen(true)}>
                <History className="h-3.5 w-3.5" />
                <span>Versões (v{currentRecord.current_version})</span>
              </Button>
              {!currentRecord.is_inactive && (
                <Button variant="danger" size="sm" onClick={() => setInactivateOpen(true)}>
                  <Ban className="h-3.5 w-3.5" />
                  <span>Inativar Registro</span>
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {currentRecord?.is_inactive && (
        <div className="mb-5 rounded-2xl border border-red-400/50 bg-red-500/10 p-4 text-xs text-red-900 dark:text-red-200">
          <strong>Este registro clínico encontra-se inativado</strong> (motivo:{' '}
          {currentRecord.inactivation_reason}). Conforme normas de prontuário eletrônico, o histórico
          original permanece preservado para auditoria.
        </div>
      )}

      <form onSubmit={handleSaveRecord} className="space-y-6">
        {/* Seletor de Modelo de Ficha por Tipo de Caso */}
        <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#A88B5A]" />
              <h2 className="font-serif text-xl font-medium">Modelo de Ficha Técnica por Caso</h2>
            </div>
            <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
              Escolha o modelo estruturado para carregar os campos específicos deste atendimento.
            </p>
          </div>

          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-4 py-2.5 text-sm font-medium"
          >
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </section>

        {/* Campos Comuns da Anamnese */}
        <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-4">
          <h2 className="font-serif text-2xl font-medium">1. Anamnese & História Clínica</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Queixa principal *</label>
              <input
                type="text"
                required
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="Motivo central relatado nas palavras da(o) paciente"
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">História da doença / momento atual</label>
              <textarea
                rows={3}
                value={hpi}
                onChange={(e) => setHpi(e.target.value)}
                placeholder="Cronologia dos sintomas, fatores de melhora/piora, contexto de rotina..."
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Antecedentes pessoais e familiares</label>
              <textarea
                rows={2}
                value={pastHistory}
                onChange={(e) => setPastHistory(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Medicamentos e suplementos em uso
              </label>
              <textarea
                rows={2}
                value={meds}
                onChange={(e) => setMeds(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Alergias e reações adversas</label>
              <input
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Ex.: Nega alergias medicamentosas conhecidas"
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* Hábitos de Vida */}
          <div className="pt-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B5F55] mb-3">
              Hábitos Base (Sono · Alimentação · Movimento · Hidratação)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Sono</label>
                <input
                  type="text"
                  value={sleep}
                  onChange={(e) => setSleep(e.target.value)}
                  placeholder="Horários, despertares, qualidade reparadora"
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Alimentação & Saciedade</label>
                <input
                  type="text"
                  value={nutrition}
                  onChange={(e) => setNutrition(e.target.value)}
                  placeholder="Organização das refeições, proteínas, fibras"
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Atividade Física</label>
                <input
                  type="text"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  placeholder="Modalidade, frequência semanal"
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Hidratação Diária</label>
                <input
                  type="text"
                  value={hydration}
                  onChange={(e) => setHydration(e.target.value)}
                  placeholder="Volume médio de água/dia"
                  className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Campos Dinâmicos do Modelo de Caso Selecionado */}
        {activeTemplate && activeTemplate.schema_fields.length > 0 && (
          <section className="rounded-2xl border border-[#D4B98A]/60 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-4">
            <div>
              <Badge tone="gold">Ficha Técnica Específica</Badge>
              <h2 className="mt-1 font-serif text-2xl font-medium">{activeTemplate.name}</h2>
              {activeTemplate.description && (
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  {activeTemplate.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {activeTemplate.schema_fields.map((field) => {
                const val = customFields[field.id];
                return (
                  <div
                    key={field.id}
                    className={
                      field.type === 'textarea' || field.type === 'multiselect'
                        ? 'md:col-span-2'
                        : ''
                    }
                  >
                    <label className="block font-semibold mb-1.5">
                      {field.label} {field.required ? '*' : ''}
                    </label>

                    {field.type === 'text' && (
                      <input
                        type="text"
                        value={String(val ?? '')}
                        onChange={(e) =>
                          setCustomFields((p) => ({ ...p, [field.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                      />
                    )}

                    {field.type === 'number' && (
                      <input
                        type="number"
                        step="0.1"
                        value={String(val ?? '')}
                        onChange={(e) =>
                          setCustomFields((p) => ({ ...p, [field.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                      />
                    )}

                    {field.type === 'date' && (
                      <input
                        type="date"
                        value={String(val ?? '')}
                        onChange={(e) =>
                          setCustomFields((p) => ({ ...p, [field.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                      />
                    )}

                    {field.type === 'textarea' && (
                      <textarea
                        rows={2}
                        value={String(val ?? '')}
                        onChange={(e) =>
                          setCustomFields((p) => ({ ...p, [field.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                      />
                    )}

                    {field.type === 'select' && (
                      <select
                        value={String(val ?? '')}
                        onChange={(e) =>
                          setCustomFields((p) => ({ ...p, [field.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                      >
                        <option value="">Selecione...</option>
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.type === 'multiselect' && (
                      <div className="flex flex-wrap gap-2">
                        {(field.options ?? []).map((opt) => {
                          const arr = Array.isArray(val) ? (val as string[]) : [];
                          const selected = arr.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                const next = selected
                                  ? arr.filter((x) => x !== opt)
                                  : [...arr, opt];
                                setCustomFields((p) => ({ ...p, [field.id]: next }));
                              }}
                              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                selected
                                  ? 'border-[#1C1816] bg-[#1C1816] text-white dark:border-gold dark:bg-gold dark:text-noir'
                                  : 'border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {field.type === 'attachment' && (
                      <p className="text-xs text-[#6B5F55]">
                        Utilize a seção de Anexos Privados abaixo para anexar documentos deste item.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Medidas Antropométricas, IMC Automático & Exames Anexos */}
        <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-2xl font-medium">
              2. Medidas, IMC Automático & Exames
            </h2>
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#D4B98A] bg-[#FBF4E6] dark:bg-[#231D13] px-3.5 py-1.5 text-xs">
              <Calculator className="h-4 w-4 text-[#A88B5A]" />
              <span>
                IMC: <strong>{computedBmi !== null ? `${computedBmi} kg/m²` : '—'}</strong> (
                {classifyBmi(computedBmi)})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Peso (kg)</label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Altura (cm)</label>
              <input
                type="number"
                step="0.5"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Cintura (cm)</label>
              <input
                type="number"
                step="0.5"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Abdômen (cm)</label>
              <input
                type="number"
                step="0.5"
                value={abdomenCm}
                onChange={(e) => setAbdomenCm(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Quadril (cm)</label>
              <input
                type="number"
                step="0.5"
                value={hipCm}
                onChange={(e) => setHipCm(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">PA Sistólica</label>
              <input
                type="number"
                placeholder="120"
                value={bpSys}
                onChange={(e) => setBpSys(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">PA Diastólica</label>
              <input
                type="number"
                placeholder="80"
                value={bpDia}
                onChange={(e) => setBpDia(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Ferritina (ng/mL · gráfico)</label>
              <input
                type="number"
                step="0.1"
                value={ferritina}
                onChange={(e) => setFerritina(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">25-OH Vitamina D (ng/mL · gráfico)</label>
              <input
                type="number"
                step="0.1"
                value={vitaminaD}
                onChange={(e) => setVitaminaD(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">
                Anexar Exame (PDF/Imagem · Bucket Privado)
              </label>
              <label className="flex h-[38px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#A88B5A] bg-[#FAF6F0] dark:bg-[#13110F] px-3 text-xs font-semibold text-[#7C5E2B] dark:text-gold-light hover:bg-[#EFE5D6]">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{uploading ? 'Enviando...' : 'Escolher PDF ou Imagem'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleUploadFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {(recordBundle?.attachments?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold">Anexos privados vinculados:</p>
              <div className="flex flex-wrap gap-2">
                {recordBundle!.attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => handleOpenSignedAttachment(att.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-1.5 text-xs font-medium hover:border-[#A88B5A]"
                  >
                    <Lock className="h-3 w-3 text-[#A88B5A]" />
                    <span>{att.file_name}</span>
                    <ExternalLink className="h-3 w-3 opacity-70" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">
              Interpretação clínica de exames & observações complementares
            </label>
            <textarea
              rows={2}
              value={examNotes}
              onChange={(e) => setExamNotes(e.target.value)}
              className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
            />
          </div>
        </section>

        {/* Conduta, Plano de Cuidado e Retorno Sugerido */}
        <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-4">
          <h2 className="font-serif text-2xl font-medium">
            3. Conduta, Plano de Cuidado & Retorno Sugerido
          </h2>
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Avaliação / Síntese Clínica</label>
              <textarea
                rows={2}
                value={assessment}
                onChange={(e) => setAssessment(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Plano de Cuidado & Prescrição</label>
              <textarea
                rows={4}
                value={carePlan}
                onChange={(e) => setCarePlan(e.target.value)}
                placeholder="Ajustes de rotina, exames solicitados, prescrições e orientações..."
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1">Retorno sugerido (em dias)</label>
                <input
                  type="number"
                  min={1}
                  value={returnDays}
                  onChange={(e) => setReturnDays(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Nota sobre retorno / acompanhamento</label>
                <input
                  type="text"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Ex.: Retorno presencial em até 15 dias com exames laboratoriais"
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {currentRecord && (
              <div>
                <label className="block font-semibold mb-1">
                  Resumo desta edição (registrado no histórico de versões)
                </label>
                <input
                  type="text"
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Ex.: Adicionados resultados de exames trazidos após a consulta"
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" size="lg" disabled={Boolean(currentRecord?.is_inactive)}>
              <Save className="h-4 w-4" />
              <span>
                {currentRecord
                  ? `Salvar Nova Versão (v${currentRecord.current_version + 1})`
                  : 'Salvar Ficha Clínica (v1)'}
              </span>
            </Button>
          </div>
        </section>
      </form>

      {/* MODAL HISTÓRICO IMUTÁVEL DE VERSÕES */}
      <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
        <DialogContent
          title="Histórico de Versões da Ficha"
          description="Nenhuma edição sobrescreve o registro anterior em silêncio."
        >
          <div className="space-y-3 max-h-96 overflow-y-auto text-xs">
            {(recordBundle?.versions ?? []).map((ver) => (
              <div
                key={ver.id}
                className="rounded-xl border border-[#E5DACB] dark:border-gold/20 bg-[#FAF6F0] dark:bg-[#13110F] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <Badge tone="gold">Versão v{ver.version_number}</Badge>
                  <span className="text-[#6B5F55]">
                    {formatInClinicTz(ver.created_at, "dd/MM/yyyy 'às' HH:mm")}
                  </span>
                </div>
                <p className="font-semibold">{ver.change_summary}</p>
                <p className="text-[#6B5F55]">Autoria: {ver.edited_by_name}</p>
                {ver.snapshot.care_plan && (
                  <p className="rounded bg-white dark:bg-black/25 p-2 text-[11px]">
                    <strong>Conduta registrada:</strong> {ver.snapshot.care_plan}
                  </p>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL INATIVAÇÃO COM JUSTIFICATIVA */}
      <Dialog open={inactivateOpen} onOpenChange={setInactivateOpen}>
        <DialogContent
          title="Inativar Ficha Clínica"
          description="Registros clínicos nunca são apagados definitivamente. Informe o motivo para inativação auditada."
        >
          <form onSubmit={handleInactivate} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Justificativa obrigatória *</label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={inactivateReason}
                onChange={(e) => setInactivateReason(e.target.value)}
                placeholder="Ex.: Ficha aberta por engano em consulta remarcada."
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="panel-outline" onClick={() => setInactivateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="danger">
                Confirmar Inativação
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};

// ----------------------------------------------------------------------------
// EDITOR DE MODELOS DE FICHA CLÍNICA (`/painel/modelos-ficha`) — EXCLUSIVO `admin`
// Permite editar, duplicar e criar novos modelos (texto, número, seleção, múltipla escolha, data, anexo)
// ----------------------------------------------------------------------------
export const ClinicalTemplatesPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getCurrentSessionUser();
  const isAdmin = user?.role === 'admin';

  const { data: templates = [] } = useQuery({
    queryKey: ['clinical-templates'],
    queryFn: () => clinicApi.listClinicalTemplates(),
    enabled: isAdmin,
  });

  const [editing, setEditing] = useState<ClinicalTemplate | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('clinica_geral');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<ClinicalTemplateField[]>([]);

  const openEditor = (tpl?: ClinicalTemplate) => {
    if (tpl) {
      setEditing(tpl);
      setName(tpl.name);
      setCategory(tpl.case_category);
      setDescription(tpl.description || '');
      setFields(structuredClone(tpl.schema_fields));
    } else {
      setEditing({
        id: '',
        slug: `custom_${Date.now().toString(36)}`,
        name: '',
        case_category: 'clinica_geral',
        description: '',
        is_system_default: false,
        is_active: true,
        schema_fields: [],
        updated_at: new Date().toISOString(),
      });
      setName('');
      setCategory('clinica_geral');
      setDescription('');
      setFields([
        {
          id: `campo_${Date.now().toString(36)}`,
          label: 'Novo campo estruturado',
          type: 'textarea',
          required: false,
        },
      ]);
    }
  };

  if (!isAdmin) {
    return (
      <PanelLayout title="Modelos de Ficha">
        <EmptyState
          title="Acesso exclusivo da médica"
          description="Somente a Dra. Laís pode gerenciar modelos de ficha clínica."
        />
      </PanelLayout>
    );
  }

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !name.trim()) return;
    try {
      await clinicApi.upsertClinicalTemplate({
        id: editing.id || undefined,
        slug: editing.slug,
        name: name.trim(),
        case_category: category,
        description: description.trim() || null,
        is_system_default: editing.is_system_default,
        is_active: true,
        schema_fields: fields,
      });
      await queryClient.invalidateQueries({ queryKey: ['clinical-templates'] });
      setEditing(null);
      toast({ title: 'Modelo de ficha salvo com sucesso' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao salvar modelo',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <PanelLayout
      title="Modelos de Ficha Técnica por Caso"
      subtitle="Personalize, duplique ou crie modelos de prontuário por frente de cuidado"
      actions={
        <Button onClick={() => openEditor()}>
          <Plus className="h-4 w-4" />
          <span>Criar Novo Modelo</span>
        </Button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-medium">{tpl.name}</h2>
                <Badge tone="gold">{tpl.schema_fields.length} campo(s)</Badge>
              </div>
              {tpl.description && (
                <p className="mt-1.5 text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  {tpl.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {tpl.schema_fields.map((f) => (
                  <Badge key={f.id} tone="neutral">
                    {f.label} ({f.type})
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#EFE6DA] dark:border-white/10 pt-3">
              <Button
                size="sm"
                variant="panel-outline"
                onClick={async () => {
                  await clinicApi.duplicateClinicalTemplate(tpl.id);
                  await queryClient.invalidateQueries({ queryKey: ['clinical-templates'] });
                  toast({ title: `Modelo "${tpl.name}" duplicado` });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Duplicar</span>
              </Button>
              <Button size="sm" onClick={() => openEditor(tpl)}>
                Editar Campos
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title="Configurar Modelo de Ficha" className="max-w-2xl">
          <form onSubmit={handleSaveTemplate} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Nome do modelo *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Categoria associada</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                >
                  <option value="emagrecimento">Emagrecimento</option>
                  <option value="hormonal_menopausa">Saúde hormonal e menopausa</option>
                  <option value="checkup_exames">Check-up e exames</option>
                  <option value="medicamentos_suplementos">Medicamentos e suplementos</option>
                  <option value="clinica_geral">Clínica geral</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Descrição</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Campos personalizados do modelo</span>
                <Button
                  type="button"
                  size="sm"
                  variant="panel-outline"
                  onClick={() =>
                    setFields((prev) => [
                      ...prev,
                      {
                        id: `campo_${Date.now().toString(36)}`,
                        label: '',
                        type: 'text',
                        required: false,
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar Campo</span>
                </Button>
              </div>

              {fields.map((fld, idx) => (
                <div
                  key={fld.id}
                  className="rounded-xl border border-[#E5DACB] bg-[#FAF6F0] dark:bg-[#13110F] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Rótulo do campo"
                      value={fld.label}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="flex-1 min-w-[160px] rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    />
                    <select
                      value={fld.type}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, type: e.target.value as TemplateFieldType } : item
                          )
                        )
                      }
                      className="rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    >
                      <option value="text">Texto curto</option>
                      <option value="textarea">Texto longo</option>
                      <option value="number">Número</option>
                      <option value="select">Seleção única</option>
                      <option value="multiselect">Múltipla escolha</option>
                      <option value="date">Data</option>
                      <option value="attachment">Anexo</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#9E3B3B] p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {(fld.type === 'select' || fld.type === 'multiselect') && (
                    <input
                      type="text"
                      placeholder="Opções separadas por vírgula (ex.: Opção A, Opção B)"
                      value={(fld.options ?? []).join(', ')}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  options: e.target.value
                                    .split(',')
                                    .map((o) => o.trim())
                                    .filter(Boolean),
                                }
                              : item
                          )
                        )
                      }
                      className="w-full rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-2.5 py-1.5"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="panel-outline" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar Modelo</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};
