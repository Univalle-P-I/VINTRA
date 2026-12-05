import { useEffect, useRef, useState } from 'react'
import LandingPage from './LandingPage'
import LoginPage from './LoginPage'
import AppShell from './AppShell'
import FleetPanel from './FleetPanel'
import PeoplePanel from './PeoplePanel'
import RoutePanel from './RoutePanel'
import OperationsPanel from './OperationsPanel'
import OverviewPanel from './OverviewPanel'
import { MapPage, DriverPanel } from './RolePanels'
import { DataProvider } from './store'
import { CAN_MANAGE, homeFor, navFor } from './navigation'
import { onSessionExpired } from './api/client'
import { fetchCurrentUser, logout, uiRoleFor } from './auth/auth-api'
import './styles/app.css'

const EXIT_MS = 220
const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function App() {
  const [screen, setScreen] = useState('landing') // landing | login | app
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Cambio de pantalla: la actual se desliza y se desvanece; la nueva entra escalonada.
  const transition = (change) => {
    if (prefersReducedMotion()) return change()
    clearTimeout(timer.current)
    setLeaving(true)
    timer.current = setTimeout(() => {
      change()
      setLeaving(false)
    }, EXIT_MS)
  }
  const [role, setRole] = useState('admin')
  const [page, setPage] = useState('overview')
  const [notice, setNotice] = useState('')
  // Pantalla actual para los callbacks asíncronos (sesión restaurada o expirada).
  const screenRef = useRef(screen)
  useEffect(() => { screenRef.current = screen }, [screen])

  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' })
  const goToHome = () => transition(() => { setScreen('landing'); top() })
  const goToLogin = () => transition(() => { setScreen('login'); top() })
  const navigate = (id) => { setPage(id); top() }

  const enterApp = (signedRole) => {
    setRole(signedRole)
    setPage(homeFor(signedRole))
    setNotice('')
    setScreen('app')
    top()
  }

  // El rol lo entrega el backend según los perfiles de la cuenta (POST /auth/login).
  const handleLogin = ({ role: signedRole }) => transition(() => enterApp(signedRole))

  const handleLogout = async () => {
    await logout()
    goToLogin()
  }

  // Si hay una sesión guardada (por ejemplo, tras recargar la página), se recupera.
  useEffect(() => {
    let active = true
    fetchCurrentUser()
      .then((user) => {
        const restoredRole = user && uiRoleFor(user.roles)
        if (active && restoredRole && screenRef.current !== 'app') enterApp(restoredRole)
      })
      .catch(() => {
        // Sin sesión válida: se queda en la página pública.
      })
    return () => { active = false }
  }, [])

  // Cuando la sesión ya no se puede renovar, se vuelve al login con un aviso.
  useEffect(() => {
    onSessionExpired(() => {
      if (screenRef.current !== 'app') return
      setNotice('Tu sesión expiró. Vuelve a iniciar sesión.')
      setScreen('login')
    })
    return () => onSessionExpired(null)
  }, [])

  const stage = (node) => (
    <div className={leaving ? 'screen screen-leaving' : 'screen'} key={screen}>
      {node}
    </div>
  )

  if (screen === 'landing') return stage(<LandingPage onLogin={goToLogin} />)
  if (screen === 'login') return stage(<LoginPage notice={notice} onHome={goToHome} onLogin={handleLogin} />)

  const allowed = navFor(role).some((i) => i.id === page) ? page : homeFor(role)
  const can = (k) => CAN_MANAGE[k].includes(role)

  return stage(
    <AppShell role={role} screen={allowed} onNavigate={navigate} onLogout={handleLogout} onHome={goToHome}>
      {allowed === 'overview' && <OverviewPanel role={role} onNavigate={navigate} />}
      {allowed === 'fleet' && <FleetPanel canManage={can('fleet')} canChangeStatus={can('fleetStatus')} />}
      {allowed === 'people' && <PeoplePanel canManage={can('people')} />}
      {allowed === 'routes' && <RoutePanel canManage={can('routes')} />}
      {allowed === 'operations' && <OperationsPanel canManage={can('operations')} />}
      {allowed === 'map' && <MapPage />}
      {allowed === 'myroute' && <DriverPanel />}
    </AppShell>
    <DataProvider>
      <AppShell role={role} screen={allowed} onNavigate={navigate} onLogout={handleLogout} onHome={goToHome}>
        {allowed === 'overview' && <OverviewPanel role={role} onNavigate={navigate} />}
        {allowed === 'fleet' && <FleetPanel canManage={can('fleet')} />}
        {allowed === 'people' && <PeoplePanel canManage={can('people')} />}
        {allowed === 'routes' && <RoutePanel canManage={can('routes')} />}
        {allowed === 'operations' && <OperationsPanel canManage={can('operations')} />}
        {allowed === 'map' && <MapPage />}
        {allowed === 'myroute' && <DriverPanel />}
      </AppShell>
    </DataProvider>
  )
}

export default App
