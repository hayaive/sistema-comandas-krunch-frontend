import type { ReactNode } from 'react'

/* Sub-pestañas de segundo nivel (Admin): subrayado naranja bajo el texto,
   para distinguirlas de la píldora principal (.admnav). `right` aloja las
   herramientas de la vista activa (búsqueda, «+ Nuevo…») en la misma fila. */
export interface SubTab<T extends string> {
  id: T
  nombre: string
  /** Contador opcional junto al nombre (p. ej. cobros del día). */
  badge?: number
}

export function SubTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  right,
}: {
  tabs: SubTab<T>[]
  value: T
  onChange: (id: T) => void
  label: string
  right?: ReactNode
}) {
  return (
    <div className="subtabs">
      <div className="subtabs-list" role="tablist" aria-label={label}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={value === t.id}
            className={value === t.id ? 'on' : ''}
            onClick={() => onChange(t.id)}
          >
            {t.nombre}
            {t.badge !== undefined && <span className="sbadge">{t.badge}</span>}
          </button>
        ))}
      </div>
      {right && <div className="subtabs-right">{right}</div>}
    </div>
  )
}
