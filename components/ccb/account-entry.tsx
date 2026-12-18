'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowRight, Building2, Check, LogOut, Settings, ShieldCheck, UserRound, Users } from 'lucide-react'
import { agentName } from '@/lib/trust-access/fixtures'

export const demonstrationAccounts = [
  { id: 'creator', title: 'Wealthcrafter', role: 'Creator', detail: 'Instagram insights and creator tools' },
  { id: 'peer', title: 'Ananya Rao', role: 'Creator', detail: 'Professional connections and account activity' },
  { id: 'finedge', title: 'FinEdge India', role: 'Brand', detail: 'Financial technology' },
  { id: 'urbanleaf', title: 'UrbanLeaf Studio', role: 'Brand', detail: 'Lifestyle and consumer products' },
  { id: 'agent', title: agentName, role: 'Agent', detail: 'Independent campaign management' },
] as const

export type DemoAccountId = typeof demonstrationAccounts[number]['id']

export function AccountAuthLayout({ title, description, role, children, wide = false }: {
  title: string; description?: string; role?: string; children: ReactNode; wide?: boolean
}) {
  return <main className="login-screen account-auth">
    <section className={'login-card demo-login-card account-auth-card' + (wide ? ' account-auth-wide' : '')} aria-labelledby="account-auth-title">
      <div className="login-brand"><div className="brand-mark" aria-hidden="true" /><div>
        <div className="brand-title">CCB India</div><div className="brand-subtitle">Creator · Brand · Agent</div>
      </div></div>
      <span className="login-eyebrow">{!role ? 'Local demonstration' : role === 'Account' ? role : role + ' account'}</span>
      <h1 id="account-auth-title">{title}</h1>
      {description && <p>{description}</p>}
      {children}
    </section>
  </main>
}

type RowProps = { title: string; detail: string; role?: string; active?: boolean; icon?: typeof UserRound; className?: string }

export function AccountEntryRow({ title, detail, role, active, icon: Icon = UserRound, href, onClick, className = '' }: RowProps & {
  href?: string; onClick?: () => void
}) {
  const content = <>
    <span className="account-entry-icon"><Icon size={16} aria-hidden="true" /></span>
    <span className="account-entry-copy"><strong>{title}</strong><small>{detail}</small></span>
    {role && <span className="account-entry-role">{role}</span>}
    {active ? <Check size={15} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
  </>
  const classes = 'account-entry-row ' + className
  return href ? <a className={classes} href={href} target={href === '/demo-admin' ? '_self' : undefined}>{content}</a> :
    <button type="button" className={classes} onClick={onClick} aria-current={active ? 'true' : undefined}>{content}</button>
}

export function DemoAccountRows({ current, onSelect }: { current?: DemoAccountId; onSelect: (id: DemoAccountId) => void }) {
  return <div className="account-entry-rows" aria-label="Demonstration accounts">
    {demonstrationAccounts.map(item => <AccountEntryRow key={item.id} title={item.title} detail={item.detail}
      role={item.role} active={current === item.id} icon={item.role === 'Creator' ? UserRound : item.role === 'Brand' ? Building2 : Users}
      onClick={() => onSelect(item.id)} />)}
  </div>
}

export function AccountAccessLinks({ includeCreator = true }: { includeCreator?: boolean }) {
  return <div className="account-entry-rows" aria-label="Registration and sign-in">
    {includeCreator && <AccountEntryRow href="/?sign-in=1" title="Creator sign-in" detail="Use your Creator email and password" />}
    <AccountEntryRow href="/brand-access" title="Brand access" detail="Sign in or request organization access" icon={Building2} />
    <AccountEntryRow href="/agent-access" title="Agent access" detail="Register a demo or sign in to your agency" icon={Users} />
    {process.env.NODE_ENV === 'development' && <AccountEntryRow href="/demo-admin" title="Demo Admin access" detail="Development only · separate reviewer sign-in" icon={ShieldCheck} />}
  </div>
}

export function WorkspaceAccountMenu({ current, name, role, onSelect, onSettings, onLogout }: {
  current: DemoAccountId; name: string; role: string; onSelect: (id: DemoAccountId) => void; onSettings: () => void; onLogout: () => void
}) {
  return <AccountMenu name={name} role={role}>{close=><>
      <section><h2>Switch demo account</h2><DemoAccountRows current={current} onSelect={id => { close(); onSelect(id) }} /></section>
      <section><h2>Registration and sign-in</h2><AccountAccessLinks /></section>
      <section><h2>Account</h2><div className="account-entry-rows">
        <AccountEntryRow title="Settings" detail="Workspace preferences and account access" icon={Settings} onClick={() => { close(); onSettings() }} />
        <AccountEntryRow className="logout-option" title="Log out" detail="End this browser session" icon={LogOut} onClick={() => { close(); onLogout() }} />
      </div></section>
  </>}</AccountMenu>
}


export function AccountMenu({name,role,children}:{name:string;role:string;children:(close:()=>void)=>ReactNode}){
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && menu.current) menu.current.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  const close = () => { if (menu.current) menu.current.open = false }
  return <details className="account-menu" ref={menu} onKeyDown={e => {
    if (e.key === 'Escape' && menu.current?.open) { close(); menu.current.querySelector('summary')?.focus() }
  }}>
    <summary className="icon-button" aria-label="Account and workspace options"><UserRound size={17} /></summary>
    <div className="account-popover account-entry-popover">
      <div className="account-entry-current"><small>Signed in as</small><strong>{name}</strong><span className="account-entry-role">{role}</span></div>
      {children(close)}
    </div>
  </details>
}
