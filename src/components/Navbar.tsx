import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, CalendarCheck, ArrowRight, MessageCircle } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useApp } from './AppContext';
import { buildWhatsAppUrl } from '../lib/format';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { selectedServices, settings } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHome = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const solid = !isHome || scrolled;
  const waUrl = buildWhatsAppUrl(
    settings.whatsapp || '212679640217',
    'Bonjour La Zone SPA & Beauty, je souhaite obtenir des renseignements ou réserver un soin.'
  );
  const waDisplay = settings.phone_display || '06 79 64 02 17';

  return (
    <>
      <header className={`nav ${solid ? 'nav--solid' : 'nav--transparent'}`}>
        <div className="container nav__inner">
          <Link to="/" className="nav__brand" aria-label="La Zone SPA & Beauty - Accueil">
            <BrandMark size={34} />
            <span className="nav__brand-text">
              <span className="nav__brand-name">La Zone</span>
              <span className="nav__brand-sub">Spa &amp; Beauty</span>
            </span>
          </Link>

          <nav className="nav__links" aria-label="Navigation principale">
            <NavLink to="/" end className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}>
              Accueil
            </NavLink>
            <NavLink to="/prestations" className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}>
              Prestations
            </NavLink>
            <Link to="/#experience" className="nav__link">
              L’Expérience
            </Link>
            <NavLink to="/contact" className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}>
              Contact
            </NavLink>
            <NavLink to="/admin" className={({ isActive }) => `nav__link ${isActive ? 'is-active' : ''}`}>
              Admin
            </NavLink>
          </nav>

          <div className="nav__actions">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nav__wa-btn"
              title={`Contacter sur WhatsApp : ${waDisplay}`}
              aria-label={`Contacter sur WhatsApp au ${waDisplay}`}
            >
              <MessageCircle size={14} strokeWidth={1.7} />
              <span className="nav__wa-label">{waDisplay}</span>
            </a>
            {selectedServices.length > 0 && (
              <Link to="/reservation" className="nav__cart-pill" title="Voir ma sélection">
                <CalendarCheck size={14} />
                <span>{selectedServices.length}</span>
              </Link>
            )}
            <Link
              to="/reservation"
              className={`btn btn-sm nav__desktop-cta ${solid ? 'btn-primary' : 'btn-ivory'}`}
            >
              Réserver
            </Link>
            <button
              className="nav__burger"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <Menu size={24} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Menu mobile">
          <div className="mobile-drawer__top">
            <Link to="/" className="nav__brand">
              <BrandMark size={34} />
              <span className="nav__brand-text">
                <span className="nav__brand-name">La Zone</span>
                <span className="nav__brand-sub">Spa &amp; Beauty</span>
              </span>
            </Link>
            <button onClick={() => setMobileOpen(false)} aria-label="Fermer le menu" style={{ color: 'var(--ivory)' }}>
              <X size={28} strokeWidth={1.4} />
            </button>
          </div>

          <div className="mobile-drawer__links">
            <Link to="/" className="mobile-drawer__link">
              <span>Accueil</span>
              <ArrowRight size={20} strokeWidth={1.2} />
            </Link>
            <Link to="/prestations" className="mobile-drawer__link">
              <span>Nos Prestations</span>
              <ArrowRight size={20} strokeWidth={1.2} />
            </Link>
            <Link to="/reservation" className="mobile-drawer__link">
              <span>Réserver{selectedServices.length > 0 ? ` (${selectedServices.length})` : ''}</span>
              <ArrowRight size={20} strokeWidth={1.2} />
            </Link>
            <Link to="/contact" className="mobile-drawer__link">
              <span>Contact &amp; Accès</span>
              <ArrowRight size={20} strokeWidth={1.2} />
            </Link>
            <Link to="/admin" className="mobile-drawer__link" style={{ fontSize: '1.6rem', opacity: 0.78 }}>
              <span>Espace Admin</span>
              <ArrowRight size={18} strokeWidth={1.2} />
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem', opacity: 0.9 }}>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-gold btn-sm"
              style={{ alignSelf: 'flex-start', marginBottom: '0.35rem' }}
            >
              <MessageCircle size={15} />
              <span>WhatsApp · {waDisplay}</span>
            </a>
            <div style={{ opacity: 0.78 }}>{settings.hours_summary} · {settings.closed_day_label}</div>
            <div style={{ opacity: 0.78 }}>{settings.address}</div>
          </div>
        </div>
      )}
    </>
  );
};
