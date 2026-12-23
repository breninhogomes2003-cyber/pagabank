import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Unhandled UI Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#e7e7e7] rounded-[4px] p-8 text-center">
            <AlertTriangle className="w-8 h-8 text-[#9a6b00] mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-[#2b2e33] mb-2">
              Algo deu errado
            </h1>
            <p className="text-sm text-[#6c7075] mb-6">
              Ocorreu um erro inesperado ao carregar a página. Recarregue para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#1bb99a] hover:bg-[#15a185] text-white text-sm rounded-[2px] transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
