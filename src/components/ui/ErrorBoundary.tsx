import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../../i18n';
import { reportError } from '../../services/telemetry';

interface State {
  failed: boolean;
}

/**
 * A screen that crashed: a friendly "oops" with a reload button instead of a blank page,
 * and the error goes to the owner (🐞 Telegram alert).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const component = /at (\w+)/.exec(info.componentStack ?? '')?.[1] ?? 'screen';
    reportError(error, `react:${component}`);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-svh flex-col items-center justify-center gap-4 bg-lab-mist p-6 text-center">
        <span className="text-7xl" aria-hidden>
          🦉💥
        </span>
        <h1 className="font-display text-3xl font-black">{t('crash.title')}</h1>
        <p className="max-w-md text-lg">{t('crash.text')}</p>
        <button type="button" className="btn-3d bg-lab-yellow text-lab-ink" onClick={() => location.reload()}>
          {t('crash.reload')}
        </button>
      </div>
    );
  }
}
