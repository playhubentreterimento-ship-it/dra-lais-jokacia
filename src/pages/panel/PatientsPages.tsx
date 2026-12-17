// ============================================================================
// Tela de Pacientes (`/painel/pacientes`) e Detalhe do Paciente (`/painel/pacientes/:id`)
// - Lista com busca, etiquetas, histórico de consultas e retornos, observações internas
// - Para `admin`: Gráficos de Evolução (peso, IMC, circunferências e marcadores laboratoriais),
//   histórico de fichas clínicas, exportação JSON LGPD e anonimização sob solicitação.
// - Para `secretaria`: vê apenas cadastro administrativo e histórico de agendamentos (zero acesso clínico).
// ============================================================================

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EvolutionLineChart } from '../../components/panel/EvolutionLineChart';
import {
  Search,
  Plus,
  Tag,
  MessageCircle,
  FileText,
  Download,
  ShieldAlert,
  TrendingUp,
  ArrowLeft,
  Save,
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
import { formatInClinicTz } from '../../lib/timezone';
import {
  formatModalityLabel,
  formatReasonLabel,
  formatStatusLabel,
  whatsAppAdapter,
} from '../../lib/messaging';

export const PatientsPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newBirth, setNewBirth] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const { data: patients = [] } = useQuery({
    queryKey: ['panel-patients'],
    queryFn: () => clinicApi.listPatients(),
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
  });

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const p of patients) {
      for (const t of p.tags) s.add(t);
    }
    return Array.from(s).sort();
  }, [patients]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter((p) => {
      const matchSearch =
        !q ||
        p.full_name.toLowerCase().includes(q) ||
        p.whatsapp.includes(q) ||
        (p.email && p.email.toLowerCase().includes(q));
      const matchTag = !selectedTag || p.tags.includes(selectedTag);
      return matchSearch && matchTag;
    });
  }, [patients, query, selectedTag]);

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await clinicApi.upsertPatient({
        full_name: newName,
        whatsapp: newWhatsapp,
        email: newEmail || null,
        birth_date: newBirth || null,
        tags: newTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        internal_notes: newNotes || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-patients'] });
      setCreateOpen(false);
      setNewName('');
      setNewWhatsapp('');
      setNewEmail('');
      setNewTags('');
      setNewNotes('');
      toast({ title: 'Paciente cadastrado com sucesso' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao cadastrar paciente',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <PanelLayout
      title="Pacientes"
      subtitle="Cadastro, etiquetas, histórico de consultas e acompanhamento"
      actions={
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>Novo Paciente</span>
        </Button>
      }
    >
      {/* Filtros */}
      <div className="mb-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8D7F73]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, WhatsApp ou e-mail..."
            className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] pl-10 pr-4 py-2 text-sm focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedTag('')}
            className={`rounded-full px-3 py-1 text-xs font-semibold border ${
              !selectedTag
                ? 'bg-[#1C1816] text-white dark:bg-gold dark:text-noir border-transparent'
                : 'border-[#D8CCBE] text-[#6B5F55]'
            }`}
          >
            Todas etiquetas
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag === selectedTag ? '' : tag)}
              className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                selectedTag === tag
                  ? 'bg-[#1C1816] text-white dark:bg-gold dark:text-noir border-transparent'
                  : 'border-[#D8CCBE] text-[#6B5F55]'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum paciente encontrado"
          description="Ajuste os termos da busca ou cadastre um novo paciente."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((p) => {
            const pAps = appointments.filter((a) => a.patient_id === p.id);
            const returnsCount = pAps.filter((a) => a.is_return).length;

            return (
              <div
                key={p.id}
                className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-serif text-xl font-medium">{p.full_name}</h2>
                      <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                        {p.whatsapp} {p.email ? `· ${p.email}` : ''}
                      </p>
                    </div>
                    <Badge tone="gold">
                      {pAps.length} consulta(s) {returnsCount > 0 ? `· ${returnsCount} ret.` : ''}
                    </Badge>
                  </div>

                  {p.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.tags.map((t) => (
                        <Badge key={t} tone="rose">
                          <Tag className="h-3 w-3" />
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {p.internal_notes && (
                    <p className="mt-3 rounded-xl bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                      {p.internal_notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[#EFE6DA] dark:border-white/10 pt-3">
                  {!p.anonymized_at && (
                    <a
                      href={whatsAppAdapter.buildDirectLink(
                        p.whatsapp,
                        `Olá, ${p.full_name.split(' ')[0]}! Aqui é do consultório da Dra. Laís Jokácia.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A6B37] dark:text-gold hover:underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  <Link to={`/painel/pacientes/${p.id}`} className="ml-auto">
                    <Button size="sm" variant="panel-outline">
                      Abrir Cadastro & Histórico
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title="Cadastrar Novo Paciente">
          <form onSubmit={handleCreatePatient} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-medium mb-1">Nome completo *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={newWhatsapp}
                  onChange={(e) => setNewWhatsapp(e.target.value)}
                  placeholder="(67) 99999-9999"
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Data de nascimento</label>
                <input
                  type="date"
                  value={newBirth}
                  onChange={(e) => setNewBirth(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">E-mail</label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Etiquetas (separadas por vírgula)</label>
              <input
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="Ex.: Menopausa, Presencial, Prioridade"
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Observações internas (administrativas)</label>
              <textarea
                rows={2}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="panel-outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar Paciente</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};

// ----------------------------------------------------------------------------
// DETALHE DO PACIENTE (`/painel/pacientes/:id`) + GRÁFICOS DE EVOLUÇÃO & LGPD
// ----------------------------------------------------------------------------
export const PatientDetailPage: React.FC<{ patientId: string }> = ({ patientId }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = getCurrentSessionUser();
  const isAdmin = user?.role === 'admin';

  const { data: patient } = useQuery({
    queryKey: ['panel-patient', patientId],
    queryFn: () => clinicApi.getPatientById(patientId),
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ['panel-appointments'],
    queryFn: () => clinicApi.listAppointments(),
  });

  // Consultas clínicas só são carregadas se `isAdmin === true` (RLS estrito)
  const { data: records = [] } = useQuery({
    queryKey: ['patient-clinical-records', patientId],
    queryFn: () => clinicApi.listPatientClinicalRecords(patientId),
    enabled: isAdmin,
  });

  const { data: measurements = [] } = useQuery({
    queryKey: ['patient-measurements', patientId],
    queryFn: () => clinicApi.listPatientMeasurements(patientId),
    enabled: isAdmin,
  });

  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [tagsDraft, setTagsDraft] = useState<string | null>(null);
  const [anonymizeOpen, setAnonymizeOpen] = useState(false);
  const [anonymizeReason, setAnonymizeReason] = useState('');
  const [metricView, setMetricView] = useState<'peso_imc' | 'circunferencias' | 'exames'>('peso_imc');

  if (!patient) return null;

  const patientAppointments = appointments.filter((a) => a.patient_id === patientId);

  const chartData = measurements.map((m) => ({
    date: m.measured_at.slice(8, 10) + '/' + m.measured_at.slice(5, 7),
    peso: m.weight_kg,
    imc: m.bmi,
    cintura: m.waist_cm,
    abdomen: m.abdomen_cm,
    ferritina: m.lab_markers?.ferritina ?? null,
    vitamina_d: m.lab_markers?.vitamina_d ?? null,
  }));

  const handleSaveAdminNotes = async () => {
    try {
      await clinicApi.upsertPatient({
        ...patient,
        internal_notes: notesDraft ?? patient.internal_notes,
        tags:
          tagsDraft !== null
            ? tagsDraft
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
            : patient.tags,
      });
      await queryClient.invalidateQueries({ queryKey: ['panel-patient', patientId] });
      await queryClient.invalidateQueries({ queryKey: ['panel-patients'] });
      toast({ title: 'Observações e etiquetas salvas' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao salvar cadastro',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleExportLgpd = async () => {
    try {
      const bundle = await clinicApi.exportPatientLgpdBundle(patientId);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio-lgpd-${patient.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Arquivo de portabilidade LGPD exportado e auditado' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao exportar dados',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleAnonymize = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await clinicApi.anonymizePatientLgpd(patientId, anonymizeReason);
      await queryClient.invalidateQueries({ queryKey: ['panel-patient', patientId] });
      await queryClient.invalidateQueries({ queryKey: ['panel-patients'] });
      setAnonymizeOpen(false);
      toast({ title: 'Cadastro anonimizado conforme solicitação LGPD' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível anonimizar',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <PanelLayout
      title={patient.full_name}
      subtitle={`${patient.whatsapp} ${patient.email ? `· ${patient.email}` : ''} ${patient.city ? `· ${patient.city}` : ''}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Link to="/painel/pacientes">
            <Button variant="panel-outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </Button>
          </Link>
          {isAdmin && (
            <>
              <Button variant="panel-outline" size="sm" onClick={handleExportLgpd}>
                <Download className="h-3.5 w-3.5" />
                <span>Exportar Dados (LGPD)</span>
              </Button>
              {!patient.anonymized_at && (
                <Button variant="danger" size="sm" onClick={() => setAnonymizeOpen(true)}>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Anonimizar</span>
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Coluna Esquerda: Cadastro Administrativo & Histórico de Consultas */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3.5">
            <h2 className="font-serif text-xl font-medium">Etiquetas & Observações Internas</h2>
            <div>
              <label className="block text-xs font-medium text-[#6B5F55] mb-1">
                Etiquetas (vírgula)
              </label>
              <input
                type="text"
                value={tagsDraft ?? patient.tags.join(', ')}
                onChange={(e) => setTagsDraft(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B5F55] mb-1">
                Observações administrativas (visíveis à recepção — não inserir dados clínicos)
              </label>
              <textarea
                rows={3}
                value={notesDraft ?? (patient.internal_notes || '')}
                onChange={(e) => setNotesDraft(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs"
              />
            </div>
            <Button size="sm" onClick={handleSaveAdminNotes}>
              <Save className="h-3.5 w-3.5" />
              <span>Salvar Observações</span>
            </Button>
          </section>

          <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3">
            <h2 className="font-serif text-xl font-medium">
              Histórico de Consultas e Retornos ({patientAppointments.length})
            </h2>
            {patientAppointments.length === 0 ? (
              <p className="text-xs text-[#6B5F55]">Nenhuma consulta registrada.</p>
            ) : (
              <div className="space-y-2.5">
                {patientAppointments.map((ap) => (
                  <div
                    key={ap.id}
                    className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        {formatInClinicTz(ap.starts_at, "dd/MM/yyyy 'às' HH:mm")}
                      </span>
                      <div className="flex gap-1.5">
                        {ap.is_return && <Badge tone="rose">Retorno</Badge>}
                        <Badge tone="gold">{formatStatusLabel(ap.status)}</Badge>
                      </div>
                    </div>
                    <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                      {formatModalityLabel(ap.modality)} · {formatReasonLabel(ap.reason_category)}
                    </p>
                    {isAdmin && (
                      <Link to={`/painel/consultas/${ap.id}/ficha`}>
                        <Button size="sm" variant="subtle-rose" className="w-full mt-1">
                          <FileText className="h-3.5 w-3.5" />
                          <span>Abrir Ficha desta Consulta</span>
                        </Button>
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Coluna Direita: EXCLUSIVO ADMIN (Gráficos de Evolução + Prontuário) */}
        <div className="lg:col-span-7 space-y-6">
          {!isAdmin ? (
            <div className="rounded-2xl border border-[#D9B6AA] bg-[#E9CFC6]/35 p-6 text-center">
              <ShieldAlert className="mx-auto h-8 w-8 text-[#6F3A30]" />
              <h3 className="mt-2 font-serif text-xl font-medium">Conteúdo Clínico Protegido</h3>
              <p className="mt-1 text-xs text-[#6B5F55]">
                Conforme sigilo médico e LGPD, fichas clínicas, medidas antropométricas e exames são
                acessíveis exclusivamente pela Dra. Laís Jokácia.
              </p>
            </div>
          ) : (
            <>
              {/* Gráficos de Evolução por Paciente */}
              <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#A88B5A]" />
                    <h2 className="font-serif text-2xl font-medium">Gráficos de Evolução</h2>
                  </div>
                  <div className="inline-flex rounded-xl bg-[#EAE0D3] dark:bg-[#221E1A] p-1 text-xs">
                    {[
                      { id: 'peso_imc' as const, label: 'Peso & IMC' },
                      { id: 'circunferencias' as const, label: 'Medidas (cm)' },
                      { id: 'exames' as const, label: 'Exames' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMetricView(tab.id)}
                        className={`rounded-lg px-3 py-1 font-semibold ${
                          metricView === tab.id
                            ? 'bg-white dark:bg-[#2F2923] shadow-xs'
                            : 'text-[#6B5F55]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {chartData.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#6B5F55]">
                    Registre medidas ou marcadores na ficha clínica da consulta para visualizar a
                    curva de evolução.
                  </p>
                ) : (
                  <EvolutionLineChart
                    data={chartData}
                    series={
                      metricView === 'peso_imc'
                        ? [
                            { key: 'peso', label: 'Peso', unit: 'kg', color: '#A88B5A' },
                            { key: 'imc', label: 'IMC', unit: 'kg/m²', color: '#1C1816' },
                          ]
                        : metricView === 'circunferencias'
                          ? [
                              { key: 'cintura', label: 'Cintura', unit: 'cm', color: '#A88B5A' },
                              { key: 'abdomen', label: 'Abdômen', unit: 'cm', color: '#C98A7B' },
                            ]
                          : [
                              { key: 'ferritina', label: 'Ferritina', unit: 'ng/mL', color: '#A88B5A' },
                              { key: 'vitamina_d', label: 'Vitamina D', unit: 'ng/mL', color: '#2F7D6D' },
                            ]
                    }
                  />
                )}
              </section>

              {/* Resumo das Evoluções Clínicas Registradas */}
              <section className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3">
                <h2 className="font-serif text-2xl font-medium">
                  Prontuário Evolutivo ({records.length})
                </h2>
                {records.length === 0 ? (
                  <p className="text-xs text-[#6B5F55]">
                    Nenhuma ficha clínica preenchida para este paciente ainda.
                  </p>
                ) : (
                  records.map((rec) => (
                    <div
                      key={rec.id}
                      className={`rounded-xl border p-4 text-xs space-y-2 ${
                        rec.is_inactive
                          ? 'border-dashed border-red-300 opacity-60'
                          : 'border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {formatInClinicTz(rec.recorded_at, "dd/MM/yyyy 'às' HH:mm")}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge tone="gold">Versão v{rec.current_version}</Badge>
                          {rec.is_inactive && <Badge tone="rose">Inativado</Badge>}
                        </div>
                      </div>
                      <p>
                        <strong>Queixa principal:</strong> {rec.chief_complaint || '—'}
                      </p>
                      <p>
                        <strong>Conduta / Plano:</strong> {rec.care_plan || '—'}
                      </p>
                      {rec.appointment_id && (
                        <Link to={`/painel/consultas/${rec.appointment_id}/ficha`}>
                          <Button size="sm" variant="panel-outline" className="mt-1">
                            Ver ficha completa e histórico de versões
                          </Button>
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {/* Modal de Anonimização LGPD */}
      <Dialog open={anonymizeOpen} onOpenChange={setAnonymizeOpen}>
        <DialogContent
          title="Anonimizar Dados Pessoais (LGPD)"
          description="Substitui dados identificadores cadastrais mantendo a integridade de auditoria."
        >
          <form onSubmit={handleAnonymize} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium mb-1">
                Justificativa formal / protocolo da solicitação do titular *
              </label>
              <textarea
                rows={3}
                required
                minLength={8}
                value={anonymizeReason}
                onChange={(e) => setAnonymizeReason(e.target.value)}
                placeholder="Ex.: Solicitação formal do titular recebida por e-mail em..."
                className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="panel-outline" onClick={() => setAnonymizeOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="danger">
                Confirmar Anonimização
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </PanelLayout>
  );
};
