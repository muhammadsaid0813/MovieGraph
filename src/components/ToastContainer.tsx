import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useMovieGraph } from '../context/MovieGraphContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useMovieGraph();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-xs font-medium shadow-xl ${
            toast.tone === 'error'
              ? 'border-rose-500/40 bg-[#1B1016] text-rose-100'
              : toast.tone === 'success'
                ? 'border-cyan-500/40 bg-[#0D1724] text-slate-100'
                : 'border-white/15 bg-[#121726] text-slate-100'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          ) : toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-violet-400 shrink-0" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
