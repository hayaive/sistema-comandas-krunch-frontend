import { useState } from 'react'
import { tienePermiso } from '../../data/actions'
import type { Usuario } from '../../data/types'
import { Resumen } from './Resumen'
import { CierreDia } from './CierreDia'
import { Platos } from './Platos'
import { UsuariosAdmin } from './UsuariosAdmin'
import { TasaBcv } from './TasaBcv'
import { PantallaTv } from './PantallaTv'
import { MetodosPago } from './MetodosPago'
import { AjusteImpresora } from '../../components/print'

/* ADMIN (§6.5–6.9, §7.10): pestañas internas SIEMPRE visibles —
   Resumen · Cierre del día · Platos · Usuarios · Tasa BCV · Pantalla TV ·
   Métodos de Pago.
   Cada una se divide en sub-pestañas (components/SubTabs) para que su vista
   entre en pantalla sin scroll de página.
   Nada enterrado dentro de otra sección: cada cosa en su pestaña
   (la tasa con su histórico, la TV y los métodos salieron del Resumen
   por corrección de Elis el 2026-12-09).
   Cada pestaña exige su permiso; sin permiso, ni aparece. */
type Tab = 'resumen' | 'cierre' | 'platos' | 'usuarios' | 'tasa' | 'tv' | 'metodos'

export function Admin({ usuario }: { usuario: Usuario }) {
  const tabs: { id: Tab; nombre: string; visible: boolean }[] = [
    { id: 'resumen', nombre: 'Resumen', visible: tienePermiso(usuario, 'cifras') },
    { id: 'cierre', nombre: 'Cierre del día', visible: tienePermiso(usuario, 'cierre') },
    { id: 'platos', nombre: 'Platos', visible: tienePermiso(usuario, 'platos') },
    { id: 'usuarios', nombre: 'Usuarios', visible: tienePermiso(usuario, 'usuarios') },
    { id: 'tasa', nombre: 'Tasa BCV', visible: tienePermiso(usuario, 'tasa') },
    { id: 'tv', nombre: 'Pantalla TV', visible: tienePermiso(usuario, 'tv') },
    {
      id: 'metodos',
      nombre: 'Métodos de Pago',
      visible: tienePermiso(usuario, 'tasa') || tienePermiso(usuario, 'cifras'),
    },
  ]
  const visibles = tabs.filter((t) => t.visible)
  const [tab, setTab] = useState<Tab>(visibles[0]?.id ?? 'resumen')
  const activa = visibles.some((t) => t.id === tab) ? tab : visibles[0]?.id

  if (!visibles.length) {
    return (
      <section className="view on">
        <div className="none-msg">Tu usuario no tiene permisos de administración.</div>
      </section>
    )
  }

  return (
    <section className="view on">
      <div className="admnav" role="tablist" aria-label="Secciones de administración">
        {visibles.map((t) => (
          <button key={t.id} role="tab" aria-selected={activa === t.id} className={activa === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.nombre}
          </button>
        ))}
      </div>
      {activa === 'resumen' && (
        <div className="asub on">
          <Resumen usuario={usuario} />
        </div>
      )}
      {activa === 'cierre' && (
        <div className="asub on">
          <CierreDia />
        </div>
      )}
      {activa === 'platos' && (
        <div className="asub on">
          <Platos usuario={usuario} />
        </div>
      )}
      {activa === 'usuarios' && (
        <div className="asub on">
          <UsuariosAdmin />
        </div>
      )}
      {activa === 'tasa' && (
        <div className="asub on">
          <TasaBcv usuario={usuario} />
        </div>
      )}
      {activa === 'tv' && (
        <div className="asub on">
          <PantallaTv />
        </div>
      )}
      {activa === 'metodos' && (
        <div className="asub on">
          <MetodosPago />
        </div>
      )}
      <AjusteImpresora />
    </section>
  )
}
