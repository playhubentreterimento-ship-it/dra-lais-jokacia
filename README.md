# Sistema de Gestão, Agendamento e Prontuário — Dra. Laís Jokácia

Sistema completo (Landing Page + Agendamento Público `/agendar` + Painel Clínico/Administrativo + Área do Paciente) desenvolvido para a **Dra. Laís Jokácia** — Médica Clínica Geral em **Dourados-MS** (modelo híbrido: consultas online e presenciais, definido caso a caso).

> **AVISO LEGAL E REGULATÓRIO IMPORTANTE (CFM & LGPD):**  
> As regras do **Conselho Federal de Medicina (CFM)** para prontuário eletrônico do paciente, guarda documental, assinatura digital/certificação ICP-Brasil e telemedicina (incluindo a Resolução CFM nº 1.821/2007, Lei nº 13.787/2018 e Resolução CFM nº 2.314/2022), bem como todas as obrigações da **Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018)** para dados pessoais sensíveis de saúde, **devem ser revisadas e validadas com advogado especializado em Direito Médico e Proteção de Dados antes de operar o sistema com pacientes reais em produção.**

---

## Arquitetura & Stack

- **Front-end:** Vite + React + TypeScript + Tailwind CSS + primitivos `shadcn/ui` (Radix UI) + Framer Motion + TanStack Query + React Hook Form + Zod + `date-fns` / `@date-fns/tz` + Recharts.
- **Backend & Banco de Dados:** Supabase (PostgreSQL, Auth com Magic Link/OTP para pacientes e Senha + TOTP 2FA obrigatório para `admin`, Row Level Security em todas as tabelas, Storage privado `clinical-attachments` com URLs assinadas de expiração curta e Edge Function `send-transactional-email`).
- **Fuso Horário Único de Negócio:** `America/Campo_Grande` (UTC-4). Todas as datas são gravadas em UTC (`TIMESTAMPTZ`) e toda lógica de cálculo de horários e exibição usa explicitamente o fuso da clínica, nunca o fuso local do navegador.

---

## Estrutura de Módulos e Rotas

| Rota | Perfil / Tema | Descrição |
| --- | --- | --- |
| `/` | Público (Dark Noir `#0B0A09` + Gold `#D4B98A`) | Landing page integrada ao estado real (`agenda_aberta` e `crm_numero`), com CTAs apontando para `/agendar`. |
| `/agendar` | Público (Dark Noir) | Com `agenda_aberta = false`, exibe exclusivamente a **Lista de Espera**. Com `agenda_aberta = true` (exige `crm_numero`), abre o **Wizard mobile-first em 4 passos** com reserva temporária de 10 minutos, confirmação animada, botão `wa.me` e link de gerenciamento. |
| `/consulta/:token` | Público (Dark Noir) | Gerenciamento seguro da consulta pelo paciente (aceitar sugestão de horário, ver sala de vídeo quando confirmada, remarcar ou cancelar dentro do prazo). |
| `/privacidade` e `/termos` | Público (Dark Noir) | Política de Privacidade (LGPD) e Termos de Uso. |
| `/paciente/entrar` e `/paciente` | Paciente (Link Mágico / OTP sem senha) | Próximas consultas, histórico, agendamento de retorno disponível (15 dias presencial ou liberado pela médica no online), link da videochamada e remarcação/cancelamento dentro do prazo (sem expor prontuário na v1). |
| `/painel/entrar` | Médica (`admin`) & `secretaria` | Login por e-mail e senha com **2FA TOTP obrigatório** para a conta `admin`. |
| `/painel` | Equipe (Creme `#F6EFE6` + Sidebar Noir + Modo Escuro opcional) | Dashboard com solicitações pendentes em destaque, agenda de hoje, próximos retornos, lista de espera e indicadores do mês. |
| `/painel/agenda` | Equipe | Visões Dia, Semana e Mês, feriados sinalizados, drag-and-drop para remarcar, criação manual, link de videochamada e conclusão com regra automática de retorno. |
| `/painel/disponibilidade` | Exclusivo `admin` | Semana padrão por turnos/modalidades, parâmetros e durações, bloqueios/férias/horários extras com mapa mensal, feriados nacionais por algoritmo + locais manuais, e **alerta de conflitos** antes de salvar. |
| `/painel/pacientes` e `/painel/pacientes/:id` | Equipe (dados clínicos exclusivos `admin`) | Busca, etiquetas, observações internas, exportação/anonimização LGPD e (somente `admin`) gráficos de evolução (Peso, IMC, circunferências e exames) e histórico clínico. |
| `/painel/consultas/:id/ficha` e `/painel/modelos-ficha` | Exclusivo `admin` | Ficha clínica e técnica dinâmica por tipo de caso (5 modelos editáveis/duplicáveis), cálculo automático de IMC, upload privado com URL assinada, histórico imutável de versões, inativação justificada e `audit_log`. |
| `/painel/lista-espera` e `/painel/configuracoes` | Equipe / `admin` | Gestão e exportação CSV da lista de espera, trava de CRM + `agenda_aberta`, modo de confirmação, modelos de mensagem, contas de secretaria e auditoria LGPD. |

---

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` e preencha:

```env
VITE_APP_URL=https://dra-laisjokacia.gestaoestronda.com.br
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
VITE_CLINIC_TIMEZONE=America/Campo_Grande
```

Variáveis secretas da Edge Function (`supabase/functions/send-transactional-email`):

```bash
supabase secrets set EMAIL_PROVIDER=resend
supabase secrets set EMAIL_API_KEY=re_xxxxxxxxx
supabase secrets set EMAIL_FROM="Dra. Laís Jokácia <agenda@dralaisjokacia.com.br>"
```

*(Nota: Caso `.env.local` ainda não esteja preenchido em ambiente local de desenvolvimento, o sistema inicializa automaticamente o repositório transacional de demonstração com o mesmo seed, regras de negócio, anti-conflito e bloqueios de RLS para avaliação imediata).*

---

## Passo a Passo de Execução Local e Deploy

### 1. Rodar localmente e executar testes

```bash
npm install
npm run test      # Executa a suíte Vitest (fuso, feriados, anti-double-booking, RLS e E2E)
npm run dev       # Inicia em http://localhost:5178
npm run build     # Valida TypeScript + gera bundle otimizado em dist/
```

### 2. Configurar o Banco Supabase (Produção)

1. Crie um projeto no [Supabase](https://supabase.com) (região `sa-east-1` recomendada).
2. Aplique as migrations em ordem pelo Supabase CLI (`supabase db push`) ou SQL Editor:
   - `supabase/migrations/00001_initial_schema.sql`
   - `supabase/migrations/00002_rls_and_storage.sql`
   - `supabase/migrations/00003_rpc_scheduling_and_holidays.sql`
   - `supabase/seed.sql` (opcional em homologação; mantém `agenda_aberta = false` por padrão).
3. Em **Authentication → Providers**, mantenha **Email** habilitado (com Magic Link/OTP para pacientes) e habilite **MFA (TOTP)** para a conta da Dra. Laís.
4. Crie o usuário da Dra. Laís em **Authentication → Users** e vincule o papel `admin` em `public.user_roles`.
5. Faça o deploy da Edge Function de e-mail transacional:
   ```bash
   supabase functions deploy send-transactional-email
   ```

### 3. Deploy do Front-end (Vercel)

1. Conecte o repositório na Vercel (o arquivo `vercel.json` já inclui o rewrite SPA para `/agendar`, `/painel/*`, `/paciente/*` e `/consulta/*`).
2. Configure `VITE_APP_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_CLINIC_TIMEZONE=America/Campo_Grande` nas Environment Variables da Vercel.
3. Publique. Quando o número oficial do CRM-MS for emitido, acesse `/painel/configuracoes`, preencha `crm_numero` e ative `agenda_aberta`.
