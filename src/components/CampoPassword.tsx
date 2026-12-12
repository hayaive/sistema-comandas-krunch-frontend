import { useState } from 'react'
import { IconEye, IconEyeOff } from './icons'

/* Campo de contraseña con ojito para ver/ocultar (pedido de Elis, 2026-12-12). */
export function CampoPassword(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="campo-pass">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="ojo"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        tabIndex={-1}
      >
        {visible ? <IconEyeOff size={20} /> : <IconEye size={20} />}
      </button>
    </span>
  )
}
