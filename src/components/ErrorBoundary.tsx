import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'An unexpected broadcast studio error occurred. Please reload to continue.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (parsed.error) {
          friendly = `Database access error: ${parsed.error}`;
        }
      } catch {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Polo Energy AI Radio Platform ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#06080D] p-6 text-slate-200">
          <div className="console-panel-double max-w-lg rounded-lg p-7 text-center space-y-4">
            <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" />
            <h1 className="font-display text-3xl font-bold text-white">
              Polo Energy AI Radio Platform
            </h1>
            <p className="text-sm text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload Studio Session
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
