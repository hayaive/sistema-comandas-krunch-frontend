import { CampoPassword } from '../../components/CampoPassword'
import { useState } from 'react'
import { useDb } from '../../data/store'
import { borrarRol, borrarUsuario, guardarRol, guardarUsuario, reiniciarDatosPrueba } from '../../data/actions'
import type { Permiso, Rol, Usuario } from '../../data/types'
import { fechaHora } from '../../lib/format'
import { PERMISOS, etiquetaCorta } from '../../lib/perms'
import { useAccion } from '../../components/Toast'
import { SubTabs } from '../../components/SubTabs'

/* ADMIN · Usuarios y roles (§6.8), en sub-pestañas Usuarios · Roles y permisos.
   Cada usuario entra con su usuario y contraseña y tiene UN rol; los permisos
   vienen del rol. Los usuarios sin historial se pueden eliminar; con historial, se desactivan. Las reglas las
   aplica la API (el Admin conserva los 9 permisos, los roles de sistema no se
   renombran ni se borran, nunca queda el sistema sin un usuario activo con
   permiso de usuarios): si algo choca, el toast muestra su mensaje. */

interface FormUsuario {
  id: string | null
  nombre: string
  username: string
  password: string
  rolId: string
  activo: boolean
}

const esAdmin = (r: Rol) => r.esSistema && r.nombre === 'Admin'

export function UsuariosAdmin() {
  const db = useDb()
  const { ocupado, run } = useAccion()
  const [busca, setBusca] = useState('')
  const [vista, setVista] = useState<'lista' | 'roles'>('lista')
  const [form, setForm] = useState<FormUsuario | null>(null)
  const [nuevoRol, setNuevoRol] = useState('')
  const [reinicioAbierto, setReinicioAbierto] = useState(false)
  const [textoReinicio, setTextoReinicio] = useState('')
  const [permsRol, setPermsRol] = useState<Permiso[]>([])
  const [confirmarBorrar, setConfirmarBorrar] = useState<Usuario | null>(null)

  const q = busca.trim().toLowerCase()
  const lista = db.usuarios.filter((u) => u.nombre.toLowerCase().includes(q) || u.username.includes(q))
  const rolMesero = db.roles.find((r) => r.nombre === 'Mesero') ?? db.roles[0]

  const abrirNuevo = () =>
    setForm({ id: null, nombre: '', username: '', password: '', rolId: rolMesero?.id ?? '', activo: true })
  const abrirEditar = (u: Usuario) =>
    setForm({ id: u.id, nombre: u.nombre, username: u.username, password: '', rolId: u.rol.id, activo: u.activo })
  const campo = (parche: Partial<FormUsuario>) => setForm((f) => (f ? { ...f, ...parche } : f))

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const f = form
    const ok = await run(
      async () => {
        if (f.id) {
          await guardarUsuario(f.id, {
            nombre: f.nombre.trim(),
            rolId: f.rolId,
            activo: f.activo,
            ...(f.password ? { password: f.password } : {}),
          })
        } else {
          await guardarUsuario(null, {
            nombre: f.nombre.trim(),
            username: f.username.trim().toLowerCase(),
            password: f.password,
            rolId: f.rolId,
          })
        }
        return true
      },
      f.id ? `Usuario «${f.nombre.trim()}» actualizado` : `Usuario «${f.nombre.trim()}» creado`,
    )
    if (ok) setForm(null)
  }

  const togglePermisoRol = (r: Rol, clave: Permiso, on: boolean) => {
    const permisos = on ? [...r.permisos, clave] : r.permisos.filter((p) => p !== clave)
    void run(() => guardarRol(r.id, { permisos }), `Rol ${r.nombre}: permisos actualizados`)
  }

  const crearRol = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nuevoRol.trim()) return
    const ok = await run(async () => {
      await guardarRol(null, { nombre: nuevoRol.trim(), permisos: permsRol })
      return true
    }, `Rol «${nuevoRol.trim()}» creado`)
    if (ok) {
      setNuevoRol('')
      setPermsRol([])
    }
  }

  return (
    <>
      <SubTabs
        label="Secciones de usuarios"
        value={vista}
        onChange={setVista}
        tabs={[
          { id: 'lista', nombre: 'Usuarios', badge: db.usuarios.length },
          { id: 'roles', nombre: 'Roles y permisos', badge: db.roles.length },
        ]}
        right={
          vista === 'lista' ? (
            <>
              <input type="search" placeholder="Buscar usuario…" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <button type="button" className="addbtn" onClick={() => (form ? setForm(null) : abrirNuevo())}>
                + Nuevo usuario
              </button>
            </>
          ) : undefined
        }
      />

      {vista === 'lista' && (
        <div className={`split panel ${form ? 'w-side' : 'one'}`}>
          <div className="cardbox fill">
            <p className="cfg-note" style={{ marginTop: 0 }}>
              Cada quien entra con su usuario y su contraseña, y ve solo lo que su rol le deja. Todo queda firmado con
              su nombre. Un usuario que ya firmó pedidos o cobros no se elimina (se desactiva): el historial conserva quién hizo cada cosa.
            </p>
            <div className="list-scroll">
              {lista.map((u) => (
                <div className={`urow ${u.activo ? '' : 'off'}`} key={u.id}>
                  <span className="uava">{u.nombre.charAt(0)}</span>
                  <div className="inf">
                    <b>{u.nombre}</b>
                    <span>
                      @{u.username} · {u.rol.nombre} · {u.activo ? 'Activo' : 'Desactivado'}
                      {u.ultimaSesion ? ` · última sesión ${fechaHora(u.ultimaSesion)}` : ''}
                    </span>
                    <span className="uchips">
                      {u.permisos.map((p) => (
                        <span className="uchip" key={p}>
                          {etiquetaCorta(p)}
                        </span>
                      ))}
                    </span>
                  </div>
                  <button type="button" className="uperm-btn" onClick={() => abrirEditar(u)}>
                    Editar
                  </button>
                  <button type="button" className="uperm-btn" onClick={() => setConfirmarBorrar(u)}>
                    Eliminar
                  </button>
                  <label className="sw" title={u.activo ? 'Activo' : 'Desactivado'}>
                    <input
                      type="checkbox"
                      checked={u.activo}
                      disabled={ocupado}
                      aria-label={`${u.nombre} activo`}
                      onChange={(e) => {
                        const activo = e.target.checked
                        void run(
                          () => guardarUsuario(u.id, { activo }),
                          activo ? `${u.nombre} activado` : `${u.nombre} desactivado — ya no puede entrar`,
                        )
                      }}
                    />
                    <i />
                  </label>
                </div>
              ))}
              {lista.length === 0 && <p className="cfg-note">Ningún usuario coincide con la búsqueda.</p>}
            </div>
          </div>

          {form && (
            <div className="veil on" onClick={(e) => e.target === e.currentTarget && setForm(null)}>
            <div className="cardbox fill side-form" role="dialog" aria-modal="true" style={{ width: 'min(520px,100%)', maxHeight: '92dvh', overflowY: 'auto' }}>
              <h3>
                {form.id ? `Editar «${form.nombre || form.username}»` : 'Nuevo usuario'}
                <button type="button" className="uperm-btn x-close" onClick={() => setForm(null)} aria-label="Cerrar formulario">
                  ×
                </button>
              </h3>
              <div className="box-scroll">
                <form onSubmit={guardar}>
                  <div className="newdish stack">
                    <input
                      placeholder="Nombre (ej.: María Pérez)"
                      aria-label="Nombre"
                      value={form.nombre}
                      onChange={(e) => campo({ nombre: e.target.value })}
                      maxLength={80}
                      required
                    />
                    <input
                      placeholder="Usuario para entrar (ej.: maria)"
                      aria-label="Usuario"
                      autoComplete="off"
                      value={form.username}
                      onChange={(e) => campo({ username: e.target.value.toLowerCase() })}
                      disabled={!!form.id}
                      pattern="[a-z0-9._\-]{3,32}"
                      title="3 a 32 caracteres: letras minúsculas, números, punto, guion o guion bajo"
                      required
                    />
                    <CampoPassword
                      placeholder={form.id ? 'Nueva contraseña (opcional)' : 'Contraseña (mín. 8 caracteres)'}
                      aria-label={form.id ? 'Nueva contraseña' : 'Contraseña'}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => campo({ password: e.target.value })}
                      minLength={8}
                      maxLength={128}
                      required={!form.id}
                    />
                    <select value={form.rolId} onChange={(e) => campo({ rolId: e.target.value })} aria-label="Rol" required>
                      {db.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nombre}
                        </option>
                      ))}
                    </select>
                    {form.id && (
                      <label className="cfg-check">
                        <span>Activo</span>
                        <span className="sw">
                          <input type="checkbox" checked={form.activo} onChange={(e) => campo({ activo: e.target.checked })} />
                          <i />
                        </span>
                      </label>
                    )}
                  </div>
                  <button type="submit" className="cobrar" style={{ marginTop: 12, padding: '11px 22px' }} disabled={ocupado}>
                    {ocupado ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear usuario'}
                  </button>
                </form>
                <p className="cfg-note">
                  {form.id
                    ? 'Cambiar la contraseña o desactivar al usuario cierra sus sesiones abiertas.'
                    : 'Los permisos vienen del rol: ajústalos en «Roles y permisos».'}
                </p>
              </div>
            </div>
            </div>
          )}
        </div>
      )}

      {vista === 'roles' && (
        <div className="split panel w-side">
          <div className="cardbox fill">
            <h3>Roles y permisos</h3>
            <div className="box-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Permiso</th>
                    {db.roles.map((r) => (
                      <th key={r.id}>
                        {r.esSistema ? (
                          r.nombre
                        ) : (
                          <input
                            className="cat-name"
                            defaultValue={r.nombre}
                            key={`${r.id}-${r.nombre}`}
                            aria-label={`Nombre del rol ${r.nombre}`}
                            maxLength={40}
                            onBlur={(e) => {
                              const v = e.target.value.trim()
                              if (v && v !== r.nombre) void run(() => guardarRol(r.id, { nombre: v }), 'Rol renombrado')
                            }}
                          />
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISOS.map((p) => (
                    <tr key={p.clave}>
                      <td>{p.etiqueta}</td>
                      {db.roles.map((r) => (
                        <td key={r.id}>
                          <input
                            type="checkbox"
                            checked={r.permisos.includes(p.clave)}
                            disabled={ocupado || esAdmin(r)}
                            aria-label={`${p.etiqueta} — ${r.nombre}`}
                            onChange={(e) => togglePermisoRol(r, p.clave, e.target.checked)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td>Usuarios con el rol</td>
                    {db.roles.map((r) => (
                      <td key={r.id}>
                        {r.usuarios}{' '}
                        {!r.esSistema && (
                          <button
                            type="button"
                            className="uperm-btn danger"
                            disabled={ocupado}
                            onClick={() => {
                              if (window.confirm(`¿Borrar el rol «${r.nombre}»?`))
                                void run(() => borrarRol(r.id), `Rol «${r.nombre}» borrado`)
                            }}
                          >
                            Borrar
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="cfg-note">
              Mesero, Caja y Admin son roles del sistema: no se renombran ni se borran, y el Admin conserva siempre los
              9 permisos. Un rol con usuarios asignados no se puede borrar.
            </p>
          </div>
          <div className="cardbox self-start">
            <h3>Nuevo rol</h3>
            <form onSubmit={crearRol}>
              <div className="newdish" style={{ gridTemplateColumns: '1fr' }}>
                <input
                  placeholder="Nombre del rol (ej.: Caja + platos)"
                  aria-label="Nombre del rol"
                  value={nuevoRol}
                  onChange={(e) => setNuevoRol(e.target.value)}
                  maxLength={40}
                  required
                />
              </div>
              <div className="pgrid" style={{ marginTop: 10 }}>
                {PERMISOS.map((p) => (
                  <label key={p.clave}>
                    <input
                      type="checkbox"
                      checked={permsRol.includes(p.clave)}
                      onChange={(e) =>
                        setPermsRol((ps) => (e.target.checked ? [...ps, p.clave] : ps.filter((x) => x !== p.clave)))
                      }
                    />
                    {p.etiqueta}
                  </label>
                ))}
              </div>
              <button type="submit" className="cobrar" style={{ marginTop: 12, padding: '11px 22px' }} disabled={ocupado}>
                Crear rol
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 18, borderColor: '#eec5bd' }}>
        <h3 style={{ marginTop: 0 }}>Reiniciar datos de prueba</h3>
        <p style={{ margin: '6px 0 12px' }}>
          Borra <strong>todos los platos, las ventas y los cierres</strong> para empezar de cero.
          Se quedan las categorías (con su icono), los usuarios, los métodos de pago y la configuración.
          No se puede deshacer.
        </p>
        {!reinicioAbierto ? (
          <button type="button" className="uperm-btn peligro" onClick={() => setReinicioAbierto(true)}>
            Reiniciar datos de prueba
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={textoReinicio}
              onChange={(e) => setTextoReinicio(e.target.value)}
              placeholder="Escribe REINICIAR para confirmar"
              style={{ flex: '1 1 240px' }}
            />
            <button
              type="button"
              className="uperm-btn peligro"
              disabled={ocupado || textoReinicio !== 'REINICIAR'}
              onClick={async () => {
                const r = await run(
                  reiniciarDatosPrueba,
                  (x) => `Listo: ${x.platos} platos, ${x.pedidos} ventas y ${x.jornadas} cierres borrados`,
                )
                if (r) {
                  setReinicioAbierto(false)
                  setTextoReinicio('')
                }
              }}
            >
              Sí, borrar todo eso
            </button>
            <button
              type="button"
              className="uperm-btn"
              disabled={ocupado}
              onClick={() => {
                setReinicioAbierto(false)
                setTextoReinicio('')
              }}
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      {/* Confirmación LEJOS del primer clic (auditoría 2026-12-20): antes el
          «Confirmar eliminar» aparecía en el mismo sitio del botón Eliminar
          y un doble clic borraba sin leer. */}
      {confirmarBorrar && (
        <div
          className="veil on vuelto-veil"
          role="alertdialog"
          aria-modal="true"
          aria-label={`Eliminar a ${confirmarBorrar.nombre}`}
          onClick={(e) => e.target === e.currentTarget && setConfirmarBorrar(null)}
        >
          <div className="vuelto-dialogo">
            <h3>¿Eliminar a {confirmarBorrar.nombre}?</h3>
            <p>
              Usuario @{confirmarBorrar.username} · {confirmarBorrar.rol.nombre}. Si ya firmó pedidos o
              cobros, la API no lo elimina: en ese caso desactívalo con el interruptor.
            </p>
            <div className="vuelto-acciones">
              <button
                type="button"
                className="uperm-btn"
                disabled={ocupado}
                onClick={() => setConfirmarBorrar(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="cobrar"
                style={{ background: '#c22f1d' }}
                disabled={ocupado}
                onClick={() => {
                  const u = confirmarBorrar
                  setConfirmarBorrar(null)
                  void run(() => borrarUsuario(u.id), `Usuario «${u.nombre}» eliminado`)
                }}
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
