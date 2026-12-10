import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { mensajeError } from '../lib/api'

const ToastCtx = createContext<(msg: string) => void>(() => {})

export const useToast = () => useContext(ToastCtx)

/** Ejecuta una acción contra la API: ignora clics repetidos mientras está
    en curso (no duplica pedidos ni cobros) y muestra el error de la API en
    el toast. Devuelve undefined si falló. */
export function useAccion() {
  const toast = useToast()
  const enCurso = useRef(false)
  const [ocupado, setOcupado] = useState(false)
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string | ((r: T) => string)): Promise<T | undefined> => {
      if (enCurso.current) return undefined
      enCurso.current = true
      setOcupado(true)
      try {
        const r = await fn()
        if (ok) toast(typeof ok === 'function' ? ok(r) : ok)
        return r
      } catch (e) {
        toast(mensajeError(e))
        return undefined
      } finally {
        enCurso.current = false
        setOcupado(false)
      }
    },
    [toast],
  )
  return { ocupado, run }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('')
  const [on, setOn] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = useCallback((m: string) => {
    setMsg(m)
    setOn(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setOn(false), 2600)
  }, [])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className={`toast ${on ? 'on' : ''}`} role="status">
        {msg}
      </div>
    </ToastCtx.Provider>
  )
}

/** Confeti naranja sobrio al cerrar el día (§6.4): el «momento» del producto. */
export function confeti() {
  const colors = ['#f2541b', '#ff8a3c', '#ffc531', '#33190a', '#0e9f6e']
  for (let i = 0; i < 26; i++) {
    const d = document.createElement('div')
    d.className = 'confetti-dot'
    d.style.background = colors[i % colors.length]
    d.style.left = '50%'
    d.style.top = '42%'
    document.body.appendChild(d)
    const ang = Math.random() * Math.PI * 2
    const dist = 120 + Math.random() * 220
    d.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist + 190}px) rotate(${Math.random() * 560 - 280}deg)`,
          opacity: 0,
        },
      ],
      { duration: 950 + Math.random() * 650, easing: 'cubic-bezier(.2,.8,.3,1)' },
    ).onfinish = () => d.remove()
  }
}
