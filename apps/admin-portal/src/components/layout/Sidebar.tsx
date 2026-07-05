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
    <aside className="w-56 bg-slate-900 border-r border-slate-800 flex flex-col flex-shrink-0">
      <div className="h-16 flex items-center px-5 border-b border-slate-800">
        <span className="text-amber-400 font-bold text-lg tracking-tight">🚌 BusAdmin</span>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-amber-500/10 text-amber-400'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
