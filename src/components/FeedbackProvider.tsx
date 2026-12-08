import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

interface PromptState {
  title: string;
  message: string;
  defaultValue: string;
  resolve: (value: string | null) => void;
}

interface FeedbackContextValue {
  notify: (message: string, type?: ToastType) => void;
  confirmAction: (
    title: string,
    message: string,
    options?: { confirmLabel?: string; danger?: boolean }
  ) => Promise<boolean>;
  promptAction: (
    title: string,
    message: string,
    defaultValue?: string
  ) => Promise<string | null>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used within FeedbackProvider');
  return ctx;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [promptState, setPromptState] = useState<PromptState | null>(null);
  const [promptInput, setPromptInput] = useState('');

  const notify = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const confirmAction = useCallback(
    (
      title: string,
      message: string,
      options?: { confirmLabel?: string; danger?: boolean }
    ) => {
      return new Promise<boolean>((resolve) => {
        setConfirmState({
          title,
          message,
          confirmLabel: options?.confirmLabel,
          danger: options?.danger,
          resolve,
        });
      });
    },
    []
  );

  const promptAction = useCallback(
    (title: string, message: string, defaultValue = '') => {
      return new Promise<string | null>((resolve) => {
        setPromptInput(defaultValue);
        setPromptState({ title, message, defaultValue, resolve });
      });
    },
    []
  );

  const handleConfirmClose = (ok: boolean) => {
    if (confirmState) {
      confirmState.resolve(ok);
      setConfirmState(null);
    }
  };

  const handlePromptClose = (val: string | null) => {
    if (promptState) {
      promptState.resolve(val);
      setPromptState(null);
    }
  };

  return (
    <FeedbackContext.Provider value={{ notify, confirmAction, promptAction }}>
      {children}

      {/* Toast Stack */}
      <div
        className="no-print fixed top-4 right-4 z-50 flex max-w-md flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const styles: Record<ToastType, string> = {
            success: 'border-emerald-200 bg-white text-emerald-900',
            error: 'border-red-200 bg-white text-red-900',
            warning: 'border-amber-200 bg-white text-amber-900',
            info: 'border-slate-200 bg-white text-slate-900',
          };
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'error' || t.type === 'warning'
              ? AlertTriangle
              : Info;
          const iconColor =
            t.type === 'success'
              ? 'text-emerald-600'
              : t.type === 'error'
              ? 'text-red-600'
              : t.type === 'warning'
              ? 'text-amber-600'
              : 'text-blue-600';

          return (
            <div
              key={t.id}
              className={`flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg transition-all ${styles[t.type]}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
              <p className="flex-1 whitespace-pre-line text-sm font-medium leading-snug">
                {t.message}
              </p>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-slate-400 hover:text-slate-700"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirm Modal */}
      {confirmState && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {confirmState.title}
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {confirmState.message}
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  confirmState.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {confirmState.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal */}
      {promptState && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {promptState.title}
            </h3>
            <p className="mt-1.5 whitespace-pre-line text-sm text-slate-600">
              {promptState.message}
            </p>
            <textarea
              rows={3}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handlePromptClose(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handlePromptClose(promptInput)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Kirim
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
