import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Bus, Users, Map, GraduationCap,
  Calendar, FileText, AlertTriangle, Settings,
} from 'lucide-react'

const links = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/buses',     icon: Bus,             label: 'Buses' },
  { to: '/drivers',   icon: Users,           label: 'Drivers' },
  { to: '/routes',    icon: Map,             label: 'Routes' },
  { to: '/students',  icon: GraduationCap,   label: 'Students' },
  { to: '/schedules', icon: Calendar,        label: 'Schedules' },
  { to: '/logs',      icon: FileText,        label: 'Gate Logs' },
  { to: '/penalties', icon: AlertTriangle,   label: 'Penalties' },
  { to: '/settings',  icon: Settings,        label: 'Settings' },
]

export default function Sidebar() {
  return (
    <aside className="w-60 bg-ink-800 border-r border-ink-500 flex flex-col flex-shrink-0">
      <div className="h-16 flex items-center px-6 border-b border-ink-500">
        <span className="text-lg">🚌</span>
        <span className="font-display text-[15px] tracking-tight luxe-metal-text ml-2.5">
          BusAdmin
        </span>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-0.5 overflow-y-auto">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors duration-150 ${
                isActive
                  ? 'bg-ink-600 text-gold-300 font-medium'
                  : 'text-platinum-500 hover:bg-ink-700 hover:text-platinum-200'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {/* Gold marker rather than a gold fill — the accent stays a
                    sliver, so it still reads as an accent at nine items. */}
                <span
                  className={`absolute left-0 top-1/2 -translate-y-1/2 w-[2px] rounded-full bg-gold-400 transition-all duration-200 ${
                    isActive ? 'h-5 opacity-100' : 'h-0 opacity-0'
                  }`}
                />
                <Icon size={16} className={isActive ? 'text-gold-400' : ''} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-6 py-5 border-t border-ink-500">
        <div className="luxe-eyebrow">Est. Fleet</div>
        <div className="font-display text-platinum-300 text-sm mt-1">23 Coaches</div>
      </div>
    </aside>
  )
}
