import type { ReactNode } from 'react'
import { dateLong } from '../format'
import { Icon } from '../icons'
import { navFor, screenTitle, type NavItem, type Screen } from '../navigation'
import type { AuthUser } from '../types'

interface ShellProps {
  auth: AuthUser
  screen: Screen
  onNavigate: (screen: Screen) => void
  onLogout: () => void
  children: ReactNode
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand${compact ? ' brand-compact' : ''}`}>
      <span className="brand-short" aria-hidden="true">HH</span>
      <span className="brand-name">Hiphop</span>
      <span className="brand-sub">ANGKRINGAN</span>
    </div>
  )
}

function NavButton({ item, active, onClick, mobile = false }: {
  item: NavItem
  active: boolean
  onClick: () => void
  mobile?: boolean
}) {
  return (
    <button
      type="button"
      className={`${mobile ? 'bottom-nav-item' : 'sidebar-link'}${active ? ' is-active' : ''}`}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={item.label}
    >
      <Icon name={item.icon} size={mobile ? 20 : 17} />
      <span>{mobile ? (item.short ?? item.label) : item.label}</span>
    </button>
  )
}

export function Shell({ auth, screen, onNavigate, onLogout, children }: ShellProps) {
  const items = navFor(auth.role)
  const roleLabel = auth.role === 'owner' ? 'Owner' : 'Kasir'
  const title = screenTitle(screen)
  const todayLabel = dateLong(new Date().toISOString())
  const activeOf = (item: NavItem) => screen === item.screen
    || (item.screen === 'menu' && screen === 'menu-form')
    || (item.screen === 'users' && screen === 'user-form')

  const mobileItems: NavItem[] = auth.role === 'owner'
    ? items
    : [...items, { screen: 'settings' as Screen, label: 'Pengaturan', icon: 'settings' }]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <p className="sidebar-section">{roleLabel}</p>
        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {items.map((item) => (
            <NavButton key={item.screen} item={item} active={activeOf(item)} onClick={() => onNavigate(item.screen)} />
          ))}
        </nav>
        <div className="sidebar-bottom">
          <NavButton
            item={{ screen: 'settings', label: 'Pengaturan', icon: 'settings' }}
            active={screen === 'settings'}
            onClick={() => onNavigate('settings')}
          />
          <div className="user-card">
            <span className="avatar"><Icon name="user" size={17} /></span>
            <span className="user-meta">
              <strong>{auth.name}</strong>
              <small>{roleLabel}</small>
            </span>
            <button type="button" className="icon-button logout-button" onClick={onLogout} aria-label="Keluar" title="Keluar">
              <Icon name="logout" size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="desktop-header">
          <div className="desktop-header-left">
            <span className="desktop-header-store">Angkringan Hiphop</span>
            <span className="desktop-header-sep" aria-hidden="true">/</span>
            <strong className="desktop-header-title">{title}</strong>
          </div>
          <div className="desktop-header-right">
            <span className="desktop-header-date">
              <Icon name="calendar" size={14} />
              <span>{todayLabel}</span>
            </span>
            <button
              type="button"
              className="desktop-header-user"
              onClick={() => onNavigate('settings')}
              title="Buka Pengaturan"
            >
              <span className="desktop-header-avatar"><Icon name="user" size={14} /></span>
              <span className="desktop-header-user-text">
                <strong>{auth.name}</strong>
                <small>{roleLabel}</small>
              </span>
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={onLogout}
              aria-label="Keluar"
              title="Keluar"
            >
              <Icon name="logout" size={16} />
            </button>
          </div>
        </header>
        <header className="mobile-header">
          <Brand compact />
          <div className="mobile-header-actions">
            <button type="button" className="role-chip" onClick={() => onNavigate('settings')}>{roleLabel}</button>
            <button type="button" className="icon-button mobile-logout" onClick={onLogout} aria-label="Keluar" title="Keluar">
              <Icon name="logout" size={16} />
            </button>
          </div>
        </header>
        <main className="content">
          {children}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Navigasi bawah">
        {mobileItems.map((item) => (
          <NavButton key={item.screen} item={item} active={activeOf(item)} onClick={() => onNavigate(item.screen)} mobile />
        ))}
      </nav>
    </div>
  )
}
