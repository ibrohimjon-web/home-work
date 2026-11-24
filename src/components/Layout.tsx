import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Ellipsis, Monitor, Moon, Settings, Sun, X } from 'lucide-react'
import { Logo } from './Logo'
import { NAV } from './nav'
import { StatusBanner } from './StatusBanner'
import { useTheme } from '@/hooks/useTheme'

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
  }`

function ThemeButton({ compact = false }: { compact?: boolean }) {
  const { mode, cycle } = useTheme()
  const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : Monitor
  const label = mode === 'light' ? 'Yorug‘' : mode === 'dark' ? 'Qorong‘i' : 'Tizim'
  return (
    <button onClick={cycle} className={compact ? 'btn-ghost !p-2' : 'btn-ghost w-full !justify-start'} title={`Mavzu: ${label}`}>
      <Icon size={18} />
      {!compact && <span>Mavzu: {label}</span>}
    </button>
  )
}

export function Layout() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const primary = NAV.filter((n) => n.primary)
  const secondary = NAV.filter((n) => !n.primary)
  const secondaryActive = secondary.some((n) => pathname.startsWith(n.to)) || pathname.startsWith('/settings')

  return (
    <div className="min-h-dvh md:flex">
      {/* Kompyuter: chap menyu */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-4 md:flex dark:border-slate-800 dark:bg-slate-900">
        <NavLink to="/" className="mb-6 flex items-center gap-2.5 px-2">
          <Logo size={36} />
          <div className="leading-tight">
            <div className="font-semibold">HomeWork</div>
            <div className="text-xs text-slate-500">English · Level 4</div>
          </div>
        </NavLink>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={linkCls}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex flex-col gap-1 border-t border-slate-200 pt-3 dark:border-slate-800">
          <NavLink to="/settings" className={linkCls}>
            <Settings size={18} />
            Sozlamalar
          </NavLink>
          <ThemeButton />
        </div>
      </aside>

      {/* Telefon: yuqori sarlavha */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/85 px-4 py-2.5 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/85">
        <NavLink to="/" className="flex items-center gap-2">
          <Logo size={30} />
          <span className="font-semibold">HomeWork</span>
        </NavLink>
        <ThemeButton compact />
      </header>

      <main className="min-w-0 flex-1 pb-24 md:pb-8">
        <StatusBanner />
        <div className="mx-auto max-w-6xl px-4 py-5 md:px-8 md:py-8">
          <Outlet />
        </div>
      </main>

      {/* Telefon: pastki menyu */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-5">
          {primary.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500'}`
              }
            >
              <Icon size={22} />
              {label === 'Bosh sahifa' ? 'Bosh' : label}
            </NavLink>
          ))}
          <button
            onClick={() => setMoreOpen((v) => !v)}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${secondaryActive || moreOpen ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500'}`}
          >
            {moreOpen ? <X size={22} /> : <Ellipsis size={22} />}
            Yana
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-20 bg-slate-900/40 md:hidden" onClick={() => setMoreOpen(false)}>
          <div
            className="card absolute inset-x-3 bottom-20 grid grid-cols-3 gap-2 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            {[...secondary, { to: '/settings', label: 'Sozlamalar', icon: Settings }].map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs font-medium ${
                    isActive ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon size={22} />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
