import { lazy, Suspense, useEffect, useState } from "react"
import type { CSSProperties, KeyboardEvent, ReactNode } from "react"

import BrandMark from "./BrandMark"
import { Icon } from "./ui"
import { CAN_MANAGE, navFor } from "./navigation"
import type { Role } from "./domain"
import { useReveal } from "./useReveal"

const LandingMap = lazy(() => import("./LandingMap"))

import "@fontsource-variable/nunito"
import "./landing-home.css"

const YEAR = new Date().getFullYear()

/**
 * Fotos de la portada. Cambian solas; son decorativas, así que no llevan texto
 * alternativo. La ruta parte de import.meta.env.BASE_URL para que carguen
 * también cuando la app se construye con un VITE_BASE_PATH distinto de "/".
 */
const HERO_PHOTOS = [
  { src: `${import.meta.env.BASE_URL}assets/landing/carrusel-ballena.jpg`, position: "center 35%" },
  { src: `${import.meta.env.BASE_URL}assets/landing/carrusel-centro.jpg`, position: "center" },
  { src: `${import.meta.env.BASE_URL}assets/landing/carrusel-letras.jpg`, position: "center" },
  { src: `${import.meta.env.BASE_URL}assets/landing/carrusel-costa.jpg`, position: "center" },
]
const HERO_INTERVAL_MS = 6000

const steps = [
  {
    title: "Define las rutas",
    text: "Organiza macrorrutas y microrrutas por zonas de la ciudad, con sus barrios y horarios.",
    icon: "M6 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5",
  },
  {
    title: "Asigna cada jornada",
    text: "Une una cuadrilla, una microrruta y un vehículo, y evita cruces de horario.",
    icon: "M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4V3h6v1M9 12l2 2 4-4",
  },
  {
    title: "Haz seguimiento",
    text: "Consulta el estado de cada recorrido sobre el mapa de Buenaventura.",
    icon: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14",
  },
]

type Profile = {
  role: Role
  label: string
  summary: string
  points: string[]
}

const profiles: Profile[] = [
  {
    role: "admin",
    label: "Administrador",
    summary: "Visión completa de la plataforma.",
    points: [
      "Gestiona flota, personal y rutas",
      "Identifica rápido lo que necesita atención",
      "Supervisa las asignaciones en el mapa",
    ],
  },
  {
    role: "ops",
    label: "Jefe de operaciones",
    summary: "Organiza y supervisa cada jornada.",
    points: [
      "Asigna cuadrilla, microrruta y vehículo",
      "Detecta cruces de horario",
      "Consulta flota, personal y rutas",
    ],
  },
  {
    role: "driver",
    label: "Conductor",
    summary: "Solo lo necesario para hacer su recorrido.",
    points: [
      "Ve su microrruta y su horario",
      "Identifica su vehículo",
      "Sin información administrativa",
    ],
  },
]

const MANAGED = new Set(["fleet", "people", "routes"])

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const [ref, visible] = useReveal<HTMLDivElement>()
  return (
    <div
      className={`reveal${visible ? " is-visible" : ""} ${className}`.trim()}
      ref={ref}
      style={{ "--delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  )
}

/** El mapa (y su descarga de calles) solo se carga cuando la sección entra en pantalla. */
function LiveMap() {
  const [ref, visible] = useReveal<HTMLDivElement>()
  return (
    <div className={`reveal${visible ? " is-visible" : ""}`} ref={ref}>
      {visible ? (
        <Suspense fallback={<div aria-busy="true" className="home-map-skeleton" />}>
          <LandingMap />
        </Suspense>
      ) : (
        <div className="home-map-skeleton" />
      )}
    </div>
  )
}

function Action({
  onClick,
  children,
  variant = "primary",
  icon = false,
}: {
  onClick: () => void
  children: string
  variant?: "primary" | "secondary"
  icon?: boolean
}) {
  return (
    <button
      className={`home-action home-action-${variant}`}
      onClick={onClick}
      type="button"
    >
      {icon && (
        <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
        </svg>
      )}
      {children}
    </button>
  )
}

/** Fondo de la portada: las fotos se alternan solas cada 6 s, sin controles.
 *  Con "reducir movimiento" también cambian cada 6 s con el mismo fundido de
 *  1,8 s, pero sin zoom: lo quitan las reglas de prefers-reduced-motion de
 *  landing-home.css. */
function HeroCarousel() {
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(
      () => setCurrent((i) => (i + 1) % HERO_PHOTOS.length),
      HERO_INTERVAL_MS,
    )
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div aria-hidden="true" className="home-hero-slides">
      {HERO_PHOTOS.map((photo, i) => (
        <div
          className="home-hero-slide"
          data-active={i === current}
          key={photo.src}
          style={{ backgroundImage: `url("${photo.src}")`, backgroundPosition: photo.position }}
        />
      ))}
    </div>
  )
}

function ProfileTabs() {
  const [active, setActive] = useState<Role>("admin")
  const current = profiles.find((p) => p.role === active) ?? profiles[0]

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = profiles.findIndex((p) => p.role === active)
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
    const direction = event.key === "ArrowRight" ? 1 : -1
    const next = (index + direction + profiles.length) % profiles.length
    event.preventDefault()
    setActive(profiles[next].role)
    document.getElementById(`tab-${profiles[next].role}`)?.focus()
  }

  return (
    <div className="home-profiles">
      <div
        aria-label="Perfiles de usuario"
        className="home-tablist"
        onKeyDown={onKeyDown}
        role="tablist"
      >
        {profiles.map((p) => (
          <button
            aria-controls="profile-panel"
            aria-selected={p.role === active}
            className="home-tab"
            id={`tab-${p.role}`}
            key={p.role}
            onClick={() => setActive(p.role)}
            role="tab"
            tabIndex={p.role === active ? 0 : -1}
            type="button"
          >
            {p.label}
          </button>
        ))}
        <span aria-disabled="true" className="home-tab home-tab-soon">
          Ciudadano <em>Próximamente</em>
        </span>
      </div>

      <div
        aria-labelledby={`tab-${active}`}
        className="home-profile-panel"
        id="profile-panel"
        key={active}
        role="tabpanel"
      >
        <div className="home-profile-copy">
          <h3>{current.summary}</h3>
          <ul>
            {current.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
        <div aria-label={`Menú que ve ${current.label}`} className="home-menu-card" role="group">
          <p>Lo que verá en su menú</p>
          <ul>
            {navFor(active).map((item, i) => (
              <li key={item.id} style={{ "--i": i } as CSSProperties}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {active === "ops" && MANAGED.has(item.id) && !CAN_MANAGE[item.id as "fleet"].includes(active) && (
                  <small>Solo consulta</small>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

export default function LandingPage({ onLogin }: { onLogin: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="home-page">
      <header className="home-header">
        <a aria-label="VINTRA, ir al inicio" className="home-brand" href="#inicio" onClick={closeMenu}>
          <span className="home-brand-badge">
            <BrandMark className="home-brand-mark" />
          </span>
          <span className="home-brand-name">
            VINTRA
            <small>Buenaventura</small>
          </span>
        </a>
        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          className="home-menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          type="button"
        >
          <span />
          <span />
          <span />
        </button>
        <nav
          aria-label="Navegación principal"
          className={menuOpen ? "home-navigation open" : "home-navigation"}
        >
          <a href="#funciona" onClick={closeMenu}>Cómo funciona</a>
          <a href="#mapa" onClick={closeMenu}>Mapa de rutas</a>
          <a href="#perfiles" onClick={closeMenu}>Perfiles</a>
          <a href="#contacto" onClick={closeMenu}>Contacto</a>
        </nav>
        <Action onClick={onLogin}>Iniciar sesión</Action>
      </header>

      <main>
        <section aria-labelledby="home-title" className="home-hero" id="inicio">
          <HeroCarousel />
          <div className="home-hero-content">
            <p className="home-hero-badge">
              <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              Buenaventura, Valle del Cauca
            </p>
            <h1 id="home-title">
              Recolección de residuos, bajo control en <span className="home-accent">Buenaventura</span>.
            </h1>
            <p className="home-hero-description">
              Planifica las rutas, organiza las cuadrillas y asigna los vehículos de cada jornada. Sigue cada
              recorrido sobre el mapa de la ciudad, desde el computador o el celular.
            </p>
            <div className="home-hero-actions">
              <Action icon onClick={onLogin}>Iniciar sesión</Action>
              <a className="home-action home-action-secondary" href="#funciona">
                Ver cómo funciona
              </a>
            </div>
          </div>
        </section>

        <section aria-labelledby="steps-title" className="home-section" id="funciona">
          <Reveal className="home-heading">
            <p className="home-eyebrow">Cómo funciona</p>
            <h2 id="steps-title">Tres pasos para ordenar la recolección</h2>
          </Reveal>
          <ol className="home-steps">
            {steps.map((step, i) => (
              <li key={step.title}>
                <Reveal delay={i * 120}>
                  <span aria-hidden="true" className="home-step-icon">
                    <svg fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                      <path d={step.icon} />
                    </svg>
                  </span>
                  <span className="home-step-number">Paso {i + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="map-title" className="home-section home-section-tint" id="mapa">
          <Reveal className="home-heading">
            <p className="home-eyebrow">Mapa de rutas</p>
            <h2 id="map-title">Las rutas, sobre Buenaventura</h2>
            <p>Así se ve el seguimiento: cada camión recorre su ruta sobre el mapa.</p>
          </Reveal>
          <LiveMap />
        </section>

        <section aria-labelledby="profiles-title" className="home-section" id="perfiles">
          <Reveal className="home-heading">
            <p className="home-eyebrow">Perfiles</p>
            <h2 id="profiles-title">Cada perfil ve solo lo que necesita</h2>
            <p>Elige un perfil para ver cómo se organiza su menú.</p>
          </Reveal>
          <Reveal delay={100}>
            <ProfileTabs />
          </Reveal>
        </section>

        <section aria-labelledby="cta-title" className="home-cta">
          <Reveal className="home-cta-inner">
            <div className="home-cta-copy">
              <h2 id="cta-title">
                Empieza a organizar la <span className="home-accent">recolección</span>.
              </h2>
              <p>Entra con la cuenta que te asignó la administración.</p>
            </div>
            <Action onClick={onLogin}>Iniciar sesión</Action>
          </Reveal>
        </section>
      </main>

      <footer className="home-footer" id="contacto">
        <div className="home-footer-main">
          <a aria-label="VINTRA, ir al inicio" className="home-brand" href="#inicio">
            <BrandMark className="home-brand-mark" />
            <span>VINTRA</span>
          </a>
          <p>Gestión y seguimiento de la recolección de residuos sólidos en Buenaventura.</p>
          <div className="home-footer-contact">
            <a href="mailto:contacto@vintra.co">contacto@vintra.co</a>
            <span>Buenaventura, Valle del Cauca, Colombia</span>
          </div>
        </div>
        <p className="home-footer-bottom">© {YEAR} VINTRA · Universidad del Valle</p>
      </footer>
    </div>
  )
}
