// ============================================================================
// Lista de Espera (`/painel/lista-espera`) & Configurações (`/painel/configuracoes`)
// - Lista de Espera: gerenciar status, chamar no WhatsApp, converter em paciente e exportar CSV.
// - Configurações: perfil da médica, CRM, trava obrigatória de `agenda_aberta`
//   (só libera ativar quando `crm_numero` estiver preenchido, com explicação clara),
//   `modo_confirmacao`, modelos de mensagem WhatsApp/E-mail, política de cancelamento,
//   gestão de usuária `secretaria`, consentimentos LGPD e trilha de auditoria.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  UserPlus,
  MessageCircle,
  Save,
  Lock,
  CheckCircle2,
  ShieldCheck,
  Plus,
  Smartphone,
  QrCode,
  Trash2,
  KeyRound,
} from 'lucide-react';
import { PanelLayout } from '../../components/panel/PanelLayout';
import {
  Badge,
  Button,
  EmptyState,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '../../components/ui/primitives';
import { useRouter } from '../../lib/router';
import { authApi, clinicApi, resetLocalDemoDb } from '../../lib/clinicApi';
import { formatInClinicTz } from '../../lib/timezone';
import { whatsAppAdapter } from '../../lib/messaging';
import type { ConfirmationMode, WaitlistEntry } from '../../types/domain';

// ----------------------------------------------------------------------------
// PÁGINA LISTA DE ESPERA
// ----------------------------------------------------------------------------
export const WaitlistPage: React.FC = () => {
  const { toast } = useToast();
  const { navigate } = useRouter();
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = useState<string>('todos');

  const { data: waitlist = [] } = useQuery({
    queryKey: ['panel-waitlist'],
    queryFn: () => clinicApi.listWaitlist(),
  });

  const visible = waitlist.filter(
    (w) => filterStatus === 'todos' || w.status === filterStatus
  );

  const exportCsv = () => {
    const header = ['Nome', 'WhatsApp', 'Email', 'O que busca', 'Status', 'Data Inscricao'];
    const rows = waitlist.map((w) => [
      `"${w.full_name.replace(/"/g, '""')}"`,
      `"${w.whatsapp}"`,
      `"${w.email || ''}"`,
      `"${w.seeking_care.replace(/"/g, '""')}"`,
      `"${w.status}"`,
      `"${formatInClinicTz(w.created_at, 'dd/MM/yyyy HH:mm')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lista-de-espera-dra-lais.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Lista de espera exportada em CSV' });
  };

  const handleConvert = async (item: WaitlistEntry) => {
    try {
      const pat = await clinicApi.convertWaitlistToPatient(item.id);
      await queryClient.invalidateQueries({ queryKey: ['panel-waitlist'] });
      await queryClient.invalidateQueries({ queryKey: ['panel-patients'] });
      toast({
        title: `${item.full_name} convertida(o) em paciente`,
        description: 'Abrindo cadastro do paciente...',
      });
      navigate(`/painel/pacientes/${pat.id}`);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao converter',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <PanelLayout
      title="Lista de Espera"
      subtitle="Interessados cadastrados enquanto a agenda pública está em pré-lançamento"
      actions={
        <Button variant="panel-outline" onClick={exportCsv} disabled={waitlist.length === 0}>
          <Download className="h-4 w-4" />
          <span>Exportar CSV</span>
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {['todos', 'aguardando', 'contatado', 'convertido', 'arquivado'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize border ${
              filterStatus === st
                ? 'bg-[#1C1816] text-white dark:bg-gold dark:text-noir border-transparent'
                : 'border-[#D8CCBE] bg-white dark:bg-[#171412] text-[#6B5F55]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="Nenhum registro neste filtro"
          description="As inscrições realizadas em /agendar quando a agenda está fechada aparecem automaticamente aqui."
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-serif text-xl font-medium">{item.full_name}</span>
                  <Badge
                    tone={
                      item.status === 'aguardando'
                        ? 'gold'
                        : item.status === 'convertido'
                          ? 'emerald'
                          : 'neutral'
                    }
                  >
                    {item.status}
                  </Badge>
                </div>
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  {item.whatsapp} {item.email ? `· ${item.email}` : ''} · Inscrito em{' '}
                  {formatInClinicTz(item.created_at, "dd/MM/yyyy 'às' HH:mm")}
                </p>
                <p className="text-xs font-medium mt-1">
                  Busca cuidar: <span className="font-normal">“{item.seeking_care}”</span>
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  aria-label="Status na lista"
                  value={item.status}
                  onChange={async (e) => {
                    await clinicApi.updateWaitlistStatus(
                      item.id,
                      e.target.value as WaitlistEntry['status']
                    );
                    queryClient.invalidateQueries({ queryKey: ['panel-waitlist'] });
                  }}
                  className="rounded-xl border border-[#D8CCBE] dark:border-gold/25 bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-xs font-medium"
                >
                  <option value="aguardando">Aguardando</option>
                  <option value="contatado">Contatado</option>
                  <option value="convertido">Convertido</option>
                  <option value="arquivado">Arquivado</option>
                </select>

                <a
                  href={whatsAppAdapter.buildDirectLink(
                    item.whatsapp,
                    `Olá, ${item.full_name.split(' ')[0]}! Aqui é da equipe da Dra. Laís Jokácia. Vimos seu cadastro prioritário na lista de espera e gostaríamos de alinhar seu agendamento!`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button size="sm" variant="panel-outline" type="button">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </Button>
                </a>

                {item.status !== 'convertido' && (
                  <Button size="sm" onClick={() => handleConvert(item)}>
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Converter em Paciente</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </PanelLayout>
  );
};

// ----------------------------------------------------------------------------
// PÁGINA DE CONFIGURAÇÕES (`/painel/configuracoes`) — EXCLUSIVO `admin`
// ----------------------------------------------------------------------------
export const SettingsPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  const { data: messageTemplates = [] } = useQuery({
    queryKey: ['panel-msg-templates'],
    queryFn: () => clinicApi.listMessageTemplates(),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['panel-staff'],
    queryFn: () => clinicApi.listStaffAccounts(),
  });

  const { data: auditLog = [] } = useQuery({
    queryKey: ['panel-audit-log'],
    queryFn: () => clinicApi.listAuditLog(),
  });

  const [doctorName, setDoctorName] = useState('');
  const [doctorTitle, setDoctorTitle] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [crmUf, setCrmUf] = useState('MS');
  const [crmNumero, setCrmNumero] = useState('');
  const [agendaAberta, setAgendaAberta] = useState(false);
  const [modoConfirmacao, setModoConfirmacao] = useState<ConfirmationMode>('aprovacao');
  const [cancellationPolicyText, setCancellationPolicyText] = useState('');
  const [consentText, setConsentText] = useState('');

  const [secName, setSecName] = useState('');
  const [secEmail, setSecEmail] = useState('');

  useEffect(() => {
    if (settings) {
      setDoctorName(settings.doctor_name);
      setDoctorTitle(settings.doctor_title);
      setClinicAddress(settings.clinic_address);
      setWhatsappNumber(settings.whatsapp_number);
      setContactEmail(settings.contact_email);
      setCrmUf(settings.crm_uf || 'MS');
      setCrmNumero(settings.crm_numero || '');
      setAgendaAberta(settings.agenda_aberta);
      setModoConfirmacao(settings.modo_confirmacao);
      setCancellationPolicyText(settings.cancellation_policy_text);
      setConsentText(settings.consent_text);
    }
  }, [settings]);

  const hasValidCrm = crmNumero.trim().length > 0;

  const handleToggleAgendaAberta = (next: boolean) => {
    if (next && !hasValidCrm) {
      toast({
        variant: 'error',
        title: 'Número do CRM obrigatório',
        description:
          'Preencha o campo Número do CRM-MS antes de abrir a agenda pública de consultas.',
      });
      return;
    }
    setAgendaAberta(next);
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await clinicApi.updateSettings({
        doctor_name: doctorName,
        doctor_title: doctorTitle,
        clinic_address: clinicAddress,
        whatsapp_number: whatsappNumber,
        contact_email: contactEmail,
        crm_uf: crmUf.toUpperCase(),
        crm_numero: crmNumero.trim() || null,
        agenda_aberta: hasValidCrm ? agendaAberta : false,
        modo_confirmacao: modoConfirmacao,
        cancellation_policy_text: cancellationPolicyText,
        consent_text: consentText,
      });
      await queryClient.invalidateQueries({ queryKey: ['clinic-settings'] });
      await queryClient.invalidateQueries({ queryKey: ['public-availability-bundle'] });
      toast({
        title: 'Configurações salvas com sucesso',
        description:
          hasValidCrm && agendaAberta
            ? 'Agenda pública aberta em /agendar!'
            : 'Modo Lista de Espera ativo em /agendar.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível salvar',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleCreateSecretary = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await clinicApi.createSecretaryAccount({ full_name: secName, email: secEmail });
      setSecName('');
      setSecEmail('');
      await queryClient.invalidateQueries({ queryKey: ['panel-staff'] });
      toast({
        title: 'Acesso de secretária criado',
        description: 'Perfil configurado com bloqueio automático a qualquer dado clínico.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao criar conta',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <PanelLayout
      title="Configurações da Clínica"
      subtitle="Modo de lançamento (CRM & abertura da agenda), mensagens, equipe e auditoria LGPD"
    >
      <Tabs defaultValue="lancamento" className="space-y-6">
        <TabsList>
          <TabsTrigger value="lancamento">1. Lançamento, CRM & Perfil</TabsTrigger>
          <TabsTrigger value="mensagens">2. Modelos de Mensagem</TabsTrigger>
          <TabsTrigger value="equipe">3. Usuários (Secretaria) & 2FA</TabsTrigger>
          <TabsTrigger value="auditoria">4. Consentimentos & Auditoria LGPD</TabsTrigger>
        </TabsList>

        {/* ABA 1: MODO DE LANÇAMENTO, CRM E PERFIL */}
        <TabsContent value="lancamento">
          <form
            onSubmit={handleSaveGeneral}
            className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 sm:p-6 space-y-6"
          >
            {/* Card Destaque: Modo de Lançamento & CRM */}
            <div className="rounded-2xl border-2 border-[#D4B98A] bg-[#FBF6EC] dark:bg-[#1E1913] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={agendaAberta && hasValidCrm ? 'emerald' : 'gold'}>
                      {agendaAberta && hasValidCrm
                        ? 'Agenda Pública Aberta'
                        : 'Pré-lançamento (Lista de Espera)'}
                    </Badge>
                  </div>
                  <h2 className="mt-1.5 font-serif text-2xl font-medium">
                    Abertura da Agenda Pública (`agenda_aberta`)
                  </h2>
                  <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F] max-w-xl">
                    Quando desativada, a página <code>/agendar</code> oculta horários e exibe
                    exclusivamente a Lista de Espera. Para liberar marcações, informe primeiro o
                    número oficial do CRM.
                  </p>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center">
                  <Switch
                    id="toggle-agenda-aberta"
                    checked={agendaAberta && hasValidCrm}
                    onCheckedChange={handleToggleAgendaAberta}
                    ariaLabel="Ativar agenda aberta"
                  />
                  <span className="text-sm font-semibold">
                    {agendaAberta && hasValidCrm ? 'Agenda Aberta' : 'Agenda Fechada'}
                  </span>
                </div>
              </div>

              {!hasValidCrm && (
                <div className="flex items-center gap-2 rounded-xl border border-[#D9B6AA] bg-[#E9CFC6]/45 px-3.5 py-2.5 text-xs text-[#6F3A30] dark:text-rose-200">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Bloqueio de segurança ativo:</strong> preencha o número do CRM abaixo
                    para habilitar o interruptor de abertura da agenda pública.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 text-xs">
                <div>
                  <label className="block font-semibold mb-1">UF do CRM</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={crmUf}
                    onChange={(e) => setCrmUf(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-[#D8CCBE] bg-white dark:bg-[#141210] px-3 py-2 text-sm uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="crm-numero-input" className="block font-semibold mb-1">
                    Número do CRM (aparece no rodapé público e nos e-mails)
                  </label>
                  <input
                    id="crm-numero-input"
                    type="text"
                    value={crmNumero}
                    onChange={(e) => {
                      setCrmNumero(e.target.value);
                      if (!e.target.value.trim()) setAgendaAberta(false);
                    }}
                    placeholder="Deixe em branco enquanto estiver em emissão (ex.: 14820)"
                    className="w-full rounded-xl border border-[#D8CCBE] bg-white dark:bg-[#141210] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Modo de Confirmação & Perfil */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Modo de confirmação no /agendar</label>
                <select
                  value={modoConfirmacao}
                  onChange={(e) => setModoConfirmacao(e.target.value as ConfirmationMode)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                >
                  <option value="aprovacao">
                    Com aprovação da médica (padrão — paciente envia solicitação)
                  </option>
                  <option value="confirmacao_automatica">
                    Confirmação imediata automática
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">WhatsApp oficial (com DDI 55 + DDD)</label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Nome profissional</label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Atuação (sem termos vedados)</label>
                <input
                  type="text"
                  value={doctorTitle}
                  onChange={(e) => setDoctorTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">E-mail de contato & LGPD</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Referência de endereço em Dourados-MS</label>
                <input
                  type="text"
                  value={clinicAddress}
                  onChange={(e) => setClinicAddress(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Texto da Política de Cancelamento</label>
                <textarea
                  rows={2}
                  value={cancellationPolicyText}
                  onChange={(e) => setCancellationPolicyText(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Texto do Termo de Consentimento LGPD exibido no agendamento
                </label>
                <textarea
                  rows={2}
                  value={consentText}
                  onChange={(e) => setConsentText(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  resetLocalDemoDb();
                  queryClient.invalidateQueries();
                  toast({ title: 'Dados de demonstração restaurados ao estado inicial' });
                }}
              >
                Restaurar seed de demonstração
              </Button>
              <Button type="submit" size="lg">
                <Save className="h-4 w-4" />
                <span>Salvar Configurações</span>
              </Button>
            </div>
          </form>
        </TabsContent>

        {/* ABA 2: MODELOS DE MENSAGEM EDITÁVEIS (SEM DADOS CLÍNICOS) */}
        <TabsContent value="mensagens" className="space-y-4">
          <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-medium">
                Modelos de Mensagem (WhatsApp & E-mail)
              </h2>
              <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                Por segurança e LGPD, use apenas variáveis administrativas:{' '}
                <code>{'{{nome}}'}</code>, <code>{'{{data}}'}</code>, <code>{'{{hora}}'}</code>,{' '}
                <code>{'{{modalidade}}'}</code>, <code>{'{{link_gerenciar}}'}</code> e{' '}
                <code>{'{{link_video}}'}</code>.
              </p>
            </div>

            <div className="space-y-4">
              {messageTemplates.map((tpl) => (
                <MessageTemplateEditorCard key={tpl.id} template={tpl} />
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ABA 3: EQUIPE (SECRETARIA) & SEGURANÇA 2FA */}
        <TabsContent value="equipe" className="space-y-6">
          <TwoFactorAndPasswordManager />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateSecretary}
              className="lg:col-span-5 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-4 self-start text-xs"
            >
              <h2 className="font-serif text-xl font-medium">Adicionar Conta de Secretária</h2>
              <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                A secretária gerencia agenda, lista de espera e cadastro administrativo, mas o banco
                de dados bloqueia totalmente qualquer leitura de prontuário ou exames.
              </p>
              <div>
                <label className="block font-semibold mb-1">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="Ex.: Carla Recepção"
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">E-mail de acesso *</label>
                <input
                  type="email"
                  required
                  value={secEmail}
                  onChange={(e) => setSecEmail(e.target.value)}
                  placeholder="recepcao2@dralaisjokacia.com.br"
                  className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                <span>Criar Acesso de Secretária</span>
              </Button>
            </form>

            <div className="lg:col-span-7 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3">
              <h2 className="font-serif text-xl font-medium">Contas da Equipe & Status 2FA</h2>
              {staff.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{acc.full_name}</span>
                      <Badge tone={acc.role === 'admin' ? 'gold' : 'rose'}>{acc.role}</Badge>
                      {acc.role === 'admin' && (
                        <Badge tone="emerald">
                          <ShieldCheck className="h-3 w-3" />
                          2FA Obrigatório Ativo
                        </Badge>
                      )}
                    </div>
                    <p className="text-[#6B5F55] mt-0.5">{acc.email}</p>
                  </div>

                  {acc.role === 'secretaria' && (
                    <Switch
                      checked={acc.is_active}
                      onCheckedChange={async (val) => {
                        await clinicApi.toggleStaffAccount(acc.id, val);
                        queryClient.invalidateQueries({ queryKey: ['panel-staff'] });
                      }}
                      ariaLabel={`Ativar conta ${acc.full_name}`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ABA 4: TRILHA IMUTÁVEL DE AUDITORIA LGPD */}
        <TabsContent value="auditoria">
          <div className="rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl font-medium">
                  Registro Imutável de Auditoria (`audit_log`)
                </h2>
                <p className="text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
                  Registra quem visualizou ou editou prontuários, baixou anexos, alterou
                  configurações ou executou solicitações LGPD.
                </p>
              </div>
              <Badge tone="emerald">
                <CheckCircle2 className="h-3 w-3" />
                Ativo
              </Badge>
            </div>

            <div className="max-h-[420px] overflow-y-auto space-y-2 text-xs">
              {auditLog.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5"
                >
                  <div>
                    <span className="font-semibold">{log.actor_name}</span>{' '}
                    <Badge tone="neutral">{log.action}</Badge>{' '}
                    <span className="text-[#6B5F55]">em {log.resource_type}</span>
                  </div>
                  <span className="text-[11px] text-[#6B5F55]">
                    {formatInClinicTz(log.created_at, 'dd/MM/yyyy HH:mm:ss')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </PanelLayout>
  );
};

const MessageTemplateEditorCard: React.FC<{
  template: { id: string; name: string; subject: string | null; body: string };
}> = ({ template }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState(template.subject || '');
  const [body, setBody] = useState(template.body);

  return (
    <div className="rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] p-4 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-serif text-lg font-medium">{template.name}</span>
        <Button
          size="sm"
          variant="panel-outline"
          onClick={async () => {
            await clinicApi.updateMessageTemplate(template.id, body, subject || null);
            await queryClient.invalidateQueries({ queryKey: ['panel-msg-templates'] });
            toast({ title: `Modelo "${template.name}" atualizado` });
          }}
        >
          <Save className="h-3.5 w-3.5" />
          <span>Salvar Modelo</span>
        </Button>
      </div>
      <input
        type="text"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Assunto do e-mail"
        className="w-full rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-3 py-1.5"
      />
      <textarea
        rows={2}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="w-full rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#191613] px-3 py-2"
      />
    </div>
  );
};

// ----------------------------------------------------------------------------
// GERENCIADOR DE CHAVES 2FA (ADICIONAR CELULAR DA DRA. LAÍS) & ALTERAÇÃO DE SENHA
// ----------------------------------------------------------------------------
const TwoFactorAndPasswordManager: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: factors = [] } = useQuery({
    queryKey: ['panel-mfa-factors'],
    queryFn: () => authApi.listMfaFactors(),
  });

  const [deviceLabel, setDeviceLabel] = useState('Celular Dra. Laís');
  const [pendingEnroll, setPendingEnroll] = useState<{
    factorId: string;
    qrCodeSvg: string;
    secret: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [busy2fa, setBusy2fa] = useState(false);

  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [busyPwd, setBusyPwd] = useState(false);

  const handleGenerateNewKey = async () => {
    setBusy2fa(true);
    try {
      const res = await authApi.enrollAdditionalMfaDevice(deviceLabel);
      setPendingEnroll(res);
      setVerifyCode('');
      toast({
        title: 'Nova chave 2FA gerada!',
        description: 'Escaneie o QR Code no celular da Dra. Laís e confirme os 6 dígitos.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao gerar chave 2FA',
        description: err instanceof Error ? err.message : '',
      });
    } finally {
      setBusy2fa(false);
    }
  };

  const handleConfirmNewDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEnroll) return;
    setBusy2fa(true);
    try {
      await authApi.confirmAdditionalMfaDevice(pendingEnroll.factorId, verifyCode);
      setPendingEnroll(null);
      setVerifyCode('');
      await queryClient.invalidateQueries({ queryKey: ['panel-mfa-factors'] });
      toast({
        title: 'Celular cadastrado com sucesso!',
        description: 'O novo dispositivo já está habilitado para entrar no painel.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Código inválido',
        description: err instanceof Error ? err.message : '',
      });
    } finally {
      setBusy2fa(false);
    }
  };

  const handleRemoveDevice = async (factorId: string) => {
    try {
      await authApi.removeMfaDevice(factorId);
      await queryClient.invalidateQueries({ queryKey: ['panel-mfa-factors'] });
      toast({ title: 'Dispositivo 2FA removido' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Não foi possível remover',
        description: err instanceof Error ? err.message : '',
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.trim().length < 6) {
      toast({ variant: 'error', title: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPwd !== confirmPwd) {
      toast({ variant: 'error', title: 'As senhas digitadas não coincidem.' });
      return;
    }
    setBusyPwd(true);
    try {
      await authApi.updateStaffPassword(newPwd);
      setNewPwd('');
      setConfirmPwd('');
      toast({ title: 'Senha da conta atualizada com sucesso!' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao atualizar senha',
        description: err instanceof Error ? err.message : '',
      });
    } finally {
      setBusyPwd(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Cadastrar Novo Celular / Chave 2FA */}
      <div className="lg:col-span-7 rounded-2xl border-2 border-[#D4B98A] bg-white dark:bg-[#171412] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#A88B5A]" />
              <h2 className="font-serif text-xl font-medium">
                Dispositivos 2FA (Cadastrar Celular da Dra. Laís)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
              Gere um novo QR Code / Chave 2FA para cadastrar no Google Authenticator ou Authy do
              celular da Dra. Laís. Você pode manter seu dispositivo e o dela ativos ao mesmo tempo
              ou remover o seu depois que o dela estiver confirmado.
            </p>
          </div>
          <Badge tone="emerald">
            <ShieldCheck className="h-3 w-3" />
            {factors.filter((f) => f.status === 'verified').length} ativo(s)
          </Badge>
        </div>

        {/* Lista de dispositivos 2FA atuais */}
        <div className="space-y-2">
          {factors.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE0D3] dark:border-gold/15 bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2.5 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{f.friendly_name}</span>
                  <Badge tone={f.status === 'verified' ? 'emerald' : 'amber'}>
                    {f.status === 'verified' ? 'Verificado' : 'Pendente'}
                  </Badge>
                </div>
                <p className="text-[11px] text-[#6B5F55]">
                  Criado em {formatInClinicTz(f.created_at, 'dd/MM/yyyy HH:mm')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleRemoveDevice(f.id)}
                title="Remover dispositivo autenticador"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#9E3B3B] hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remover</span>
              </button>
            </div>
          ))}
        </div>

        {/* Gerar nova chave / QR Code */}
        {!pendingEnroll ? (
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#EFE6DA] dark:border-white/10">
            <input
              type="text"
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder="Nome do aparelho (ex.: iPhone Dra. Laís)"
              className="flex-1 rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3.5 py-2 text-xs"
            />
            <Button type="button" onClick={handleGenerateNewKey} disabled={busy2fa}>
              <QrCode className="h-4 w-4" />
              <span>{busy2fa ? 'Gerando...' : 'Gerar Nova Chave 2FA'}</span>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={handleConfirmNewDevice}
            className="rounded-2xl border border-[#D4B98A] bg-[#FBF6EC] dark:bg-[#1E1913] p-4 space-y-3 text-xs"
          >
            <p className="font-semibold text-sm">
              Escaneie no aplicativo autenticador do celular da Dra. Laís:
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              {pendingEnroll.qrCodeSvg && (
                <div className="rounded-xl bg-white p-2.5 border border-[#E5DACB] shrink-0">
                  <img
                    src={pendingEnroll.qrCodeSvg}
                    alt="Novo QR Code 2FA"
                    className="h-36 w-36 object-contain"
                  />
                </div>
              )}
              <div className="space-y-2 flex-1 w-full">
                <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
                  Ou digite manualmente esta chave secreta no app autenticador:
                </p>
                <div className="rounded-lg border border-[#D8CCBE] bg-white dark:bg-[#141210] px-3 py-2 font-mono text-xs font-bold break-all select-all">
                  {pendingEnroll.secret}
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Código de 6 dígitos gerado no celular dela *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full rounded-xl border border-[#D8CCBE] bg-white dark:bg-[#141210] px-3 py-2 font-mono text-base tracking-widest"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="panel-outline"
                onClick={() => setPendingEnroll(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={busy2fa}>
                Confirmar e Ativar Celular
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Alterar Senha Direto no Painel */}
      <form
        onSubmit={handleChangePassword}
        className="lg:col-span-5 rounded-2xl border border-[#E5DACB] dark:border-gold/20 bg-white dark:bg-[#171412] p-5 space-y-3.5 self-start text-xs"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#A88B5A]" />
          <h2 className="font-serif text-xl font-medium">Alterar Senha de Acesso</h2>
        </div>
        <p className="text-[#6B5F55] dark:text-[#B8AE9F]">
          Troque a senha atual a qualquer momento (ou use “Esqueci minha senha” na tela de login
          para redefinir por e-mail).
        </p>
        <div>
          <label className="block font-semibold mb-1">Nova senha *</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="Mínimo de 6 caracteres"
            className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Confirmar nova senha *</label>
          <input
            type="password"
            required
            minLength={6}
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            className="w-full rounded-xl border border-[#D8CCBE] bg-[#FAF6F0] dark:bg-[#13110F] px-3 py-2 text-sm"
          />
        </div>
        <Button type="submit" className="w-full" disabled={busyPwd}>
          <Save className="h-4 w-4" />
          <span>{busyPwd ? 'Atualizando...' : 'Atualizar Senha'}</span>
        </Button>
      </form>
    </div>
  );
};
