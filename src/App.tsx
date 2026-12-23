/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Check, AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { PagBankLogo } from './components/PagBankLogo';
import { AdminPanel } from './components/AdminPanel';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  formatBrazilianPhone,
  isValidBrazilianPhone,
  stripPhoneDigits,
} from './lib/phone';

interface BenefitItem {
  title: string;
  description: string;
}

const BENEFITS: BenefitItem[] = [
  {
    title: 'Cartão de crédito grátis:',
    description: 'cashback de 1%, sem anuidade e com limite do tamanho que você quiser',
  },
  {
    title: 'Investimentos:',
    description: 'CDB 130% do CDI com liquidez diária',
  },
  {
    title: 'Antecipação do FGTS:',
    description: 'Saque até 10 anos em 2 minutos com a menor taxa do mercado',
  },
];

type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

function isAdminRoute(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path === '/admin' || path.startsWith('/admin/') || hash === '#/admin' || hash.startsWith('#/admin/');
}

function PublicLandingPage() {
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<SubmitStatus>('idle');
  const [feedback, setFeedback] = useState('');
  const [heroError, setHeroError] = useState(false);
  const [avatarsError, setAvatarsError] = useState(false);
  const [qrError, setQrError] = useState(false);

  const handlePhoneChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatBrazilianPhone(event.target.value);
    setPhone(formatted);
    if (status !== 'idle') {
      setStatus('idle');
      setFeedback('');
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const digits = stripPhoneDigits(phone);
    const formatted = formatBrazilianPhone(digits);

    if (!isValidBrazilianPhone(formatted, digits)) {
      setStatus('error');
      setFeedback('Digite um número de WhatsApp válido com DDD.');
      return;
    }

    setStatus('submitting');
    setFeedback('');

    const path = 'whatsappLeads';
    try {
      await addDoc(collection(db, path), {
        phoneFormatted: formatted,
        phoneDigits: digits,
        channel: 'whatsapp',
        status: 'pendente',
        createdAt: serverTimestamp(),
      });
      setStatus('success');
      setPhone('');
      setFeedback(
        `Número ${formatted} enviado com sucesso! Você receberá o link do novo aplicativo pelo WhatsApp.`
      );
    } catch (error) {
      setStatus('error');
      setFeedback('Não foi possível enviar seu número agora. Tente novamente em instantes.');
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  return (
    <div id="topo" className="min-h-screen bg-white text-[#34373c] flex flex-col">
      {/* Top Header */}
      <header className="w-full h-[72px] bg-white border-b border-[#e7e7e7] shadow-[0_2px_6px_rgba(0,0,0,0.03)] shrink-0">
        <div className="max-w-[1320px] h-full mx-auto px-6 sm:px-10 lg:px-[76px] flex items-center">
          <PagBankLogo />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full bg-white pb-20 sm:pb-24">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:pl-[107px] lg:pr-[60px] pt-10 lg:pt-7">
          {/* Top Hero Row */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,555px)_1fr] items-start gap-10 lg:gap-6">
            {/* Left Column */}
            <section className="flex flex-col lg:pt-[28px]">
              <h1 className="text-[clamp(2rem,3.2vw,2.65rem)] font-light text-[#3b3e44] leading-[1.15] tracking-[-0.02em] text-balance max-w-[540px]">
                Baixe agora o novo aplicativo <strong className="font-bold text-[#2b2e33]">PagBank</strong>.
              </h1>

              {/* Main Area Update & Sales Impact Notice */}
              <div
                role="alert"
                className="mt-4 max-w-[515px] bg-[#fff8d6] border border-[#ead675] rounded-[2px] px-4 py-3 flex items-start gap-3"
              >
                <AlertTriangle
                  className="w-[18px] h-[18px] text-[#9a6b00] shrink-0 mt-[2px]"
                  aria-hidden="true"
                />
                <p className="text-[14px] sm:text-[14.5px] leading-[1.45] text-[#2f3237]">
                  <strong className="font-semibold text-[#1f2226]">Atualização importante:</strong>{' '}
                  Haverá atualização para o novo aplicativo PagBank, o que pode impactar temporariamente nas vendas. Baixe o novo app para continuar usando e vendendo sem interrupções.
                </p>
              </div>

              <ul className="mt-5 space-y-[14px] max-w-[515px]" aria-label="Benefícios PagBank">
                {BENEFITS.map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <span
                      className="w-[16px] h-[16px] rounded-full bg-[#1bb99a] text-white inline-flex items-center justify-center shrink-0 mt-[3px]"
                      aria-hidden="true"
                    >
                      <Check className="w-[10px] h-[10px]" strokeWidth={3.2} />
                    </span>
                    <p className="text-[15px] leading-[1.4] text-[#45484e] font-normal">
                      <strong className="font-bold text-[#2c2f34]">{item.title}</strong>{' '}
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>

              {/* WhatsApp Capture Block */}
              <div className="mt-7 sm:mt-8">
                <p className="text-[20px] sm:text-[21px] font-light text-[#6c7075] tracking-[-0.01em] mb-3.5">
                  Receba o link pelo WhatsApp e baixe o novo app.
                </p>

                <form
                  onSubmit={(event) => void handleSubmit(event)}
                  noValidate
                  className="flex flex-col sm:flex-row items-stretch gap-3 sm:gap-[18px] max-w-[448px]"
                >
                  <label htmlFor="whatsapp-phone" className="sr-only">
                    Número de WhatsApp com DDD
                  </label>
                  <input
                    id="whatsapp-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="Digite seu WhatsApp"
                    value={phone}
                    onChange={handlePhoneChange}
                    disabled={status === 'submitting'}
                    aria-invalid={status === 'error'}
                    aria-describedby={feedback ? 'whatsapp-feedback' : undefined}
                    className={`w-full sm:w-[300px] h-[50px] px-4 bg-white border rounded-[2px] text-[18px] font-normal text-[#25282c] placeholder:text-[#2a2d32] transition-colors focus:outline-none focus:ring-2 ${
                      status === 'error'
                        ? 'border-[#d64545] focus:border-[#d64545] focus:ring-[#d64545]/20'
                        : 'border-[#b9bec3] focus:border-[#1bb99a] focus:ring-[#1bb99a]/20'
                    }`}
                  />

                  <button
                    type="submit"
                    disabled={status === 'submitting'}
                    className="h-[50px] sm:w-[128px] px-6 bg-[#1bb99a] hover:bg-[#15a185] active:bg-[#128c73] disabled:opacity-75 text-white text-[16px] font-normal rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1bb99a]"
                  >
                    {status === 'submitting' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Enviando</span>
                      </>
                    ) : (
                      <span>Enviar</span>
                    )}
                  </button>
                </form>

                {feedback && (
                  <div
                    id="whatsapp-feedback"
                    role={status === 'error' ? 'alert' : 'status'}
                    className={`mt-2.5 flex items-center gap-2 text-[13.5px] leading-snug ${
                      status === 'error' ? 'text-[#c0392b]' : 'text-[#138a72]'
                    }`}
                  >
                    {status === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{feedback}</span>
                  </div>
                )}

                {/* Social Proof */}
                <div className="mt-1.5 flex items-center gap-2.5">
                  {!avatarsError ? (
                    <img
                      src="/assets/pagbank-avatars.png"
                      alt="Clientes PagBank"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarsError(true)}
                      className="h-[44px] w-[158px] object-contain object-left shrink-0 select-none"
                    />
                  ) : (
                    <div className="flex items-center -space-x-2 shrink-0" aria-hidden="true">
                      {['#4a5568', '#9c6644', '#2a9d8f', '#457b9d', '#6b7280'].map((bg, idx) => (
                        <span
                          key={idx}
                          className="w-9 h-9 rounded-full border-2 border-white inline-block"
                          style={{ backgroundColor: bg }}
                        />
                      ))}
                    </div>
                  )}
                  <div className="flex flex-col leading-[1.15]">
                    <span className="text-[15px] font-bold text-[#1f2226] tabular-nums">+30</span>
                    <span className="text-[12.5px] font-normal text-[#686c72] whitespace-nowrap">
                      milhões de clientes
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column Hero Visual */}
            <section className="relative flex justify-center lg:justify-end items-start w-full lg:-mb-[68px] pointer-events-none">
              {!heroError ? (
                <img
                  src="/assets/pagbank-hero.png"
                  alt="Cliente sorrindo segurando o cartão de crédito Visa PagBank com 1% de cashback e sem análise de crédito"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full max-w-[582px] h-auto object-contain select-none"
                />
              ) : (
                <div className="w-full max-w-[560px] aspect-[582/566] rounded-tl-[80px] bg-gradient-to-br from-[#ffe72c] via-[#ffe72c] to-[#2c2f34] flex items-center justify-center p-8 text-center">
                  <div className="bg-[#1c1e22] text-white rounded-xl p-6 max-w-[260px] shadow-lg">
                    <div className="text-xs tracking-wider uppercase text-white/70 mb-2">VISA</div>
                    <div className="text-lg font-bold italic">PagBank</div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* QR Code Download Section */}
          <section className="mt-10 lg:mt-9 relative z-10 max-w-[780px]" aria-labelledby="qr-download-heading">
            <h2
              id="qr-download-heading"
              className="text-[20px] sm:text-[21px] font-light text-[#6c7075] tracking-[-0.01em] mb-7"
            >
              Baixe o novo app com o QR code.
            </h2>

            <div className="flex flex-col md:flex-row items-start md:items-center gap-8 md:gap-11">
              <div className="w-[260px] h-[260px] sm:w-[300px] sm:h-[300px] bg-white border border-[#b9bec3] flex items-center justify-center shrink-0">
                {!qrError ? (
                  <img
                    src="/assets/pagbank-qr.png"
                    alt="QR code para baixar o aplicativo PagBank"
                    referrerPolicy="no-referrer"
                    onError={() => setQrError(true)}
                    className="w-full h-full object-contain block select-none"
                  />
                ) : (
                  <span className="text-sm text-[#6c7075] text-center px-6">
                    QR code para download do app PagBank
                  </span>
                )}
              </div>

              <div className="flex flex-col">
                <h3 className="text-[18.5px] font-medium text-[#22252a] tracking-[-0.01em] mb-4">
                  Veja como é fácil utilizar o QR code
                </h3>
                <ol className="list-decimal list-inside space-y-1.5 text-[16px] font-light text-[#34373c] leading-[1.45]">
                  <li>Aponte a câmera do seu celular</li>
                  <li>Espere ler o QR code</li>
                  <li>Clique e vá para a loja de aplicativos</li>
                  <li>Instale o app</li>
                </ol>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [showAdmin, setShowAdmin] = useState<boolean>(() => isAdminRoute());

  useEffect(() => {
    const syncRoute = () => setShowAdmin(isAdminRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  if (showAdmin) {
    return <AdminPanel />;
  }

  return <PublicLandingPage />;
}
