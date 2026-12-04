import React from 'react';

interface AdminSectionErrorBoundaryProps {
  sectionTitle?: string;
  resetKey?: string | number;
  onRetry?: () => void;
  children: React.ReactNode;
}

interface AdminSectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AdminSectionErrorBoundary extends React.Component<
  AdminSectionErrorBoundaryProps,
  AdminSectionErrorBoundaryState
> {
  public constructor(props: AdminSectionErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  public static getDerivedStateFromError(error: Error): AdminSectionErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error while rendering this Admin section.',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AdminSectionErrorBoundary]', this.props.sectionTitle || 'Admin Section', error, info);
  }

  public componentDidUpdate(prevProps: AdminSectionErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onRetry?.();
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-2xl bg-white border-2 border-rose-300 shadow-sm p-6 text-center space-y-3 my-2"
        >
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[26px]">error</span>
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-950">
              Something went wrong, Tap to Reload
            </h3>
            <p className="text-xs font-semibold text-rose-700 max-w-lg mx-auto break-words">
              {this.props.sectionTitle ? `${this.props.sectionTitle}: ` : ''}
              {this.state.errorMessage}
            </p>
            <p className="text-[11px] text-slate-500">
              Other Admin sections remain safe and usable. Tap Reload below to recover without restarting.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Tap to Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
