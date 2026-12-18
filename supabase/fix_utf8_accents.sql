-- ============================================================================
-- CORREÇÃO DE ACENTUAÇÃO UTF-8 EM TODAS AS TABELAS — DRA. LAÍS JOKÁCIA
-- Rode 1x no SQL Editor do Supabase para corrigir todos os textos com acento.
-- ============================================================================

-- 1. Configurações da clínica
UPDATE public.clinic_settings
SET
  doctor_name = 'Dra. Laís Jokácia',
  doctor_title = 'Médica Clínica Geral',
  city_state = 'Dourados-MS',
  clinic_address = 'Centro Médico · Dourados-MS (endereço completo enviado na confirmação)',
  consent_text = 'Autorizo o tratamento dos meus dados pessoais e de contato pela clínica da Dra. Laís Jokácia exclusivamente para agendamento, comunicação assistencial e organização do meu atendimento médico, nos termos da Política de Privacidade (LGPD - Lei 13.709/2018).',
  cancellation_policy_text = 'Remarcações e cancelamentos podem ser feitos diretamente pelo link da consulta com até 24 horas de antecedência. Após esse prazo, fale com nossa equipe pelo WhatsApp para avaliarmos o encaixe.'
WHERE id = 1;

-- 2. Tipos de atendimento
INSERT INTO public.appointment_types (slug, name, description, modality, is_return, duration_minutes, internal_price_cents, sort_order)
VALUES
  ('primeira_online', 'Consulta Online', 'Atendimento individual por videochamada com escuta detalhada.', 'online', FALSE, 50, NULL, 1),
  ('primeira_presencial', 'Consulta Presencial (Dourados-MS)', 'Atendimento presencial em consultório com anamnese e exame físico.', 'presencial', FALSE, 60, NULL, 2),
  ('avaliar_formato', 'Avaliação de Formato pela Dra. Laís', 'A Dra. Laís analisa seu motivo e orienta se o melhor caminho é online ou presencial.', 'a_definir', FALSE, 50, NULL, 3),
  ('retorno_presencial', 'Retorno Presencial (até 15 dias)', 'Reavaliação vinculada ao atendimento presencial.', 'presencial', TRUE, 30, 0, 4),
  ('retorno_online', 'Retorno Online', 'Reavaliação por videochamada quando indicada pela médica.', 'online', TRUE, 30, 0, 5)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description;

-- 3. Feriados nacionais gerados por algoritmo (recria os automáticos com acentos perfeitos)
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
      (make_date(target_year, 1, 1),  'Confraternização Universal'),
      (easter - INTERVAL '48 days',   'Segunda-feira de Carnaval'),
      (easter - INTERVAL '47 days',   'Carnaval'),
      (easter - INTERVAL '2 days',    'Sexta-feira Santa'),
      (make_date(target_year, 4, 21), 'Tiradentes'),
      (make_date(target_year, 5, 1),  'Dia Mundial do Trabalho'),
      (easter + INTERVAL '60 days',   'Corpus Christi'),
      (make_date(target_year, 9, 7),  'Independência do Brasil'),
      (make_date(target_year, 10, 12),'Nossa Senhora Aparecida'),
      (make_date(target_year, 11, 2), 'Finados'),
      (make_date(target_year, 11, 15),'Proclamação da República'),
      (make_date(target_year, 11, 20),'Dia Nacional de Zumbi e da Consciência Negra'),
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

DELETE FROM public.holidays WHERE source = 'algoritmo';
SELECT public.ensure_national_holidays(EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER);
SELECT public.ensure_national_holidays((EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) + 1);

-- 4. Modelos de Ficha Clínica e Técnica por Caso (UPSERT atualizando nomes, descrições e campos)
INSERT INTO public.clinical_templates (slug, name, case_category, description, is_system_default, schema_fields)
VALUES
  (
    'emagrecimento',
    'Emagrecimento com Saúde',
    'emagrecimento',
    'Investigação metabólica, saciedade, rotina alimentar, sono e barreiras de constância.',
    TRUE,
    '[
      {"id": "peso_meta_conforto", "label": "Peso de conforto relatado (kg)", "type": "number", "required": false},
      {"id": "padrao_fome", "label": "Padrão predominante de fome/saciedade", "type": "select", "options": ["Fome física estruturada", "Beliscos noturnos / cansaço", "Fome emocional / ansiedade", "Baixa saciedade pós-refeição"], "required": true},
      {"id": "tentativas_previas", "label": "Estratégias e tratamentos anteriores", "type": "textarea", "required": false},
      {"id": "barreiras_rotina", "label": "Fatores que dificultam a constância", "type": "multiselect", "options": ["Sono irregular", "Falta de organização semanal", "Turnos longos de trabalho", "Baixa ingestão hídrica", "Sedentarismo", "Compulsão/beliscos"]},
      {"id": "exames_metabolicos", "label": "Marcadores metabólicos relevantes", "type": "textarea", "required": false}
    ]'::jsonb
  ),
  (
    'hormonal_menopausa',
    'Saúde Hormonal e Menopausa',
    'hormonal_menopausa',
    'Rastreio de climatério, menopausa, fogachos, qualidade do sono, humor e saúde óssea/metabólica.',
    TRUE,
    '[
      {"id": "fase_reprodutiva", "label": "Fase atual", "type": "select", "options": ["Ciclos regulares", "Irregularidade menstrual / Perimenopausa", "Menopausa confirmada (>12 meses)", "Pós-menopausa tardia", "Saúde hormonal masculina"], "required": true},
      {"id": "data_ultima_menstruacao", "label": "Data da última menstruação (se aplicável)", "type": "date", "required": false},
      {"id": "sintomas_predominantes", "label": "Sintomas relatados", "type": "multiselect", "options": ["Fogachos / calorões", "Sudorese noturna", "Insônia / despertar precoce", "Oscilação de humor / irritabilidade", "Ressecamento / queda de libido", "Fadiga persistente", "Névoa mental"]},
      {"id": "contraindicacoes_avaliadas", "label": "Rastreio de segurança / antecedentes mamários e vasculares", "type": "textarea", "required": true},
      {"id": "mamografia_preventivo", "label": "Exames preventivos atualizados (anexo/notas)", "type": "attachment", "required": false}
    ]'::jsonb
  ),
  (
    'checkup_exames',
    'Check-up e Interpretação de Exames',
    'checkup_exames',
    'Correlação clínica entre sintomas inespecíficos (cansaço, queda capilar, indisposição) e biomarcadores.',
    TRUE,
    '[
      {"id": "motivo_checkup", "label": "Foco principal do check-up", "type": "select", "options": ["Prevenção anual", "Investigação de cansaço/fadiga", "Queda de cabelo / unhas", "Risco cardiometabólico", "Pré-operatório / rotina"], "required": true},
      {"id": "data_ultimos_exames", "label": "Data da coleta laboratorial analisada", "type": "date", "required": false},
      {"id": "marcadores_atencao", "label": "Eixos laboratoriais em investigação", "type": "multiselect", "options": ["Perfil férrico / Ferritina", "Vitamina D e B12", "Função tireoidiana (TSH/T4L)", "Glicemia / Insulina / HbA1c", "Perfil lipídico", "Função hepática e renal"]},
      {"id": "correlacao_clinica", "label": "Síntese da correlação clínica x exames", "type": "textarea", "required": true}
    ]'::jsonb
  ),
  (
    'medicamentos_suplementos',
    'Revisão de Medicamentos e Suplementos',
    'medicamentos_suplementos',
    'Conciliação medicamentosa, rastreio de depleção nutricional por uso contínuo e organização de horários.',
    TRUE,
    '[
      {"id": "lista_uso_continuo", "label": "Fármacos de uso contínuo (dose e horário atual)", "type": "textarea", "required": true},
      {"id": "suplementos_atuais", "label": "Suplementos/fitoterápicos por conta própria", "type": "textarea", "required": false},
      {"id": "risco_deplecao", "label": "Depleções nutricionais monitoradas", "type": "multiselect", "options": ["Vitamina B12 (ex.: Metformina / IBP)", "Magnésio e Ferro (ex.: Omeprazol)", "Coenzima Q10 (ex.: Estatinas)", "Complexo B / Zinco", "Sem depleção identificada"]},
      {"id": "grade_horarios_proposta", "label": "Organização prática de horários orientada", "type": "textarea", "required": true}
    ]'::jsonb
  ),
  (
    'clinica_geral',
    'Clínica Geral (Padrão)',
    'clinica_geral',
    'Anamnese integral em Clínica Geral com revisão de sistemas, hábitos e plano de cuidado individual.',
    TRUE,
    '[
      {"id": "revisao_sistemas", "label": "Revisão de sistemas complementar", "type": "textarea", "required": false},
      {"id": "exame_fisico_direcionado", "label": "Exame físico / observação clínica", "type": "textarea", "required": false},
      {"id": "hipoteses_diagnosticas", "label": "Hipóteses diagnósticas", "type": "textarea", "required": true}
    ]'::jsonb
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  schema_fields = EXCLUDED.schema_fields;

-- 5. Modelos de mensagem WhatsApp & E-mail
INSERT INTO public.message_templates (slug, name, channel, subject, body)
VALUES
  (
    'confirmacao',
    'Confirmação de Consulta',
    'ambos',
    'Sua consulta com a Dra. Laís Jokácia está confirmada',
    'Olá, {{nome}}! Tudo bem? Sua consulta ({{modalidade}}) com a Dra. Laís Jokácia está confirmada para {{data}} às {{hora}} (horário de Dourados-MS). Você pode visualizar detalhes ou gerenciar pelo link: {{link_gerenciar}}'
  ),
  (
    'lembrete_24h',
    'Lembrete 24h antes',
    'ambos',
    'Lembrete: sua consulta com a Dra. Laís Jokácia é amanhã',
    'Olá, {{nome}}! Passando para lembrar da sua consulta ({{modalidade}}) com a Dra. Laís Jokácia amanhã, {{data}}, às {{hora}} (horário de Campo Grande/Dourados-MS). Caso tenha exames recentes, deixe-os separados. Detalhes: {{link_gerenciar}}'
  ),
  (
    'lembrete_2h',
    'Lembrete 2h antes',
    'ambos',
    'Sua consulta começa em breve — Dra. Laís Jokácia',
    'Olá, {{nome}}! Sua consulta ({{modalidade}}) com a Dra. Laís Jokácia acontece hoje às {{hora}} (fuso MS). Link da sala/detalhes: {{link_video}} · Gerenciar: {{link_gerenciar}}'
  ),
  (
    'remarcacao',
    'Proposta / Aviso de Remarcação',
    'ambos',
    'Ajuste de horário da sua consulta — Dra. Laís Jokácia',
    'Olá, {{nome}}! Precisamos alinhar um novo horário para o seu atendimento com a Dra. Laís Jokácia (anteriormente em {{data}} às {{hora}}). Acesse {{link_gerenciar}} para escolher o melhor horário ou responda por aqui.'
  ),
  (
    'cancelamento',
    'Confirmação de Cancelamento',
    'ambos',
    'Consulta cancelada — Dra. Laís Jokácia',
    'Olá, {{nome}}. Confirmamos o cancelamento da sua consulta agendada para {{data}} às {{hora}}. Quando desejar reagendar, estaremos à disposição em {{link_gerenciar}}.'
  ),
  (
    'retorno',
    'Convite para Agendamento de Retorno',
    'ambos',
    'Retorno disponível — Dra. Laís Jokácia',
    'Olá, {{nome}}! Seu retorno com a Dra. Laís Jokácia está liberado para acompanhamento. Acesse sua área para escolher o melhor dia e horário: {{link_gerenciar}}'
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  body = EXCLUDED.body;

-- 6. Pacientes e lista de espera de demonstração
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
    'Prefere horários no início da tarde.'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Camila Ferreira Mendes',
    'camila.demo@exemplo.com.br',
    '5567998123402',
    '1991-09-22',
    'Campo Grande-MS',
    ARRAY['Emagrecimento', 'Online'],
    'Atendimento online — rotina intensa em escritório.'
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
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  internal_notes = EXCLUDED.internal_notes;

UPDATE public.waitlist
SET seeking_care = 'Saúde hormonal e cansaço persistente'
WHERE whatsapp = '5567999112233';

UPDATE public.waitlist
SET seeking_care = 'Emagrecimento com saúde e revisão de exames'
WHERE whatsapp = '5567999445566';

UPDATE public.waitlist
SET full_name = 'Patrícia Gomes Ribeiro',
    seeking_care = 'Revisão de suplementação e tireoide'
WHERE whatsapp = '5567999778899';

UPDATE public.profiles
SET full_name = 'Dra. Laís Jokácia'
WHERE LOWER(email) = 'dra.laisjokacia@gmail.com';
