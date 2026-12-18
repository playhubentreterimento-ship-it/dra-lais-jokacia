// ============================================================================
// Autenticação Staff (`/painel/entrar` — E-mail + Senha + 2FA obrigatório p/ Admin)
// & Área do Paciente (`/paciente/entrar` e `/paciente` — Link Mágico / Código OTP sem senha)
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Calendar,
  Clock,
  Video,
  RotateCcw,
  MessageCircle,
  LogOut,
  ExternalLink,
  KeyRound,
} from 'lucide-react';
import { PublicShell } from '../../components/public/PublicShell';
import { useToast } from '../../components/ui/primitives';
import { Link, useRouter } from '../../lib/router';
import { authApi, clinicApi, getCurrentSessionUser } from '../../lib/clinicApi';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import {
  CLINIC_TIMEZONE_LABEL,
  addCalendarDays,
  formatInClinicTz,
  getClinicDateString,
} from '../../lib/timezone';
import {
  buildClinicWhatsAppLink,
  formatModalityLabel,
  formatStatusLabel,
} from '../../lib/messaging';

// ----------------------------------------------------------------------------
// 1. LOGIN DA MÉDICA E SECRETARIA (`/painel/entrar`) COM 2FA OBRIGATÓRIO PARA ADMIN
// ----------------------------------------------------------------------------
export const StaffLoginPage: React.FC = () => {
  const { navigate, search } = useRouter();
  const { toast } = useToast();

  const [email, setEmail] = useState(
    isSupabaseConfigured ? '' : 'dra.lais@dralaisjokacia.com.br'
  );
  const [password, setPassword] = useState(isSupabaseConfigured ? '' : 'Demo@2026');
  const [step, setStep] = useState<
    'credentials' | 'two_factor' | 'forgot_password' | 'reset_sent' | 'update_password'
  >('credentials');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaQrSvg, setMfaQrSvg] = useState<string | null>(null);
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const isRecoveryRedirect =
      search.includes('reset=1') ||
      (typeof window !== 'undefined' && window.location.hash.includes('type=recovery'));

    if (isRecoveryRedirect) {
      setStep('update_password');
    }

    if (supabase) {
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
          setStep('update_password');
        }
      });
      return () => sub.subscription.unsubscribe();
    }
  }, [search]);

  useEffect(() => {
    if (step === 'update_password') return;
    const existing = getCurrentSessionUser();
    if (existing && (existing.role === 'secretaria' || (existing.role === 'admin' && existing.mfa_verified))) {
      navigate('/painel', { replace: true });
    }
  }, [navigate, step]);

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authApi.requestStaffPasswordReset(email);
      setStep('reset_sent');
      toast({
        title: 'Link de redefinição enviado',
        description: `Verifique a caixa de entrada de ${email}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar redefinição de senha.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateRecoveredPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.trim().length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('A confirmação da senha não confere.');
      return;
    }
    setBusy(true);
    try {
      await authApi.updateStaffPassword(newPassword);
      toast({
        title: 'Nova senha cadastrada com sucesso!',
        description: 'Agora entre com sua nova senha.',
      });
      setPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStep('credentials');
      navigate('/painel/entrar', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a senha.');
    } finally {
      setBusy(false);
    }
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await authApi.signInStaff(email, password);
      if (res.requiresTwoFactor) {
        setMfaQrSvg(res.mfaQrCodeSvg || null);
        setMfaSecret(res.mfaSecret || null);
        setMfaFactorId(res.mfaFactorId);
        setStep('two_factor');
      } else {
        toast({ title: `Bem-vinda, ${res.user.full_name}` });
        navigate('/painel', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const verified = await authApi.verifyAdminTwoFactor(totpCode, mfaFactorId);
      toast({
        title: `Acesso seguro verificado (${verified.full_name})`,
        description: 'Segundo fator (2FA) validado com sucesso.',
      });
      navigate('/painel', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código 2FA inválido.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell backHref="/" backLabel="Voltar ao site">
      <div className="mx-auto max-w-md rounded-[28px] border border-gold/25 bg-noir-elevated/95 p-6 sm:p-9 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/35 bg-gold/10 text-gold-light">
            {step === 'two_factor' ? (
              <ShieldCheck className="h-6 w-6" />
            ) : step === 'forgot_password' || step === 'reset_sent' ? (
              <Mail className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <h1 className="mt-4 font-serif text-3xl text-ink-light">
            {step === 'credentials'
              ? 'Painel Clínico & Gestão'
              : step === 'two_factor'
                ? 'Verificação em Dois Fatores'
                : step === 'update_password'
                  ? 'Cadastrar Nova Senha'
                  : 'Recuperar Senha'}
          </h1>
          <p className="mt-1 text-xs text-ink-mutedDark">
            {step === 'credentials'
              ? 'Acesso exclusivo para a Dra. Laís Jokácia e recepção autorizada.'
              : step === 'two_factor'
                ? 'Para proteção dos dados sensíveis de saúde (LGPD), confirme o código de 6 dígitos do autenticador.'
                : step === 'update_password'
                  ? 'Defina sua nova senha segura para acessar o painel.'
                  : 'Enviaremos um link seguro de redefinição para o seu e-mail.'}
          </p>
        </div>

        {step === 'forgot_password' ? (
          <form onSubmit={handleRequestPasswordReset} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="reset-staff-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                E-mail cadastrado *
              </label>
              <input
                id="reset-staff-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dra.laisjokacia@gmail.com"
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-soft">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <span>{busy ? 'Enviando...' : 'Enviar link de redefinição'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('credentials');
              }}
              className="w-full text-center text-xs text-ink-mutedDark hover:text-gold-light underline"
            >
              Voltar para o login
            </button>
          </form>
        ) : step === 'reset_sent' ? (
          <div className="mt-6 space-y-4 text-center">
            <div className="rounded-2xl border border-gold/30 bg-gold/10 p-5 space-y-2">
              <p className="font-serif text-lg text-gold-light">E-mail de recuperação enviado</p>
              <p className="text-xs leading-relaxed text-ink-light">
                Enviamos um link para <strong>{email}</strong>. Abra seu e-mail (verifique também o
                Spam) e clique no link para cadastrar sua nova senha.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('credentials');
              }}
              className="w-full rounded-full border border-gold/30 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-gold-light hover:bg-gold/10"
            >
              Voltar ao login
            </button>
          </div>
        ) : step === 'update_password' ? (
          <form onSubmit={handleUpdateRecoveredPassword} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="new-staff-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                Nova senha (mínimo 6 caracteres) *
              </label>
              <input
                id="new-staff-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="confirm-staff-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                Confirmar nova senha *
              </label>
              <input
                id="confirm-staff-password"
                type="password"
                required
                minLength={6}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>

            {error && <p className="text-xs text-rose-soft">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <span>{busy ? 'Salvando...' : 'Salvar nova senha'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : step === 'credentials' ? (
          <form onSubmit={handleCredentialsSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="staff-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                E-mail institucional
              </label>
              <input
                id="staff-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="staff-password"
                  className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light"
                >
                  Senha
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('forgot_password');
                  }}
                  className="text-[11px] text-gold/90 hover:text-gold-light underline"
                >
                  Esqueci minha senha
                </button>
              </div>
              <input
                id="staff-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>

            {!isSupabaseConfigured && (
              <div className="rounded-xl border border-gold/15 bg-noir/70 p-3 text-[11px] text-ink-mutedDark space-y-1">
                <p className="font-semibold text-gold-light">Acessos rápidos de demonstração:</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEmail('dra.lais@dralaisjokacia.com.br');
                      setPassword('Demo@2026');
                    }}
                    className="rounded-lg border border-gold/25 px-2.5 py-1 text-gold-light hover:bg-gold/10"
                  >
                    Dra. Laís (Admin + 2FA)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail('recepcao@dralaisjokacia.com.br');
                      setPassword('Demo@2026');
                    }}
                    className="rounded-lg border border-gold/25 px-2.5 py-1 text-ink-light hover:bg-gold/10"
                  >
                    Secretária (Sem prontuário)
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-rose-soft">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <span>{busy ? 'Verificando...' : 'Continuar'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify2fa} className="mt-6 space-y-4">
            {mfaQrSvg && (
              <div className="rounded-2xl border border-gold/25 bg-noir/80 p-4 text-center space-y-2.5">
                <p className="text-xs font-semibold text-gold-light">
                  1º Acesso Admin: Escaneie no Google Authenticator / Authy
                </p>
                <div className="mx-auto inline-block rounded-xl bg-white p-2.5">
                  <img
                    src={mfaQrSvg}
                    alt="QR Code de Autenticação em Dois Fatores"
                    className="h-40 w-40 object-contain"
                  />
                </div>
                {mfaSecret && (
                  <p className="text-[11px] text-ink-mutedDark break-all">
                    Chave manual: <code className="text-gold-light">{mfaSecret}</code>
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="totp-code"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                Código TOTP de 6 dígitos *
              </label>
              <input
                id="totp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full text-center tracking-[0.45em] font-mono text-xl rounded-xl border border-gold/30 bg-noir/90 px-4 py-3.5 text-gold-light focus:border-gold focus:outline-none"
              />
            </div>

            {!isSupabaseConfigured && (
              <p className="text-[11px] text-center text-ink-mutedDark">
                Modo demonstração: digite qualquer código numérico válido de 6 dígitos (ex.:{' '}
                <strong className="text-gold-light">246810</strong>).
              </p>
            )}

            {error && (
              <p role="alert" className="text-xs text-rose-soft text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{busy ? 'Validando 2FA...' : 'Confirmar e Abrir Painel'}</span>
            </button>
          </form>
        )}
      </div>
    </PublicShell>
  );
};

// ----------------------------------------------------------------------------
// 2. LOGIN DO PACIENTE SEM SENHA (`/paciente/entrar` — Link Mágico / Código E-mail)
// ----------------------------------------------------------------------------
export const PatientLoginPage: React.FC = () => {
  const { navigate } = useRouter();
  const { toast } = useToast();

  const [email, setEmail] = useState(
    isSupabaseConfigured ? '' : 'mariana.demo@exemplo.com.br'
  );
  const [otpSent, setOtpSent] = useState(false);
  const [showCodeField, setShowCodeField] = useState(false);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    authApi.syncSupabasePatientSession().then((synced) => {
      if (mounted && synced?.role === 'paciente') {
        navigate('/paciente', { replace: true });
      }
    });
    return () => {
      mounted = false;
    };
  }, [navigate]);

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await authApi.requestPatientMagicOtp(email);
      setOtpSent(true);
      if (res.demoCode) {
        setDemoCode(res.demoCode);
        setCode(res.demoCode);
      }
      toast({
        title: 'Código e link mágico enviados por e-mail',
        description: `Verifique a caixa de entrada de ${res.sentTo}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar código.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authApi.verifyPatientMagicOtp(email, code);
      navigate('/paciente', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell backHref="/" backLabel="Início">
      <div className="mx-auto max-w-md rounded-[28px] border border-gold/25 bg-noir-elevated/95 p-6 sm:p-9 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/35 bg-gold/10 text-gold-light">
            {otpSent ? <KeyRound className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
          </div>
          <h1 className="mt-4 font-serif text-3xl text-ink-light">Área do Paciente</h1>
          <p className="mt-1 text-xs text-ink-mutedDark">
            Acesso simples e seguro sem senha: enviamos um código e link mágico para o seu e-mail.
          </p>
        </div>

        {!otpSent ? (
          <form onSubmit={handleSendLink} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="pat-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
              >
                Seu e-mail de agendamento
              </label>
              <input
                id="pat-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com.br"
                className="w-full rounded-xl border border-gold/20 bg-noir/85 px-4 py-3 text-sm text-ink-light focus:border-gold focus:outline-none"
              />
            </div>

            {!isSupabaseConfigured && (
              <div className="rounded-xl border border-gold/15 bg-noir/70 p-3 text-[11px] text-ink-mutedDark">
                Pacientes demo: <code className="text-gold-light">mariana.demo@exemplo.com.br</code>{' '}
                ou <code className="text-gold-light">camila.demo@exemplo.com.br</code>
              </div>
            )}

            {error && <p className="text-xs text-rose-soft">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
            >
              <span>{busy ? 'Enviando...' : 'Receber link mágico / código'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-gold/30 bg-gold/10 p-5 text-center space-y-2">
              <p className="text-base font-serif text-gold-light">
                Link mágico enviado para o seu e-mail
              </p>
              <p className="text-xs leading-relaxed text-ink-light">
                Enviamos um acesso seguro para <strong>{email}</strong>. Abra sua caixa de entrada
                (ou Spam) e clique em <strong>“Sign in”</strong> para abrir suas consultas com 1
                toque — não precisa de senha.
              </p>
            </div>

            {demoCode || showCodeField ? (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                {demoCode && (
                  <div className="rounded-xl border border-gold/30 bg-gold/10 p-3 text-xs text-center text-gold-light">
                    Código enviado (modo demonstração): <strong>{demoCode}</strong>
                  </div>
                )}
                <div>
                  <label
                    htmlFor="pat-otp"
                    className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-light mb-1.5"
                  >
                    Código numérico recebido por e-mail
                  </label>
                  <input
                    id="pat-otp"
                    type="text"
                    inputMode="numeric"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\s+/g, ''))}
                    placeholder="6 dígitos"
                    className="w-full text-center tracking-[0.35em] font-mono text-xl rounded-xl border border-gold/30 bg-noir/90 px-4 py-3 text-gold-light focus:border-gold focus:outline-none"
                  />
                </div>

                {error && <p className="text-xs text-rose-soft text-center">{error}</p>}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gold-shimmer px-6 py-3 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
                >
                  <span>{busy ? 'Entrando...' : 'Validar código e acessar'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowCodeField(true)}
                className="w-full rounded-full border border-gold/25 py-2.5 text-center text-xs text-gold-light hover:bg-gold/10 transition-colors"
              >
                Recebi um código numérico e prefiro digitar
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setShowCodeField(false);
                setError('');
              }}
              className="w-full text-center text-xs text-ink-mutedDark hover:text-gold-light underline"
            >
              Trocar e-mail ou reenviar link mágico
            </button>
          </div>
        )}
      </div>
    </PublicShell>
  );
};

// ----------------------------------------------------------------------------
// 3. PORTAL DO PACIENTE (`/paciente`)
// Mostra próximas consultas, histórico, retorno disponível, link da videochamada
// e botões de remarcar/cancelar dentro do prazo. Sem exibir conteúdo clínico na v1.
// ----------------------------------------------------------------------------
export const PatientPortalPage: React.FC = () => {
  const { navigate } = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [user, setUser] = useState(() => getCurrentSessionUser());
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let mounted = true;
    authApi
      .syncSupabasePatientSession()
      .then((synced) => {
        if (!mounted) return;
        setUser(synced);
        setCheckingSession(false);
        if (!synced || synced.role !== 'paciente') {
          navigate('/paciente/entrar', { replace: true });
        }
      })
      .catch(() => {
        if (!mounted) return;
        setCheckingSession(false);
        navigate('/paciente/entrar', { replace: true });
      });
    return () => {
      mounted = false;
    };
  }, [navigate]);

  const { data: settings } = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: () => clinicApi.getSettings(),
  });

  const { data: myAppointments = [] } = useQuery({
    queryKey: ['patient-portal-appointments', user?.id],
    queryFn: () => clinicApi.listAppointments(),
    enabled: Boolean(user?.role === 'paciente'),
  });

  const [bookingReturnForId, setBookingReturnForId] = useState<string | null>(null);
  const [chosenReturnSlot, setChosenReturnSlot] = useState<string>('');

  const returnParent = myAppointments.find((a) => a.id === bookingReturnForId) ?? null;
  const today = getClinicDateString();

  const { data: returnSlots = [] } = useQuery({
    queryKey: ['patient-return-slots', returnParent?.id],
    queryFn: () =>
      clinicApi.getAvailableSlots({
        startDate: today,
        endDate: returnParent?.return_window_expires_at
          ? getClinicDateString(returnParent.return_window_expires_at)
          : addCalendarDays(today, 15),
        modality: returnParent!.modality,
        isReturn: true,
        ignoreAgendaAbertaCheck: true,
      }),
    enabled: Boolean(returnParent),
  });

  if (checkingSession) {
    return (
      <PublicShell backHref="/" backLabel="Site">
        <div className="mx-auto max-w-md py-20 text-center text-sm text-gold-light">
          Confirmando seu acesso seguro...
        </div>
      </PublicShell>
    );
  }

  if (!user || user.role !== 'paciente') return null;

  const nowMs = Date.now();
  const upcoming = myAppointments.filter(
    (a) =>
      (a.status === 'solicitada' || a.status === 'confirmada') &&
      new Date(a.ends_at).getTime() >= nowMs
  );
  const history = myAppointments.filter(
    (a) => !upcoming.some((u) => u.id === a.id)
  );

  // Consultas realizadas com direito a retorno disponível e ainda não utilizado
  const eligibleReturns = myAppointments.filter((ap) => {
    if (!ap.return_eligible || ap.status !== 'realizada') return false;
    if (ap.return_window_expires_at && new Date(ap.return_window_expires_at).getTime() < nowMs) {
      return false;
    }
    const alreadyUsed = myAppointments.some(
      (child) =>
        child.parent_appointment_id === ap.id &&
        child.status !== 'cancelada'
    );
    return !alreadyUsed;
  });

  const deadlineHours = settings?.cancellation_deadline_hours ?? 24;

  return (
    <PublicShell
      backHref="/"
      backLabel="Site"
      rightSlot={
        <button
          type="button"
          onClick={async () => {
            await authApi.signOut();
            navigate('/paciente/entrar', { replace: true });
          }}
          className="inline-flex items-center gap-1.5 text-xs text-ink-mutedDark hover:text-rose-soft"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sair</span>
        </button>
      }
    >
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-gold">Área do Paciente</p>
            <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-ink-light">
              Olá, {user.full_name.split(' ')[0]}
            </h1>
          </div>
          <Link
            to="/agendar"
            className="self-start inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-6 py-2.5 text-xs font-semibold uppercase tracking-cta text-noir shadow-gold-glow"
          >
            <span>Nova consulta</span>
          </Link>
        </div>

        {/* Janela de Retorno Disponível */}
        {eligibleReturns.length > 0 && (
          <section className="rounded-3xl border border-gold bg-gold/10 p-6 space-y-4">
            {eligibleReturns.map((parent) => (
              <div key={parent.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-gold-light">
                    <RotateCcw className="h-4 w-4" />
                    <h2 className="font-serif text-2xl">Retorno disponível para agendamento</h2>
                  </div>
                  {parent.return_window_expires_at && (
                    <span className="text-xs text-gold-light">
                      Válido até {formatInClinicTz(parent.return_window_expires_at, 'dd/MM/yyyy')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-mutedDark">
                  Referente à sua consulta ({formatModalityLabel(parent.modality)}) realizada em{' '}
                  {formatInClinicTz(parent.starts_at, 'dd/MM/yyyy')}.
                </p>

                {bookingReturnForId === parent.id ? (
                  <div className="rounded-2xl border border-gold/25 bg-noir/80 p-4 space-y-3">
                    {returnSlots.length === 0 ? (
                      <p className="text-xs text-ink-mutedDark">
                        Fale conosco pelo WhatsApp para encaixarmos o seu retorno dentro do prazo.
                      </p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                          {returnSlots.slice(0, 12).map((s) => (
                            <button
                              key={s.starts_at}
                              type="button"
                              onClick={() => setChosenReturnSlot(s.starts_at)}
                              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                                chosenReturnSlot === s.starts_at
                                  ? 'border-gold bg-brand-gold text-noir font-bold'
                                  : 'border-gold/20 bg-noir-elevated text-ink-light'
                              }`}
                            >
                              {s.local_date.slice(8, 10)}/{s.local_date.slice(5, 7)} · {s.local_time}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={!chosenReturnSlot}
                          onClick={async () => {
                            try {
                              await clinicApi.bookPatientReturn({
                                parentAppointmentId: parent.id,
                                startsAt: chosenReturnSlot,
                              });
                              setBookingReturnForId(null);
                              await queryClient.invalidateQueries({
                                queryKey: ['patient-portal-appointments'],
                              });
                              toast({ title: 'Retorno solicitado com sucesso!' });
                            } catch (err) {
                              toast({
                                variant: 'error',
                                title: 'Erro ao agendar retorno',
                                description: err instanceof Error ? err.message : '',
                              });
                            }
                          }}
                          className="inline-flex rounded-full bg-gold-shimmer px-6 py-2.5 text-xs font-semibold uppercase tracking-cta text-noir disabled:opacity-45"
                        >
                          Confirmar horário do retorno
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBookingReturnForId(parent.id)}
                    className="inline-flex rounded-full bg-gold-shimmer px-6 py-2.5 text-xs font-semibold uppercase tracking-cta text-noir"
                  >
                    Escolher horário do retorno
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Próximas Consultas */}
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-ink-light">Próximas Consultas</h2>
          {upcoming.length === 0 ? (
            <div className="rounded-2xl border border-gold/15 bg-noir-elevated/75 p-6 text-xs text-ink-mutedDark">
              Você não possui consultas futuras agendadas no momento.
            </div>
          ) : (
            upcoming.map((ap) => {
              const withinDeadline =
                new Date(ap.starts_at).getTime() >= nowMs + deadlineHours * 3600 * 1000;

              return (
                <div
                  key={ap.id}
                  className="rounded-3xl border border-gold/25 bg-noir-elevated/95 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs uppercase tracking-[0.18em] text-gold">
                      #{ap.booking_code} {ap.is_return ? '· Retorno' : ''}
                    </span>
                    <span className="rounded-full border border-gold/35 bg-gold/10 px-3 py-0.5 text-xs font-semibold text-gold-light">
                      {formatStatusLabel(ap.status)}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-sm">
                    <p className="flex items-center gap-2 text-ink-light capitalize">
                      <Calendar className="h-4 w-4 text-gold" />
                      {formatInClinicTz(ap.starts_at, "EEEE, dd 'de' MMMM 'de' yyyy")}
                    </p>
                    <p className="flex items-center gap-2 text-ink-light">
                      <Clock className="h-4 w-4 text-gold" />
                      {formatInClinicTz(ap.starts_at, 'HH:mm')} ({CLINIC_TIMEZONE_LABEL})
                    </p>
                    <p className="flex items-center gap-2 text-ink-mutedDark">
                      <Video className="h-4 w-4 text-gold" />
                      {formatModalityLabel(ap.modality)}
                    </p>
                  </div>

                  {ap.video_link && ap.status === 'confirmada' && (
                    <a
                      href={ap.video_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-noir"
                    >
                      <Video className="h-4 w-4" />
                      <span>Entrar na Videochamada</span>
                    </a>
                  )}

                  <div className="border-t border-gold/15 pt-4 flex flex-wrap items-center justify-between gap-3">
                    {withinDeadline ? (
                      <Link
                        to={`/consulta/${ap.manage_token}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-5 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-gold-light hover:bg-gold/10"
                      >
                        <span>Remarcar ou Cancelar</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-mutedDark">
                        <span>
                          Fora do prazo online de {deadlineHours}h — fale conosco pelo WhatsApp:
                        </span>
                        <a
                          href={buildClinicWhatsAppLink(
                            settings?.whatsapp_number || '5567996256393',
                            `Olá! Preciso falar sobre minha consulta #${ap.booking_code}.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-gold-light underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Abrir WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Histórico */}
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-ink-light">Histórico de Atendimentos</h2>
          {history.length === 0 ? (
            <p className="text-xs text-ink-mutedDark">Nenhum atendimento anterior registrado.</p>
          ) : (
            <div className="space-y-2.5">
              {history.map((ap) => (
                <div
                  key={ap.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gold/15 bg-noir-elevated/70 px-5 py-3.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-ink-light">
                      {formatInClinicTz(ap.starts_at, "dd/MM/yyyy 'às' HH:mm")} ·{' '}
                      {formatModalityLabel(ap.modality)}
                    </p>
                    <p className="text-ink-mutedDark">Código #{ap.booking_code}</p>
                  </div>
                  <span className="rounded-full border border-gold/25 px-3 py-0.5 text-gold-light">
                    {formatStatusLabel(ap.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PublicShell>
  );
};
