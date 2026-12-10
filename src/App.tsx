import { useEffect, useState } from 'react'
import { StoreProvider, useDb } from './data/store'
import type { Usuario } from './data/types'
import { tienePermiso } from './data/actions'
import { hidratar, iniciarSondeo, vaciar } from './data/repo'
import { Login } from './components/Login'
import { TasaModal } from './components/TasaModal'
import { logout, mensajeError, onSesionExpirada, restaurar } from './lib/api'
import { PrintProvider } from './components/print'
import { ToastProvider, useToast } from './components/Toast'
import { IconAdmin, IconCaja, IconMesero, IconSalir, IconTv } from './components/icons'
import { InstalarApp } from './components/InstalarApp'
import { Mesero } from './modules/mesero/Mesero'
import { Caja } from './modules/caja/Caja'
import { Admin, type AdminTab } from './modules/admin/Admin'
import { Tv } from './modules/tv/Tv'

type Modulo = 'mesero' | 'caja' | 'admin'

function Shell() {
  const db = useDb()
  // Sesión de la API: undefined = comprobando la sesión guardada.
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined)
  const toast = useToast()
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)
  const [tasaAbierta, setTasaAbierta] = useState(false)

  useEffect(() => {
    void restaurar().then(setUsuario)
    onSesionExpirada(() => {
      vaciar()
      setUsuario(null)
      toast('Tu sesión venció. Inicia sesión de nuevo.')
    })
  }, [toast])

  // Con sesión: hidrata el store desde la API y lo mantiene al día.
  useEffect(() => {
    if (!usuario) return
    let vigente = true
    setErrorCarga(null)
    hidratar(usuario).catch((e) => vigente && setErrorCarga(mensajeError(e)))
    const parar = iniciarSondeo()
    return () => {
      vigente = false
      parar()
    }
  }, [usuario, intento])

  const modulos: { id: Modulo; nombre: string; icono: React.ReactNode; visible: boolean }[] = [
    { id: 'mesero', nombre: 'Mesero', icono: <IconMesero />, visible: tienePermiso(usuario, 'pedidos') },
    {
      id: 'caja',
      nombre: 'Caja',
      icono: <IconCaja />,
      visible:
        tienePermiso(usuario, 'cocina') || tienePermiso(usuario, 'cobrar') || tienePermiso(usuario, 'cierre'),
    },
    {
      id: 'admin',
      nombre: 'Admin',
      icono: <IconAdmin />,
      visible:
        tienePermiso(usuario, 'cifras') ||
        tienePermiso(usuario, 'tasa') ||
        tienePermiso(usuario, 'platos') ||
        tienePermiso(usuario, 'usuarios') ||
        tienePermiso(usuario, 'tv'),
    },
  ]
  const visibles = modulos.filter((m) => m.visible)
  const [modulo, setModulo] = useState<Modulo>('mesero')
  const [adminTab, setAdminTab] = useState<AdminTab>('resumen')
  const activo = visibles.some((m) => m.id === modulo) ? modulo : visibles[0]?.id

  // El botón TV lleva a la configuración de la pantalla publicitaria
  // (Admin → Pantalla TV), no abre la vista /tv en otra pestaña.
  const enTv = activo === 'admin' && adminTab === 'tv'
  const irATv = () => {
    setAdminTab('tv')
    setModulo('admin')
  }
  const irAModulo = (m: Modulo) => {
    if (m === 'admin' && enTv) setAdminTab('resumen')
    setModulo(m)
  }

  const pendientesCaja = db.pedidos.filter((p) => p.estado === 'cocina' || p.estado === 'cobrar').length

  if (usuario === undefined) return null
  if (!usuario) return <Login onLogin={setUsuario} />

  const salir = () => {
    void logout()
    vaciar()
    setUsuario(null)
  }

  const tasaChip = (
    <>
      <small>Tasa BCV</small>
      <b style={{ fontVariantNumeric: 'tabular-nums' }}>
        Bs {db.config.tasaBcv.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
      </b>
    </>
  )

  return (
    <>
      <header className="top">
        <span className="logo-card">
          <img src="/logo-krunch.png" alt="Krunch" />
        </span>
        <div className="brand">
          <b>Sistema de Comandas</b>
          <span>Krunch · Puesto de comida</span>
        </div>
        <span className="sp" />
        <span className="live">
          <i /> En vivo
        </span>
        {tienePermiso(usuario, 'tasa') ? (
          <button type="button" className="rate" onClick={() => setTasaAbierta(true)} title="Cambiar la tasa BCV">
            {tasaChip}
          </button>
        ) : (
          <span className="rate">{tasaChip}</span>
        )}
        <nav className="pill" id="nav">
          {visibles.map((m) => (
            <button key={m.id} className={activo === m.id && !(m.id === 'admin' && enTv) ? 'on' : ''} onClick={() => irAModulo(m.id)}>
              {m.icono}
              {m.nombre}
              {m.id === 'caja' && pendientesCaja > 0 && <span className="bdg">{pendientesCaja}</span>}
            </button>
          ))}
          {tienePermiso(usuario, 'tv') && (
            <button type="button" className={enTv ? 'on' : ''} onClick={irATv} title="Configurar la pantalla publicitaria">
              <IconTv /> TV
            </button>
          )}
        </nav>
        <span className="user-chip" title={`Permisos: ${usuario.permisos.join(', ')}`}>
          <span className="uava">{usuario.nombre.charAt(0)}</span>
          {usuario.nombre}
        </span>
        <InstalarApp />
        <button className="salir-btn" onClick={salir} title="Salir">
          <IconSalir /> Salir
        </button>
      </header>

      <main>
        {!db.listo && (
          <section className="view on">
            <div className="none-msg" role={errorCarga ? 'alert' : 'status'}>
              {errorCarga ? (
                <>
                  No se pudieron cargar los datos: {errorCarga}{' '}
                  <button type="button" className="uperm-btn" onClick={() => setIntento((n) => n + 1)}>
                    Reintentar
                  </button>
                </>
              ) : (
                'Cargando datos…'
              )}
            </div>
          </section>
        )}
        {db.listo && activo === 'mesero' && <Mesero usuario={usuario} />}
        {db.listo && activo === 'caja' && <Caja usuario={usuario} />}
        {db.listo && activo === 'admin' && <Admin usuario={usuario} tab={adminTab} onTab={setAdminTab} />}
        {db.listo && !activo && (
          <section className="view on">
            <div className="none-msg">Tu usuario no tiene permisos para usar ningún módulo todavía.</div>
          </section>
        )}
      </main>

      {tasaAbierta && <TasaModal onClose={() => setTasaAbierta(false)} />}

      <footer className="pagefoot">
        <span>Krunch · Sistema de Comandas — v{__APP_VERSION__}</span>
        <span>
          Hecho por <b>Hayai</b> · hayai.com.ve
        </span>
      </footer>

      <nav className="tabbar">
        {visibles.map((m) => (
          <button key={m.id} className={activo === m.id && !(m.id === 'admin' && enTv) ? 'on' : ''} onClick={() => irAModulo(m.id)}>
            {m.icono}
            {m.nombre}
            {m.id === 'caja' && pendientesCaja > 0 && <span className="bdg">{pendientesCaja}</span>}
          </button>
        ))}
        {tienePermiso(usuario, 'tv') && (
          <button type="button" className={enTv ? 'on' : ''} onClick={irATv} title="Configurar la pantalla publicitaria">
            <IconTv /> TV
          </button>
        )}
      </nav>
    </>
  )
}

export default function App() {
  // La vista /tv es pública (pantalla del local) y no pide login.
  if (window.location.pathname === '/tv') return <Tv />
  return (
    <StoreProvider>
      <PrintProvider>
        {/* .krunch envuelve también al aviso (toast): sus estilos y su posición fija dependen de este ámbito */}
        <div className="krunch">
          <ToastProvider>
            <Shell />
          </ToastProvider>
        </div>
      </PrintProvider>
    </StoreProvider>
  )
}
