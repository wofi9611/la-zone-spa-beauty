import React from 'react';
import { Link } from 'react-router-dom';
import { Instagram, MapPin, Phone, Mail, Clock, MessageCircle } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useApp } from './AppContext';
import { buildWhatsAppUrl } from '../lib/format';

export const Footer: React.FC = () => {
  const { settings, bootstrap } = useApp();
  const categories = bootstrap?.categories || [];
  const waDisplay = settings.phone_display || '06 79 64 02 17';
  const waUrl = buildWhatsAppUrl(
    settings.whatsapp || '212679640217',
    'Bonjour La Zone SPA & Beauty, je souhaite obtenir des renseignements sur vos soins et disponibilités.'
  );

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__grid">
          <div>
            <Link to="/" className="nav__brand" style={{ marginBottom: '1.25rem' }}>
              <BrandMark size={38} />
              <span className="nav__brand-text">
                <span className="nav__brand-name">La Zone</span>
                <span className="nav__brand-sub">Spa &amp; Beauty</span>
              </span>
            </Link>
            <p
              style={{
                fontSize: '0.9rem',
                lineHeight: 1.75,
                color: 'rgba(250, 247, 242, 0.72)',
                maxWidth: '34ch',
                marginBottom: '1.5rem',
              }}
            >
              Un sanctuaire exclusivement dédié aux femmes à Sala Al Jadida, où la tradition du hammam
              marocain rencontre l’excellence des soins contemporains.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-gold btn-sm"
                style={{ padding: '0.58rem 1.05rem', gap: '0.45rem' }}
              >
                <MessageCircle size={14} />
                <span>WhatsApp · {waDisplay}</span>
              </a>
              <a
                href={settings.instagram_url || 'https://www.instagram.com/'}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline-light btn-sm"
                style={{ padding: '0.55rem 1rem', gap: '0.45rem' }}
              >
                <Instagram size={14} />
                <span>{settings.instagram_handle || '@lazonespa.beauty'}</span>
              </a>
            </div>
          </div>

          <div>
            <h3 className="footer__heading">La Maison</h3>
            <ul className="footer__list">
              <li><Link to="/">Accueil</Link></li>
              <li><Link to="/prestations">Carte des Prestations</Link></li>
              <li><Link to="/reservation">Réserver en ligne</Link></li>
              <li><Link to="/contact">Contact &amp; Localisation</Link></li>
              <li>
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  Conciergerie WhatsApp
                </a>
              </li>
              <li><Link to="/admin">Espace Administration</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="footer__heading">Univers de Soins</h3>
            <ul className="footer__list">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.slug}>
                  <Link to={`/prestations?cat=${cat.slug}`}>{cat.name}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="footer__heading">Coordonnées</h3>
            <ul className="footer__list">
              <li style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
                <MapPin size={15} style={{ marginTop: '4px', color: 'var(--gold-light)', flexShrink: 0 }} />
                <span>{settings.address}</span>
              </li>
              <li style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                <Phone size={15} style={{ color: 'var(--gold-light)', flexShrink: 0 }} />
                <a href={`tel:${(settings.phone || '').replace(/\s+/g, '')}`}>{settings.phone}</a>
              </li>
              <li style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
                <Mail size={15} style={{ color: 'var(--gold-light)', flexShrink: 0 }} />
                <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </li>
              <li style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
                <Clock size={15} style={{ marginTop: '4px', color: 'var(--gold-light)', flexShrink: 0 }} />
                <span>
                  {settings.hours_summary}
                  <br />
                  <span style={{ color: 'var(--gold-light)', fontSize: '0.82rem' }}>
                    {settings.closed_day_label}
                  </span>
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} La Zone SPA &amp; Beauty · Sala Al Jadida. Tous droits réservés.</span>
          <span>Sanctuaire 100% Femme · Membre du Club La Zone</span>
        </div>
      </div>
    </footer>
  );
};
