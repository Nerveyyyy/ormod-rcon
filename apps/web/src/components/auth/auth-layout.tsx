import type { JSX, ReactNode } from 'react'
import { AuthSidebar } from './auth-sidebar'
import { AuthPreviewDashboard } from './auth-preview-dashboard'
import './auth.css'

interface Props {
  children: ReactNode
}

export const AuthLayout = ({ children }: Props): JSX.Element => {
  return (
    <div className="auth-shell">
      <div className="auth-shell-grid" aria-hidden="true" />
      <AuthSidebar />
      <main className="auth-shell-stage">
        <AuthPreviewDashboard />
        <div className="auth-shell-foreground">{children}</div>
      </main>
    </div>
  )
}
