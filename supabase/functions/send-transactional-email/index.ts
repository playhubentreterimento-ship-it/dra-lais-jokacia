// ============================================================================
// Supabase Edge Function: send-transactional-email
// Envio transacional (confirmação, lembretes 24h/2h, remarcação, link mágico de gestão)
// Provedor configurável via variável de ambiente: EMAIL_PROVIDER=resend|postmark|console
// Regra estrita LGPD: NUNCA aceita nem trafega conteúdo clínico no corpo/assunto.
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TransactionalEmailPayload {
  appointmentId?: string;
  patientId?: string;
  to: string;
  patientName: string;
  templateSlug: 'confirmacao' | 'lembrete_24h' | 'lembrete_2h' | 'remarcacao' | 'cancelamento' | 'retorno' | 'solicitacao_recebida';
  dateFormatted: string;
  timeFormatted: string;
  modalityLabel: string;
  manageUrl: string;
  videoUrl?: string;
  crmDisplay?: string;
}

function buildBrandEmailHtml(payload: TransactionalEmailPayload, bodyText: string): string {
  const crmLine = payload.crmDisplay?.trim()
    ? `Dra. Laís Jokácia · Médica Clínica Geral · ${payload.crmDisplay}`
    : 'Dra. Laís Jokácia · Médica Clínica Geral · Dourados-MS';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#0B0A09;font-family:'Manrope',-apple-system,BlinkMacSystemFont,sans-serif;color:#F5EFE6;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0B0A09;padding:36px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px;background-color:#151311;border:1px solid rgba(212,185,138,0.28);border-radius:24px;padding:36px 32px;">
          <tr>
            <td style="border-bottom:1px solid rgba(212,185,138,0.18);padding-bottom:20px;">
              <p style="margin:0;font-size:11px;letter-spacing:0.24em;text-transform:uppercase;color:#D4B98A;">
                DRA. LAÍS JOKÁCIA · CLÍNICA GERAL
              </p>
              <h1 style="margin:10px 0 0;font-family:Georgia,serif;font-weight:500;font-size:26px;color:#F5EFE6;">
                Olá, ${payload.patientName}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0;font-size:15px;line-height:1.7;color:#E6DEC8;">
              <p style="margin:0 0 18px;">${bodyText}</p>
              <div style="background-color:#0B0A09;border:1px solid rgba(212,185,138,0.22);border-radius:16px;padding:18px 20px;margin:20px 0;">
                <p style="margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:0.16em;color:#D4B98A;">Resumo do agendamento</p>
                <p style="margin:4px 0;font-size:14px;color:#F5EFE6;"><strong>Data:</strong> ${payload.dateFormatted}</p>
                <p style="margin:4px 0;font-size:14px;color:#F5EFE6;"><strong>Horário:</strong> ${payload.timeFormatted} (fuso de Campo Grande / Dourados-MS)</p>
                <p style="margin:4px 0;font-size:14px;color:#F5EFE6;"><strong>Formato:</strong> ${payload.modalityLabel}</p>
              </div>
              <p style="margin:24px 0 0;">
                <a href="${payload.manageUrl}" style="display:inline-block;background:linear-gradient(135deg,#C9A96E,#E8D5A8,#C9A96E);color:#0B0A09;text-decoration:none;font-weight:600;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;padding:14px 26px;border-radius:999px;">
                  Gerenciar minha consulta
                </a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid rgba(212,185,138,0.15);padding-top:18px;font-size:12px;color:#B8AE9F;">
              <p style="margin:0 0 4px;">${crmLine}</p>
              <p style="margin:0;color:#8E8375;">Por segurança e privacidade (LGPD), nunca enviamos informações clínicas sensíveis por e-mail.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const payload = (await req.json()) as TransactionalEmailPayload;
    if (!payload.to || !payload.patientName || !payload.manageUrl) {
      return new Response(
        JSON.stringify({ error: 'Destinatário, nome e link de gerenciamento são obrigatórios.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const provider = (Deno.env.get('EMAIL_PROVIDER') || 'resend').toLowerCase();
    const apiKey = Deno.env.get('EMAIL_API_KEY') || '';
    const fromAddress = Deno.env.get('EMAIL_FROM') || 'Dra. Laís Jokácia <agenda@dralaisjokacia.com.br>';

    const subjects: Record<string, string> = {
      solicitacao_recebida: 'Recebemos sua solicitação de consulta — Dra. Laís Jokácia',
      confirmacao: 'Consulta confirmada — Dra. Laís Jokácia',
      lembrete_24h: 'Lembrete: sua consulta é amanhã — Dra. Laís Jokácia',
      lembrete_2h: 'Sua consulta começa em breve — Dra. Laís Jokácia',
      remarcacao: 'Atualização de horário da sua consulta — Dra. Laís Jokácia',
      cancelamento: 'Cancelamento de consulta confirmado — Dra. Laís Jokácia',
      retorno: 'Seu retorno está disponível para agendamento — Dra. Laís Jokácia',
    };

    const subject = subjects[payload.templateSlug] || subjects.confirmacao;
    const bodyCopy =
      payload.templateSlug === 'solicitacao_recebida'
        ? 'Recebemos sua solicitação de consulta com carinho. Nossa equipe e a Dra. Laís confirmarão o horário e formato em breve.'
        : 'Confira abaixo as informações atualizadas do seu atendimento com a Dra. Laís Jokácia.';

    const html = buildBrandEmailHtml(payload, bodyCopy);
    let providerResponse: Record<string, unknown> = { mode: provider };

    if (provider === 'resend' && apiKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [payload.to],
          subject,
          html,
        }),
      });
      providerResponse = await res.json();
    } else if (provider === 'postmark' && apiKey) {
      const res = await fetch('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          'X-Postmark-Server-Token': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: fromAddress,
          To: payload.to,
          Subject: subject,
          HtmlBody: html,
        }),
      });
      providerResponse = await res.json();
    } else {
      providerResponse = {
        simulated: true,
        note: 'Configure EMAIL_PROVIDER e EMAIL_API_KEY nas secrets do Supabase para disparo real.',
      };
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (supabaseUrl && serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey);
      await adminClient.from('notifications_log').insert({
        appointment_id: payload.appointmentId ?? null,
        patient_id: payload.patientId ?? null,
        template_slug: payload.templateSlug,
        channel: 'email',
        recipient: payload.to,
        status: 'enviado',
        provider_response: providerResponse,
      });
    }

    return new Response(JSON.stringify({ ok: true, providerResponse }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao enviar e-mail';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
