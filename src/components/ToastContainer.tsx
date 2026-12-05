import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/sentinel.ts';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const borderClass =
          toast.variant === 'error'
            ? 'border-[#F87171]/35'
            : toast.variant === 'warning'
              ? 'border-[#F59E0B]/35'
              : toast.variant === 'success'
                ? 'border-[#BEF264]/35'
                : 'border-[#818CF8]/35';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto soc-dropdown rounded-xl px-4 py-3 flex items-start gap-3 text-xs ${borderClass}`}
          >
            {toast.variant === 'error' && (
              <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {toast.variant === 'warning' && (
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {toast.variant === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#BEF264] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {toast.variant === 'info' && (
              <Info className="w-4 h-4 text-[#818CF8] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="flex-1 min-w-0 space-y-0.5">
              <div className="font-semibold text-[#F1F5F9]">{toast.title}</div>
              {toast.description && (
                <p className="text-slate-300 leading-relaxed break-words">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={`Dismiss notification: ${toast.title}`}
              className="p-0.5 text-[#94A3B8] hover:text-white rounded shrink-0 transition-colors duration-150"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
