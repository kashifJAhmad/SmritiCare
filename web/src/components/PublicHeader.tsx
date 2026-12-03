import { Link, NavLink } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Brand } from "./Brand";

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Brand />
        <nav className="public-links" aria-label="Site navigation">
          <a href="#care-tools">Care tools</a>
          <a href="#how-it-works">How it works</a>
          <NavLink to="/login" className="public-login">Sign in</NavLink>
          <Link to="/register" className="button button-primary button-header">Get started <span aria-hidden="true">→</span></Link>
        </nav>
        <button className="icon-button public-menu-button" type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open ? (
        <nav className="public-mobile-links" aria-label="Mobile site navigation">
          <a href="#care-tools" onClick={() => setOpen(false)}>Care tools</a>
          <a href="#how-it-works" onClick={() => setOpen(false)}>How it works</a>
          <Link to="/login" onClick={() => setOpen(false)}>Sign in</Link>
          <Link to="/register" className="button button-primary" onClick={() => setOpen(false)}>Get started</Link>
        </nav>
      ) : null}
    </header>
  );
}
