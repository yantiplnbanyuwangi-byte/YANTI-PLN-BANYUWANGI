import { Component, type ErrorInfo, type ReactNode } from 'react';
import { extractUserFriendlyError } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: extractUserFriendlyError(error),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Unhandled application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAF9] text-[#1C1917] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-white border border-[#E7E5E4] rounded-2xl p-8 space-y-5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917]">
              Terjadi kendala pada halaman
            </h1>
            <p className="text-sm leading-relaxed text-[#57534E]">
              {this.state.message || 'Muat ulang halaman untuk kembali membuka galeri keluarga.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] transition-colors cursor-pointer whitespace-nowrap"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
