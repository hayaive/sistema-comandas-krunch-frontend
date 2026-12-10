import { useState } from 'react'
import { useDb } from '../../data/store'
import { hashPin } from '../../data/repo'
import { guardarUsuario } from '../../data/actions'
import type { Permiso, Usuario } from '../../data/types'
import { ahoraIso, uid } from '../../lib/format'
import { PERMISOS, PRESETS, etiquetaCorta, nombrePreset, type NombrePreset } from '../../lib/perms'
import { useToast } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Usuarios y permisos (§6.8), en sub-pestañas Usuarios · Matriz de atajos: permisos GRANULARES por usuario,
   atajos que pre-marcan (Admin = todos), desactivar sin borrar y
   restablecer PIN. La misma pantalla muestra la matriz de atajos. */
export function UsuariosAdmin() {
  const db = useDb()
  const toast = useToast()
  const [busca, setBusca] = useState('')
  const [vista, setVista] = useState<'lista' | 'matriz'>('lista')
  const [formAbierto, setFormAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [pin, setPin] = useState('')
  const [permsForm, setPermsForm] = useState<Permiso[]>([...PRESETS.Mesero])
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [nuevoPin, setNuevoPin] = useState<Record<string, string>>({})

  const lista = db.usuarios.filter((u) => u.nombre.toLowerCase().includes(busca.trim().toLowerCase()))

  const aplicarPresetForm = (nombrePresetSel: NombrePreset) => setPermsForm([...PRESETS[nombrePresetSel]])

  const crear = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nombre.trim() || !/^\d{4}$/.test(pin)) {
      toast('Nombre y un PIN de 4 dígitos')
      return
    }
    if (permsForm.length === 0) {
      toast('Marca al menos un permiso')
      return
    }
    const pinHash = await hashPin(pin)
    guardarUsuario({
      id: uid(),
      nombre: nombre.trim(),
      permisos: permsForm,
      pinHash,
      activo: true,
      creadoEl: ahoraIso(),
    })
    toast(`Usuario «${nombre.trim()}» creado (${nombrePreset(permsForm)})`)
    setNombre('')
    setPin('')
    setPermsForm([...PRESETS.Mesero])
    setFormAbierto(false)
  }

  const togglePermiso = (u: Usuario, clave: Permiso, on: boolean) => {
    const permisos = on ? [...u.permisos, clave] : u.permisos.filter((p) => p !== clave)
    guardarUsuario({ ...u, permisos })
  }

  const restablecerPin = async (u: Usuario) => {
    const valor = nuevoPin[u.id] ?? ''
    if (!/^\d{4}$/.test(valor)) {
      toast('El PIN nuevo debe tener 4 dígitos')
      return
    }
    guardarUsuario({ ...u, pinHash: await hashPin(valor) })
    setNuevoPin((m) => ({ ...m, [u.id]: '' }))
    toast(`PIN de ${u.nombre} restablecido`)
  }

  return (
    <>
      <SubTabs
        label="Secciones de usuarios"
        value={vista}
        onChange={setVista}
        tabs={[
          { id: 'lista', nombre: 'Usuarios', badge: db.usuarios.length },
          { id: 'matriz', nombre: 'Matriz de atajos' },
        ]}
        right={
          vista === 'lista' ? (
            <>
              <input
                type="search"
                placeholder="Buscar usuario…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <button type="button" className="addbtn" onClick={() => setFormAbierto((v) => !v)}>
                + Nuevo usuario
              </button>
            </>
          ) : undefined
        }
      />

      {vista === 'lista' && (
        <div className={`split panel ${formAbierto ? 'w-side' : 'one'}`}>
          <div className="cardbox fill">
            <p className="cfg-note" style={{ marginTop: 0 }}>
              Cada quien entra con su usuario y su PIN, y ve solo lo que sus permisos le dejan. Los permisos se marcan
              uno a uno y todo queda firmado con su nombre. Los usuarios se desactivan, no se borran: el historial
              conserva el nombre de quien hizo cada cosa.
            </p>
        <div className="list-scroll">
          {lista.map((u) => (
            <div className={`urow ${u.activo ? '' : 'off'}`} key={u.id}>
              <span className="uava">{u.nombre.charAt(0)}</span>
              <div className="inf">
                <b>{u.nombre}</b>
                <span>
                  {u.activo ? 'Activo' : 'Desactivado'} · {nombrePreset(u.permisos)} · entra con su PIN
                </span>
                <span className="uchips">
                  {u.permisos.map((p) => (
                    <span className="uchip" key={p}>
                      {etiquetaCorta(p)}
                    </span>
                  ))}
                </span>
              </div>
              <button type="button" className="uperm-btn" onClick={() => setEditandoId(editandoId === u.id ? null : u.id)}>
                Permisos
              </button>
              <label className="sw" title={u.activo ? 'Activo' : 'Desactivado'}>
                <input
                  type="checkbox"
                  checked={u.activo}
                  onChange={(e) => {
                    guardarUsuario({ ...u, activo: e.target.checked })
                    toast(e.target.checked ? `${u.nombre} activado` : `${u.nombre} desactivado — ya no puede entrar`)
                  }}
                />
                <i />
              </label>

              {editandoId === u.id && (
                <div className="uperm">
                  <div className="presets">
                    <span style={{ fontSize: '.8rem', fontWeight: 800, color: 'var(--mut)' }}>Atajos:</span>
                    {(Object.keys(PRESETS) as NombrePreset[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          guardarUsuario({ ...u, permisos: [...PRESETS[k]] })
                          toast(`${u.nombre}: permisos de ${k}`)
                        }}
                      >
                        {k}
                        {k === 'Admin' ? ' (marca todos)' : ''}
                      </button>
                    ))}
                  </div>
                  <div className="pgrid">
                    {PERMISOS.map((p) => (
                      <label key={p.clave}>
                        <input
                          type="checkbox"
                          checked={u.permisos.includes(p.clave)}
                          onChange={(e) => togglePermiso(u, p.clave, e.target.checked)}
                        />
                        {p.etiqueta}
                      </label>
                    ))}
                  </div>
                  <div className="pin-reset">
                    <input
                      placeholder="PIN nuevo (4 dígitos)"
                      inputMode="numeric"
                      maxLength={4}
                      value={nuevoPin[u.id] ?? ''}
                      onChange={(e) => setNuevoPin((m) => ({ ...m, [u.id]: e.target.value.replace(/\D/g, '') }))}
                    />
                    <button type="button" className="uperm-btn" onClick={() => void restablecerPin(u)}>
                      Restablecer PIN
                    </button>
                  </div>
                  <p className="cfg-note" style={{ marginTop: 8 }}>
                    Marca solo lo que esta persona puede hacer. Los cambios aplican al instante.
                  </p>
                </div>
              )}
            </div>
          ))}
          {lista.length === 0 && <p className="cfg-note">Ningún usuario coincide con la búsqueda.</p>}
        </div>
          </div>
        {formAbierto && (
          <div className="cardbox fill side-form">
            <h3>
              Nuevo usuario
              <button type="button" className="uperm-btn x-close" onClick={() => setFormAbierto(false)} aria-label="Cerrar formulario">
                ×
              </button>
            </h3>
            <div className="box-scroll">
            <form onSubmit={crear}>
              <div className="newdish">
                <input placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
                <select
                  value={nombrePreset(permsForm)}
                  onChange={(e) => aplicarPresetForm(e.target.value as NombrePreset)}
                >
                  <option value="Mesero">Mesero</option>
                  <option value="Caja">Caja</option>
                  <option value="Admin">Admin (todos)</option>
                  <option value="Personalizado">Personalizado</option>
                </select>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="PIN (4 dígitos)"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
              <div className="pgrid" style={{ marginTop: 10 }}>
                {PERMISOS.map((p) => (
                  <label key={p.clave}>
                    <input
                      type="checkbox"
                      checked={permsForm.includes(p.clave)}
                      onChange={(e) =>
                        setPermsForm((ps) => (e.target.checked ? [...ps, p.clave] : ps.filter((x) => x !== p.clave)))
                      }
                    />
                    {p.etiqueta}
                  </label>
                ))}
              </div>
              <button type="submit" className="cobrar" style={{ marginTop: 12, padding: '11px 22px' }}>
                Crear usuario
              </button>
            </form>
            </div>
          </div>
        )}

        </div>
      )}

      {vista === 'matriz' && (
        <div className="cardbox fill panel">
        <h3>Matriz de atajos</h3>
        <div className="box-scroll">
        <table>
          <thead>
            <tr>
              <th>Permiso</th>
              <th>Mesero</th>
              <th>Caja</th>
              <th>Admin</th>
            </tr>
          </thead>
          <tbody>
            {PERMISOS.map((p) => (
              <tr key={p.clave}>
                <td>{p.etiqueta}</td>
                <td>{PRESETS.Mesero.includes(p.clave) ? '✅' : '—'}</td>
                <td>{PRESETS.Caja.includes(p.clave) ? '✅' : '—'}</td>
                <td>{PRESETS.Admin.includes(p.clave) ? '✅' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="cfg-note">
          Los atajos son el punto de partida: cada usuario puede quedar «Personalizado» combinando permisos (§4).
        </p>
      </div>
      )}
    </>
  )
}
