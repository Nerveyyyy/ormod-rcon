import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'
import { Brand } from '@/components/layout/brand'

export const AuthSidebar = (): JSX.Element => {
  return (
    <aside className="auth-sidebar">
      <div className="auth-sidebar-logo">
        <div className="auth-sidebar-logo-mark">
          <img src="/logo.svg" alt="" />
        </div>
        <Brand className="auth-sidebar-logo-name" separatorClassName="sep" />
      </div>

      <div className="auth-sidebar-headline">
        <p className="auth-sidebar-tagline">
          {m.auth_sidebar_tagline_1()}
          <span>{m.auth_sidebar_tagline_2()}</span>
          <span>{m.auth_sidebar_tagline_3()}</span>
        </p>

        <ul className="auth-sidebar-features">
          <li>{m.auth_sidebar_feature_monitoring()}</li>
          <li>{m.auth_sidebar_feature_players()}</li>
          <li>{m.auth_sidebar_feature_bans()}</li>
          <li>{m.auth_sidebar_feature_schedules()}</li>
        </ul>
      </div>

      <div className="auth-sidebar-version">v{__APP_VERSION__}</div>
    </aside>
  )
}
