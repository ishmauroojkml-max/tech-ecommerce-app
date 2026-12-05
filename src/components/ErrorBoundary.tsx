import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error.message, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f9fc] px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-10">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-2xl">⚠</span>
          <h1 className="mt-4 text-xl font-black text-slate-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-500">
            An unexpected error occurred. Your saved cart and orders are safe.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 w-full rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white hover:bg-[#3730a3]"
          >
            Reload the store
          </button>
        </div>
      </div>
    );
  }
}
