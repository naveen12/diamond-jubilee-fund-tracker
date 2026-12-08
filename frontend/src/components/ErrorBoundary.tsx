import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        display = `Permission or database error (${parsed.operationType || 'operation'}): ${parsed.error}`;
      }
    } catch {
      // plain string message
    }
    return { hasError: true, message: display };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-gutter-xl">
          <div className="max-w-md w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-headline-md text-expense-rose" aria-hidden="true">
                error
              </span>
              <h1 className="font-headline text-title-lg text-light-on-surface">Something went wrong</h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="w-full py-gutter-sm px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-royal-navy/90 transition-colors"
            >
              Return to Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
