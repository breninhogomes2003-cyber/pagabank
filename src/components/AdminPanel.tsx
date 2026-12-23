import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { PagBankLogo } from './PagBankLogo';

type LeadStatus = 'pendente' | 'enviado' | 'concluido';

interface WhatsappLead {
  id: string;
  phoneFormatted: string;
  phoneDigits: string;
  channel: string;
  status: LeadStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const STATUS_LABELS: Record<LeadStatus, string> = {
  pendente: 'Pendente',
  enviado: 'Enviado',
  concluido: 'Concluído',
};

const STATUS_OPTIONS: LeadStatus[] = ['pendente', 'enviado', 'concluido'];

function formatDateTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

function buildWhatsappUrl(digits: string): string {
  const message =
    'Olá! Conforme solicitado na página do PagBank, segue o link para baixar o novo aplicativo e evitar impactos nas suas vendas.';
  return `https://wa.me/55${digits}?text=${encodeURIComponent(message)}`;
}

function normalizeLoginToEmail(login: string): string {
  const trimmed = login.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const slug = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '');
  return slug ? `${slug}@admin.pagbank.local` : '';
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Ative o provedor "E-mail/senha" no Firebase Console em Authentication > Sign-in method.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Login ou senha inválidos. Verifique se o usuário foi criado no Firebase Console.';
    case 'auth/invalid-email':
      return 'Formato de login inválido.';
    case 'auth/unauthorized-domain':
      return 'Adicione o domínio da Vercel em Firebase Console > Authentication > Settings > Authorized domains.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
    default:
      return 'Não foi possível entrar. Verifique seus dados e tente novamente.';
  }
}

export function AdminPanel() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [loginInput, setLoginInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const [leads, setLeads] = useState<WhatsappLead[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | LeadStatus>('todos');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthError('');

      if (!currentUser) {
        setIsAuthorizedAdmin(false);
        setCheckingRole(false);
        setLeads([]);
        setAuthReady(true);
        return;
      }

      if (currentUser.emailVerified && currentUser.email === ADMIN_EMAIL) {
        setIsAuthorizedAdmin(true);
        setCheckingRole(false);
        setAuthReady(true);
        return;
      }

      setCheckingRole(true);
      try {
        const [adminDoc, administradoresDoc] = await Promise.all([
          getDoc(doc(db, 'admins', currentUser.uid)),
          getDoc(doc(db, 'administradores', currentUser.uid)),
        ]);
        setIsAuthorizedAdmin(adminDoc.exists() || administradoresDoc.exists());
      } catch {
        setIsAuthorizedAdmin(false);
      } finally {
        setCheckingRole(false);
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAuthorizedAdmin) {
      setLeads([]);
      setLoadingLeads(false);
      return;
    }

    setLoadingLeads(true);
    setLoadError('');
    const path = 'whatsappLeads';
    const leadsQuery = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      leadsQuery,
      (snapshot) => {
        const items: WhatsappLead[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            phoneFormatted: String(data.phoneFormatted ?? ''),
            phoneDigits: String(data.phoneDigits ?? ''),
            channel: String(data.channel ?? 'whatsapp'),
            status: (['pendente', 'enviado', 'concluido'].includes(data.status)
              ? data.status
              : 'pendente') as LeadStatus,
            createdAt: (data.createdAt as Timestamp | null | undefined) ?? null,
            updatedAt: (data.updatedAt as Timestamp | null | undefined) ?? null,
          };
        });
        setLeads(items);
        setLoadingLeads(false);
      },
      (error) => {
        setLoadingLeads(false);
        setLoadError('Não foi possível carregar os registros. Tente recarregar a página.');
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, user, isAuthorizedAdmin]);

  const counts = useMemo(() => {
    const result = { total: leads.length, pendente: 0, enviado: 0, concluido: 0 };
    for (const lead of leads) {
      result[lead.status] += 1;
    }
    return result;
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const digitsTerm = term.replace(/\D/g, '');
    return leads.filter((lead) => {
      if (statusFilter !== 'todos' && lead.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        lead.phoneFormatted.toLowerCase().includes(term) ||
        (digitsTerm.length > 0 && lead.phoneDigits.includes(digitsTerm))
      );
    });
  }, [leads, searchTerm, statusFilter]);

  const handlePasswordLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = normalizeLoginToEmail(loginInput);
    if (!email || !passwordInput) {
      setAuthError('Preencha o login e a senha.');
      return;
    }

    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithEmailAndPassword(auth, email, passwordInput);
      setPasswordInput('');
    } catch (error) {
      console.error('Password login error:', error);
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google login error:', error);
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      setCopiedUid(false);
    }
  };

  const handleRecheckAccess = async () => {
    if (!user) return;
    setCheckingRole(true);
    try {
      const [adminDoc, administradoresDoc] = await Promise.all([
        getDoc(doc(db, 'admins', user.uid)),
        getDoc(doc(db, 'administradores', user.uid)),
      ]);
      setIsAuthorizedAdmin(adminDoc.exists() || administradoresDoc.exists());
    } catch {
      setIsAuthorizedAdmin(false);
    } finally {
      setCheckingRole(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setLeads([]);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleStatusChange = async (lead: WhatsappLead, nextStatus: LeadStatus) => {
    if (lead.status === nextStatus) return;
    setUpdatingId(lead.id);
    const path = `whatsappLeads/${lead.id}`;
    try {
      await updateDoc(doc(db, 'whatsappLeads', lead.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (leadId: string) => {
    setUpdatingId(leadId);
    const path = `whatsappLeads/${leadId}`;
    try {
      await deleteDoc(doc(db, 'whatsappLeads', leadId));
      setConfirmDeleteId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCopy = async (lead: WhatsappLead) => {
    try {
      await navigator.clipboard.writeText(lead.phoneFormatted);
      setCopiedId(lead.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === lead.id ? null : prev));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['Telefone', 'Digitos', 'Canal', 'Status', 'Data'];
    const rows = filteredLeads.map((lead) => [
      `"${lead.phoneFormatted}"`,
      `"${lead.phoneDigits}"`,
      `"${lead.channel}"`,
      `"${STATUS_LABELS[lead.status]}"`,
      `"${formatDateTime(lead.createdAt)}"`,
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'leads-whatsapp-pagbank.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const goHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (!authReady || checkingRole) {
    return (
      <div className="min-h-screen bg-[#f7f8f9] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-[#45484e] text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-[#1bb99a]" aria-hidden="true" />
          <span>Verificando acesso...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f7f8f9] flex flex-col">
        <header className="w-full h-[72px] bg-white border-b border-[#e7e7e7]">
          <div className="max-w-[1200px] h-full mx-auto px-6 flex items-center justify-between">
            <PagBankLogo />
            <a
              href="/"
              onClick={goHome}
              className="text-sm text-[#6c7075] hover:text-[#2b2e33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Voltar ao site</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-[420px] bg-white border border-[#e3e5e8] rounded-[4px] p-8">
            <div className="w-11 h-11 rounded-full bg-[#e8f7f3] text-[#15a185] flex items-center justify-center mb-5">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="text-[22px] font-semibold text-[#22252a] tracking-[-0.015em] mb-2">
              Painel administrativo
            </h1>
            <p className="text-[14.5px] text-[#6c7075] leading-relaxed mb-6">
              Entre com seu login e senha de administrador para visualizar os números de WhatsApp enviados.
            </p>

            {authError && (
              <div
                role="alert"
                className="mb-4 px-3.5 py-2.5 bg-[#fdf2f2] border border-[#f2c8c8] rounded-[2px] text-[13.5px] leading-snug text-[#b42318]"
              >
                {authError}
              </div>
            )}

            <form onSubmit={(event) => void handlePasswordLogin(event)} noValidate className="space-y-4">
              <div>
                <label htmlFor="admin-login" className="block text-[13.5px] font-medium text-[#34373c] mb-1.5">
                  Login
                </label>
                <input
                  id="admin-login"
                  type="text"
                  autoComplete="username"
                  value={loginInput}
                  onChange={(e) => {
                    setLoginInput(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  disabled={signingIn}
                  placeholder="Digite seu login"
                  className="w-full h-[46px] px-3.5 bg-white border border-[#c4c8cc] rounded-[2px] text-[15px] text-[#22252a] placeholder:text-[#8c9197] focus:outline-none focus:border-[#1bb99a] focus:ring-2 focus:ring-[#1bb99a]/20"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-[13.5px] font-medium text-[#34373c] mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (authError) setAuthError('');
                    }}
                    disabled={signingIn}
                    placeholder="Digite sua senha"
                    className="w-full h-[46px] pl-3.5 pr-11 bg-white border border-[#c4c8cc] rounded-[2px] text-[15px] text-[#22252a] placeholder:text-[#8c9197] focus:outline-none focus:border-[#1bb99a] focus:ring-2 focus:ring-[#1bb99a]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#6c7075] hover:text-[#22252a] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full h-[46px] px-5 bg-[#1bb99a] hover:bg-[#15a185] disabled:opacity-75 text-white text-[15px] font-medium rounded-[2px] transition-colors cursor-pointer inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1bb99a]"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Entrando...</span>
                  </>
                ) : (
                  <span>Entrar</span>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-[12.5px] text-[#8c9197]">
              <span className="flex-1 h-px bg-[#e7e7e7]" />
              <span>ou</span>
              <span className="flex-1 h-px bg-[#e7e7e7]" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={signingIn}
              className="w-full h-[42px] px-4 bg-white border border-[#d0d4d9] hover:bg-[#f7f8f9] disabled:opacity-75 text-[#34373c] text-[14px] font-medium rounded-[2px] transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <span>Entrar com Google</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-[#f7f8f9] flex flex-col">
        <header className="w-full h-[72px] bg-white border-b border-[#e7e7e7]">
          <div className="max-w-[1200px] h-full mx-auto px-6 flex items-center justify-between">
            <PagBankLogo />
            <a
              href="/"
              onClick={goHome}
              className="text-sm text-[#6c7075] hover:text-[#2b2e33] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Voltar ao site</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-[480px] bg-white border border-[#e3e5e8] rounded-[4px] p-8 text-center">
            <div className="w-11 h-11 rounded-full bg-[#fff8d6] text-[#9a6b00] flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="text-[20px] font-semibold text-[#22252a] mb-2">
              Falta só liberar esta conta
            </h1>
            <p className="text-[14.5px] text-[#6c7075] leading-relaxed mb-4">
              Seu login <strong className="text-[#2b2e33]">{user.email}</strong> já está funcionando! Agora adicione o código UID abaixo no Firestore para liberar o painel:
            </p>
            <div className="mb-4 bg-[#f7f8f9] border border-[#e3e5e8] rounded-[2px] p-3 text-left">
              <div className="text-[12px] text-[#6c7075] mb-1">UID desta conta:</div>
              <div className="flex items-center justify-between gap-2">
                <code className="text-[12.5px] text-[#22252a] break-all">{user.uid}</code>
                <button
                  type="button"
                  onClick={() => void handleCopyUid(user.uid)}
                  className="h-[30px] px-2.5 border border-[#d0d4d9] bg-white hover:bg-[#f2f4f6] text-[12px] text-[#34373c] rounded-[2px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedUid ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <ol className="text-left text-[13.5px] text-[#45484e] space-y-1.5 mb-5 list-decimal list-inside">
              <li>Clique no botão abaixo para abrir o banco correto.</li>
              <li>
                Crie/abra a coleção <code className="bg-[#f2f4f6] px-1 rounded">admins</code> e adicione um documento com o <strong>ID do documento</strong> igual ao UID acima (não use ID automático).
              </li>
              <li>
                Coloque um campo <code className="bg-[#f2f4f6] px-1 rounded">ativo</code> = <code className="bg-[#f2f4f6] px-1 rounded">true</code> e salve.
              </li>
            </ol>

            <div className="flex flex-col sm:flex-row items-stretch justify-center gap-2.5 mb-3">
              <a
                href="https://console.firebase.google.com/project/gen-lang-client-0958984705/firestore/databases/ai-studio-pagbank-1006d318-c278-49e8-a155-fa52da90e10c/data"
                target="_blank"
                rel="noopener noreferrer"
                className="h-[42px] px-4 bg-[#1bb99a] hover:bg-[#15a185] text-white text-sm font-medium rounded-[2px] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <span>Abrir banco Firestore</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => void handleRecheckAccess()}
                className="h-[42px] px-4 bg-white border border-[#d0d4d9] hover:bg-[#f2f4f6] text-[#2b2e33] text-sm font-medium rounded-[2px] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Já cadastrei, verificar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="mt-2 text-[13px] text-[#6c7075] hover:text-[#22252a] underline underline-offset-2 cursor-pointer inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sair da conta</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8f9] text-[#2f3237] flex flex-col">
      {/* Admin Header */}
      <header className="w-full h-[72px] bg-white border-b border-[#e7e7e7] shrink-0">
        <div className="max-w-[1200px] h-full mx-auto px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <PagBankLogo />
            <span className="hidden sm:inline text-[#d0d4d9]" aria-hidden="true">
              |
            </span>
            <span className="hidden sm:inline text-[14px] font-medium text-[#45484e] whitespace-nowrap">
              Painel WhatsApp
            </span>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <a
              href="/"
              onClick={goHome}
              className="text-[13.5px] text-[#6c7075] hover:text-[#22252a] transition-colors whitespace-nowrap"
            >
              Ver página
            </a>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="h-[36px] px-3.5 border border-[#d4d8dd] hover:bg-[#f2f4f6] text-[#34373c] text-[13.5px] font-medium rounded-[2px] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8">
        {/* Heading + Export */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[24px] sm:text-[26px] font-semibold text-[#22252a] tracking-[-0.02em]">
              Números recebidos
            </h1>
            <p className="text-[14px] text-[#6c7075] mt-1">
              Conectado como {user.email} · Atualização em tempo real
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLeads.length === 0}
            className="h-[40px] px-4 bg-[#1bb99a] hover:bg-[#15a185] disabled:opacity-50 text-white text-[14px] font-medium rounded-[2px] transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Exportar CSV</span>
          </button>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white border border-[#e3e5e8] rounded-[2px] p-4">
            <div className="text-[12.5px] text-[#6c7075] mb-1">Total recebidos</div>
            <div className="text-[26px] font-semibold text-[#22252a] tabular-nums leading-tight">
              {counts.total}
            </div>
          </div>
          <div className="bg-white border border-[#e3e5e8] rounded-[2px] p-4">
            <div className="text-[12.5px] text-[#6c7075] mb-1">Pendentes</div>
            <div className="text-[26px] font-semibold text-[#9a6b00] tabular-nums leading-tight">
              {counts.pendente}
            </div>
          </div>
          <div className="bg-white border border-[#e3e5e8] rounded-[2px] p-4">
            <div className="text-[12.5px] text-[#6c7075] mb-1">Enviados</div>
            <div className="text-[26px] font-semibold text-[#1570ef] tabular-nums leading-tight">
              {counts.enviado}
            </div>
          </div>
          <div className="bg-white border border-[#e3e5e8] rounded-[2px] p-4">
            <div className="text-[12.5px] text-[#6c7075] mb-1">Concluídos</div>
            <div className="text-[26px] font-semibold text-[#15803d] tabular-nums leading-tight">
              {counts.concluido}
            </div>
          </div>
        </div>

        {/* Filters & Table */}
        <div className="bg-white border border-[#e3e5e8] rounded-[2px]">
          <div className="p-4 border-b border-[#e7e7e7] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative w-full md:max-w-[320px]">
              <Search
                className="w-4 h-4 text-[#8c9197] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por número..."
                aria-label="Buscar por número de WhatsApp"
                className="w-full h-[38px] pl-9 pr-3 border border-[#d0d4d9] rounded-[2px] text-[14px] text-[#22252a] placeholder:text-[#8c9197] focus:outline-none focus:border-[#1bb99a] focus:ring-2 focus:ring-[#1bb99a]/20"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#f2f4f6] rounded-[4px] overflow-x-auto">
              {(['todos', ...STATUS_OPTIONS] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStatusFilter(option)}
                  className={`px-3 py-1.5 text-[13px] font-medium rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === option
                      ? 'bg-white text-[#22252a] shadow-xs'
                      : 'text-[#6c7075] hover:text-[#22252a]'
                  }`}
                >
                  {option === 'todos' ? 'Todos' : STATUS_LABELS[option]}
                </button>
              ))}
            </div>
          </div>

          {loadError && (
            <div role="alert" className="m-4 px-4 py-3 bg-[#fdf2f2] border border-[#f2c8c8] text-[#b42318] text-sm rounded-[2px]">
              {loadError}
            </div>
          )}

          {loadingLeads ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#6c7075] text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-[#1bb99a]" aria-hidden="true" />
              <span>Carregando números enviados...</span>
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <MessageCircle className="w-7 h-7 text-[#b9bec3] mx-auto mb-2.5" aria-hidden="true" />
              <p className="text-[15px] font-medium text-[#34373c]">
                {leads.length === 0
                  ? 'Nenhum número recebido ainda'
                  : 'Nenhum resultado para o filtro atual'}
              </p>
              <p className="text-[13.5px] text-[#6c7075] mt-1">
                {leads.length === 0
                  ? 'Quando alguém enviar o WhatsApp na página principal, ele aparecerá aqui automaticamente.'
                  : 'Tente limpar a busca ou selecionar outro status.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e7e7e7] text-[12.5px] font-medium text-[#6c7075]">
                    <th className="py-3 px-4">WhatsApp</th>
                    <th className="py-3 px-4">Recebido em</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef0f2] text-[14px]">
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[#fafbfc] transition-colors">
                      <td className="py-3.5 px-4 font-medium text-[#22252a] tabular-nums whitespace-nowrap">
                        {lead.phoneFormatted}
                      </td>
                      <td className="py-3.5 px-4 text-[#6c7075] tabular-nums whitespace-nowrap">
                        {formatDateTime(lead.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <label htmlFor={`status-${lead.id}`} className="sr-only">
                          Status de {lead.phoneFormatted}
                        </label>
                        <select
                          id={`status-${lead.id}`}
                          value={lead.status}
                          disabled={updatingId === lead.id}
                          onChange={(e) =>
                            void handleStatusChange(lead, e.target.value as LeadStatus)
                          }
                          className="h-[34px] px-2.5 bg-white border border-[#d0d4d9] rounded-[2px] text-[13px] text-[#2f3237] focus:outline-none focus:border-[#1bb99a] cursor-pointer disabled:opacity-60"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {STATUS_LABELS[opt]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                          <a
                            href={buildWhatsappUrl(lead.phoneDigits)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-[34px] px-3 bg-[#1bb99a] hover:bg-[#15a185] text-white text-[13px] font-medium rounded-[2px] inline-flex items-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Chamar</span>
                            <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                          </a>

                          <button
                            type="button"
                            onClick={() => void handleCopy(lead)}
                            title="Copiar número"
                            className="h-[34px] px-2.5 border border-[#d0d4d9] hover:bg-[#f2f4f6] text-[#45484e] rounded-[2px] inline-flex items-center gap-1 text-[13px] transition-colors cursor-pointer"
                          >
                            {copiedId === lead.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#15803d]" aria-hidden="true" />
                                <span className="text-[#15803d]">Copiado</span>
                              </>
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>

                          {confirmDeleteId === lead.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={updatingId === lead.id}
                                onClick={() => void handleDelete(lead.id)}
                                className="h-[34px] px-2.5 bg-[#c0392b] hover:bg-[#a93226] text-white text-[12.5px] font-medium rounded-[2px] cursor-pointer disabled:opacity-60"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-[34px] px-2.5 border border-[#d0d4d9] hover:bg-[#f2f4f6] text-[#45484e] text-[12.5px] rounded-[2px] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(lead.id)}
                              title="Excluir registro"
                              className="h-[34px] px-2.5 border border-[#d0d4d9] hover:border-[#e6b3b3] hover:bg-[#fdf2f2] text-[#6c7075] hover:text-[#b42318] rounded-[2px] inline-flex items-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
