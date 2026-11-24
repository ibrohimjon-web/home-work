import {
  BookA,
  BookOpenText,
  ClipboardCheck,
  FolderOpen,
  GraduationCap,
  Headphones,
  House,
  Library,
  Presentation,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Telefonda pastki panelda doim ko'rinadimi */
  primary?: boolean
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Bosh sahifa', icon: House, primary: true },
  { to: '/definitions', label: 'Definitions', icon: BookA, primary: true },
  { to: '/tests', label: 'Testlar', icon: ClipboardCheck, primary: true },
  { to: '/listening', label: 'Listening', icon: Headphones },
  { to: '/presentation', label: 'Presentation', icon: Presentation },
  { to: '/murphy', label: 'Murphy', icon: GraduationCap },
  { to: '/destination', label: 'Destination', icon: Library },
  { to: '/reading', label: 'Reading', icon: BookOpenText, primary: true },
  { to: '/files', label: 'Kerakli fayllar', icon: FolderOpen },
]
