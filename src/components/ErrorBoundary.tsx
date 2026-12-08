import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Error inesperado en la aplicación.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090A0F] text-[#F4F6F8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full p-6 rounded-3xl bg-[#12151E] border border-[#EF4444]/40 space-y-4">
            <div className="flex items-center gap-3 text-[#EF4444]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold font-display">
                Recuperación Automática de Datos · KINETIX AI
              </h1>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-xs flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Reintentar y Recuperar Estado
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
