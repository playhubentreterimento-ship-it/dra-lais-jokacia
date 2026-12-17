// ============================================================================
// Páginas Legais Obrigatórias (LGPD): /privacidade e /termos
// ============================================================================

import React from 'react';
import { ShieldCheck, FileText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PublicShell } from '../../components/public/PublicShell';
import { clinicApi } from '../../lib/clinicApi';
import { getCrmFooterText } from '../../lib/messaging';

export const PrivacyPolicyPage: React.FC = () => {
  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  return (
    <PublicShell backHref="/agendar" backLabel="Voltar ao agendamento">
      <article className="mx-auto max-w-3xl rounded-3xl border border-gold/20 bg-noir-elevated/90 p-6 sm:p-10 shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-noir px-3.5 py-1 text-[11px] uppercase tracking-[0.2em] text-gold-light">
          <ShieldCheck className="h-3.5 w-3.5 text-gold" />
          <span>LGPD · Lei nº 13.709/2018 · Versão {settings?.privacy_policy_version || '1.0.0'}</span>
        </div>

        <h1 className="mt-4 font-serif text-3xl sm:text-5xl text-ink-light">
          Política de Privacidade e Proteção de Dados
        </h1>
        <p className="mt-2 text-xs uppercase tracking-[0.18em] text-gold/85">
          {settings?.doctor_name || 'Dra. Laís Jokácia'} · {getCrmFooterText(settings)} · Dourados-MS
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink-mutedDark">
          <section>
            <h2 className="font-serif text-xl text-ink-light">1. Finalidade e Minimização de Dados</h2>
            <p className="mt-2">
              Coletamos no fluxo público apenas os dados estritamente necessários para identificar você,
              organizar sua solicitação de consulta ou inscrição na lista de espera e enviar confirmações
              e lembretes (nome, WhatsApp, e-mail, data de nascimento e motivo geral do atendimento).
              Dados clínicos sensíveis são registrados exclusivamente durante o ato médico em prontuário
              protegido.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">2. Sigilo Médico e Controle de Acesso</h2>
            <p className="mt-2">
              As fichas clínicas, evoluções, medidas e anexos de exames são armazenados com controle de
              acesso em nível de banco de dados (Row Level Security), criptografia em trânsito, bucket
              privado com links temporários assinados e trilha de auditoria imutável. A recepção/secretaria
              possui acesso apenas à agenda administrativa, sem qualquer acesso ao prontuário clínico.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">3. Comunicações Seguras</h2>
            <p className="mt-2">
              E-mails transacionais e mensagens de WhatsApp contêm exclusivamente informações de data,
              horário (no fuso de Campo Grande / Dourados-MS), formato da consulta e link seguro de
              gerenciamento — nunca incluímos diagnósticos, receitas ou resultados de exames no corpo de
              mensagens externas.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">4. Direitos do Titular (Art. 18 da LGPD)</h2>
            <p className="mt-2">
              Você pode solicitar confirmação de tratamento, acesso, correção cadastral, exportação de
              dados ou anonimização de dados pessoais não sujeitos ao dever legal de guarda de prontuário
              médico (Resolução CFM nº 1.821/2007 e Lei nº 13.787/2018), entrando em contato pelo canal
              oficial: <span className="text-gold-light">{settings?.contact_email || 'contato@dralaisjokacia.com.br'}</span>.
            </p>
          </section>
        </div>
      </article>
    </PublicShell>
  );
};

export const TermsOfUsePage: React.FC = () => {
  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  return (
    <PublicShell backHref="/agendar" backLabel="Voltar ao agendamento">
      <article className="mx-auto max-w-3xl rounded-3xl border border-gold/20 bg-noir-elevated/90 p-6 sm:p-10 shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-noir px-3.5 py-1 text-[11px] uppercase tracking-[0.2em] text-gold-light">
          <FileText className="h-3.5 w-3.5 text-gold" />
          <span>Termos de Agendamento e Atendimento</span>
        </div>

        <h1 className="mt-4 font-serif text-3xl sm:text-5xl text-ink-light">
          Termos de Uso e Política de Agendamento
        </h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink-mutedDark">
          <section>
            <h2 className="font-serif text-xl text-ink-light">1. Modelo Híbrido (Online e Presencial)</h2>
            <p className="mt-2">
              Os atendimentos da Dra. Laís Jokácia acontecem nas modalidades online (telemedicina por
              videochamada individual) e presencial em Dourados-MS. O formato mais adequado para cada
              quadro clínico é sempre alinhado caso a caso pela médica. Caso durante uma consulta online
              seja identificada necessidade de exame físico presencial, a paciente será orientada com
              transparência.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">2. Confirmação, Remarcação e Cancelamento</h2>
            <p className="mt-2">
              {settings?.cancellation_policy_text ||
                'Remarcações e cancelamentos podem ser realizados online com até 24 horas de antecedência do horário agendado.'}
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">3. Política de Retorno</h2>
            <p className="mt-2">
              Nas consultas presenciais, o paciente conta com janela de retorno em até{' '}
              {settings?.presencial_return_days ?? 15} dias corridos quando necessário para reavaliação
              vinculada ao atendimento. Nas consultas online, a necessidade e disponibilização de retorno
              são avaliadas individualmente pela médica em cada atendimento.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-xl text-ink-light">4. Urgências e Emergências</h2>
            <p className="mt-2">
              Este sistema destina-se exclusivamente a consultas eletivas agendadas. Em caso de sintomas
              agudos graves, urgência ou emergência médica, procure imediatamente o pronto-socorro mais
              próximo ou acione o SAMU (192).
            </p>
          </section>
        </div>
      </article>
    </PublicShell>
  );
};
