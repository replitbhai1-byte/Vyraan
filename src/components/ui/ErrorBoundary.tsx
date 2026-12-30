import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[VYRAAN ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFD] px-6 py-12 text-[#101828]">
        <div className="w-full max-w-md rounded-2xl border border-[#E6ECF5] bg-white p-8 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 font-bold text-lg">
            !
          </div>
          <h1 className="font-display text-2xl font-bold text-[#101828]">
            Something went wrong
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            VYRAAN encountered a display error. No data was lost. Please reload the page to retry.
          </p>
          {this.state.message && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-800 break-words">
              {this.state.message}
            </p>
          )}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#101828] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2563FF] transition-colors"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="rounded-xl border border-[#DCE4F0] px-5 py-2.5 text-xs font-semibold text-[#101828] hover:border-[#2563FF] transition-colors"
            >
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
