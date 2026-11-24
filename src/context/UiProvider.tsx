import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'

interface ConfirmOptions {
  title?: string
  message: ReactNode
  confirmText?: string
  danger?: boolean
}
type ToastKind = 'success' | 'error' | 'info'
interface Toast {
  id: number
  kind: ToastKind
  text: string
}

interface Ui {
  confirm: (o: ConfirmOptions) => Promise<boolean>
  toast: (text: string, kind?: ToastKind) => void
}

const Ctx = createContext<Ui | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<(v: boolean) => void>(undefined)
  const [toasts, setToasts] = useState<Toast[]>([])

  const confirm = useCallback((o: ConfirmOptions) => {
    setConfirmState(o)
    return new Promise<boolean>((res) => (resolver.current = res))
  }, [])
  const close = (v: boolean) => {
    resolver.current?.(v)
    setConfirmState(null)
  }

  const toast = useCallback((text: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, kind, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500)
  }, [])

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}
      <Modal
        open={!!confirmState}
        onClose={() => close(false)}
        size="sm"
        title={confirmState?.title ?? 'Tasdiqlang'}
        footer={
          <>
            <button className="btn-ghost" onClick={() => close(false)}>
              Bekor qilish
            </button>
            <button className={confirmState?.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)} autoFocus>
              {confirmState?.confirmText ?? 'Ha'}
            </button>
          </>
        }
      >
        <div className="text-sm">{confirmState?.message}</div>
      </Modal>
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => {
          const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : Info
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-2.5 text-sm text-white shadow-lg ${
                t.kind === 'success' ? 'bg-emerald-600' : t.kind === 'error' ? 'bg-rose-600' : 'bg-slate-800'
              }`}
            >
              <Icon size={18} className="mt-0.5 shrink-0" />
              {t.text}
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}

export function useUi() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useUi must be used inside UiProvider')
  return v
}
