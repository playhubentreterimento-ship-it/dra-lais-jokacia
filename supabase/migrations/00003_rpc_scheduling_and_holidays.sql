-- ============================================================================
-- Migration 00003: Funções RPC Transacionais, Cálculo de Slots e Feriados
-- Todas as operações de horário usam explicitamente 'America/Campo_Grande'.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ALGORITMO DE PÁSCOA (MEEUS / JONES / BUTCHER) & FERIADOS NACIONAIS DO ANO
-- Gera Carnaval, Sexta-feira Santa, Corpus Christi e todos os nacionais do ano.
-- Nenhuma data estadual/municipal fixa fica no código.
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

-- ----------------------------------------------------------------------------
-- 2. RATE LIMITING PÚBLICO (AGENDAMENTO E LISTA DE ESPERA)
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
-- 3. CÁLCULO DE HORÁRIOS DISPONÍVEIS NO SERVIDOR (America/Campo_Grande)
-- Considera: semana padrão, exceções (bloqueios, férias, horários extras),
-- feriados e políticas por feriado, consultas ativas, reservas temporárias de
-- 10 min, buffer entre consultas, antecedência mínima, horizonte máximo e limite diário.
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

  -- Limpa reservas temporárias expiradas
  DELETE FROM public.slot_holds WHERE expires_at <= NOW();

  -- Determina duração pelo tipo de atendimento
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
    -- Verifica bloqueio de dia inteiro (férias, congresso, folga)
    IF NOT EXISTS (
      SELECT 1
      FROM public.availability_exceptions ae
      WHERE ae.kind = 'bloqueio'
        AND ae.full_day = TRUE
        AND v_day BETWEEN ae.start_date AND ae.end_date
    ) THEN
      -- Conta limite diário de consultas ativas no fuso da clínica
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
            -- Caso 1: Feriado com horário especial substitui a grade padrão do dia
            SELECT
              v_holiday.special_start_time AS st,
              v_holiday.special_end_time AS et,
              COALESCE(v_holiday.special_modality, 'ambos'::public.consult_modality) AS mod
            WHERE v_has_holiday AND v_holiday.policy = 'especial'
            UNION ALL
            -- Caso 2: Dia comum ou feriado com atendimento normal -> usa semana padrão
            SELECT ar.start_time AS st, ar.end_time AS et, ar.modality AS mod
            FROM public.availability_rules ar
            WHERE (NOT v_has_holiday OR v_holiday.policy = 'normal')
              AND ar.day_of_week = v_dow
              AND ar.is_active = TRUE
            UNION ALL
            -- Horários extras abertos manualmente para o dia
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
                  -- Sem bloqueio parcial de horário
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
                  -- Sem consulta ativa sobreposta (incluindo buffer pós-consulta)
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
                  -- Sem reserva temporária ativa de outro visitante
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
-- 4. RESERVA TEMPORÁRIA DE 10 MINUTOS (create_slot_hold / release_slot_hold)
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
    RAISE EXCEPTION 'Este horário acabou de ser reservado por outro paciente. Por favor, escolha outro horário disponível.';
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
-- 5. SUBMISSÃO PÚBLICA NA LISTA DE ESPERA (agenda_aberta = false)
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
    RAISE EXCEPTION 'É necessário aceitar o termo de consentimento e privacidade (LGPD) para prosseguir.';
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
-- 6. AGENDAMENTO PÚBLICO TRANSACIONAL (ANTI-DOUBLE-BOOKING NO SERVIDOR)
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
    RAISE EXCEPTION 'O aceite do consentimento LGPD é obrigatório para concluir a solicitação.';
  END IF;

  PERFORM public.enforce_public_rate_limit('public_booking', p_fingerprint, 6, 15);

  -- Lock transacional por horário para serializar concorrência simultânea
  PERFORM pg_advisory_xact_lock(hashtext(p_starts_at::text));

  SELECT * INTO v_settings FROM public.clinic_settings WHERE id = 1;
  IF NOT FOUND OR NOT v_settings.agenda_aberta THEN
    RAISE EXCEPTION 'A agenda pública ainda não está aberta para marcações diretas. Cadastre-se na lista de espera.';
  END IF;

  -- Revalida se o slot continua genuinamente disponível segundo todas as regras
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
    RAISE EXCEPTION 'Este horário não está mais disponível. Por favor, selecione outro horário no calendário.';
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
-- 7. GERENCIAMENTO SEGURO DE CONSULTA PELO PACIENTE (TOKEN OU SESSÃO)
-- Respeita prazo configurável de cancelamento/remarcação e sem expor prontuário.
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
    RAISE EXCEPTION 'Link de consulta inválido ou expirado.';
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
    RAISE EXCEPTION 'Consulta não localizada.';
  END IF;

  IF v_ap.status NOT IN ('solicitada', 'confirmada') THEN
    RAISE EXCEPTION 'Esta consulta não pode mais ser alterada online.';
  END IF;

  IF v_ap.starts_at < NOW() + make_interval(hours => v_settings.cancellation_deadline_hours) THEN
    RAISE EXCEPTION 'O prazo para alteração online (% horas de antecedência) já encerrou. Por favor, fale diretamente pelo WhatsApp.', v_settings.cancellation_deadline_hours;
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
      RAISE EXCEPTION 'Informe o novo horário desejado para remarcar.';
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
      RAISE EXCEPTION 'O novo horário escolhido não está mais disponível.';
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
    RAISE EXCEPTION 'Ação inválida.';
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. CONCLUSÃO DE CONSULTA E REGRA AUTOMÁTICA DE RETORNO + AUDITORIA LGPD
-- Presencial: habilita janela automática de 15 dias (configurável).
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
    RAISE EXCEPTION 'Consulta não encontrada.';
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

-- Auditoria de leitura/edição clínica e direitos LGPD (exportação e anonimização)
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
    RAISE EXCEPTION 'Somente a médica (admin) possui permissão para acessar e auditar prontuário.';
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
    RAISE EXCEPTION 'Somente a médica administradora pode executar anonimização LGPD.';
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
         internal_notes = 'Dados pessoais anonimizados por solicitação formal LGPD.',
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
