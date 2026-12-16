import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  BookHeart,
  Brain,
  CalendarDays,
  HeartHandshake,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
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
  { to: "/app", label: "Home", icon: LayoutDashboard },
  { to: "/app/profile", label: "Patient profile", icon: UserRound },
  { to: "/app/memories", label: "Memories", icon: BookHeart },
  { to: "/app/reminders", label: "Reminders & alerts", icon: Bell },
  { to: "/app/caregiver", label: "Care network", icon: UsersRound },
  { to: "/app/location", label: "Patient location", icon: MapPin },
  { to: "/app/assistant", label: "AI assistance", icon: Brain },
  { to: "/app/settings", label: "Settings", icon: Settings2 },
];

const mobileNavItems: NavItem[] = [
  { to: "/app", label: "Home", icon: Home },
  { to: "/app/reminders", label: "Schedule", icon: CalendarDays },
  { to: "/app/memories", label: "Memory", icon: BookHeart },
  { to: "/app/profile", label: "Profile", icon: UserRound },
];

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  return (
    <nav aria-label="Main navigation" className="nav-list">
      {navItems.filter(({ to }) => to !== "/app/location" || user?.role === "CAREGIVER").map(({ to, label, icon: Icon }) => (
        <NavLink
          end={to === "/app"}
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
        >
          <Icon className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
          <span>{label === "Patient profile" && user?.role === "CAREGIVER" ? "Caregiver profile" : label}</span>
          {label === "AI assistance" ? <span className="nav-soon">Preview</span> : null}
        </NavLink>
      ))}
    </nav>
  );
}

function MobileBottomNavigation({ onMore, expanded }: { onMore: () => void; expanded: boolean }) {
  return (
    <nav aria-label="Primary navigation" className="mobile-tab-bar">
      {mobileNavItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          end={to === "/app"}
          key={to}
          to={to}
          className={({ isActive }) => `mobile-tab-link${isActive ? " mobile-tab-link-active" : ""}`}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
      <button type="button" className={`mobile-tab-link${expanded ? " mobile-tab-link-active" : ""}`} onClick={onMore} aria-expanded={expanded} aria-label="More pages">
        {expanded ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        <span>More</span>
      </button>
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
        <Brand compact />
        <div className="topbar-right">
          <span className="topbar-greeting">Good to see you, {firstName}</span>
          <NavLink to="/app/profile" className="avatar" aria-label={`Open profile for ${user?.fullName || "SmritiCare user"}`}>{initials}</NavLink>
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
            <aside className="mobile-nav-panel" aria-label="More SmritiCare pages">
              <div className="mobile-nav-heading"><span>MORE OF YOUR SPACE</span><button className="icon-button" type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X /></button></div>
              <Navigation onNavigate={() => setMenuOpen(false)} />
              <button className="mobile-signout" type="button" onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</button>
            </aside>
          </>
        ) : null}

        <main className="main-content" key={location.pathname}>
          {children}
        </main>
      </div>
      <MobileBottomNavigation onMore={() => setMenuOpen((open) => !open)} expanded={menuOpen} />
    </div>
  );
}
