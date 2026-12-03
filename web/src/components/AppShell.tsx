import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  BookHeart,
  Brain,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Brand } from "./Brand";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

const navItems: NavItem[] = [
  { to: "/app", label: "Overview", icon: LayoutDashboard },
  { to: "/app/profile", label: "Patient profile", icon: UserRound },
  { to: "/app/memories", label: "Memories", icon: BookHeart },
  { to: "/app/reminders", label: "Reminders & alerts", icon: Bell },
  { to: "/app/caregiver", label: "Care network", icon: UsersRound },
  { to: "/app/assistant", label: "AI assistance", icon: Brain },
  { to: "/app/settings", label: "Settings", icon: Settings2 },
];

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main navigation" className="nav-list">
      {navItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          end={to === "/app"}
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
        >
          <Icon className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
          <span>{label}</span>
          {label === "AI assistance" ? <span className="nav-soon">Preview</span> : null}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const location = useLocation();
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "there";
  const initials = user?.fullName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "S";

  return (
    <div className="app-frame">
      <header className="app-topbar">
        <button className="icon-button mobile-menu-button" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X /> : <Menu />}
        </button>
        <Brand compact />
        <div className="topbar-right">
          <span className="topbar-greeting">Good to see you, {firstName}</span>
          <div className="avatar" aria-label={`Signed in as ${user?.fullName || "SmritiCare user"}`}>{initials}</div>
          <button className="icon-button signout-button" type="button" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="app-layout">
        <aside className="sidebar">
          <div className="sidebar-label">YOUR SPACE</div>
          <Navigation />
          <div className="sidebar-care-card">
            <div className="sidebar-care-icon"><HeartHandshake aria-hidden="true" /></div>
            <p className="sidebar-care-title">Care works better together</p>
            <p className="sidebar-care-copy">Connect with someone you trust in your care network.</p>
            <NavLink to="/app/caregiver" className="sidebar-care-link">Open care network <span aria-hidden="true">↗</span></NavLink>
          </div>
          <div className="sidebar-foot">A little more clarity, every day.</div>
        </aside>

        {menuOpen ? (
          <>
            <button className="mobile-nav-backdrop" type="button" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />
            <aside className="mobile-nav-panel">
              <div className="mobile-nav-heading"><span>YOUR SPACE</span><button className="icon-button" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X /></button></div>
              <Navigation onNavigate={() => setMenuOpen(false)} />
              <button className="mobile-signout" type="button" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</button>
            </aside>
          </>
        ) : null}

        <main className="main-content" key={location.pathname}>
          {children}
        </main>
      </div>
    </div>
  );
}
