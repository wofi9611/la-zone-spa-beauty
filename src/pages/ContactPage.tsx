import React, { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Instagram, ExternalLink, CheckCircle2 } from 'lucide-react';
import { useApp } from '../components/AppContext';
import { apiFetch } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/format';

const HOURS = [
  { day: 'Lundi', hours: 'Fermé', closed: true },
  { day: 'Mardi', hours: '10h00 – 20h00', closed: false },
  { day: 'Mercredi', hours: '10h00 – 20h00', closed: false },
  { day: 'Jeudi', hours: '10h00 – 20h00', closed: false },
  { day: 'Vendredi', hours: '10h00 – 20h00', closed: false },
  { day: 'Samedi', hours: '10h00 – 20h00', closed: false },
  { day: 'Dimanche', hours: '10h00 – 20h00', closed: false },
];

export const ContactPage: React.FC = () => {
  const { settings, showToast } = useApp();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', subject: 'Renseignement soin', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const todayIndex = new Date().getDay(); // 0=Dim..6=Sam
  const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const todayName = dayNames[todayIndex];

  const waUrl = buildWhatsAppUrl(
    settings.whatsapp,
    'Bonjour La Zone SPA & Beauty, je souhaite échanger avec votre équipe.'
  );

  const mapQuery = encodeURIComponent(settings.map_query || 'Lotissement Maamoura Sala Al Jadida Maroc');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSent(true);
      setForm({ fullName: '', email: '', phone: '', subject: 'Renseignement soin', message: '' });
      showToast('Votre message a bien été envoyé.');
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de l’envoi du message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="overline" style={{ marginBottom: '0.9rem' }}>
            Contact &amp; Accès
          </div>
          <h1 className="display-title" style={{ marginBottom: '0.8rem' }}>
            Rencontrons-nous à <em>Sala Al Jadida</em>
          </h1>
          <p className="lead" style={{ maxWidth: '58ch' }}>
            Notre conciergerie se tient à votre écoute pour composer votre rituel sur mesure, organiser une
            journée bien-être entre amies ou répondre à toute demande particulière.
          </p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container contact-grid">
          <div>
            <div className="overline" style={{ marginBottom: '0.85rem' }}>
              Coordonnées
            </div>
            <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>La Zone SPA &amp; Beauty</h2>

            <div className="info-row">
              <div className="info-row__icon">
                <MapPin size={18} strokeWidth={1.5} />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.2rem' }}>
                  Adresse
                </div>
                <div style={{ color: 'var(--espresso)', fontWeight: 500 }}>{settings.address}</div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.35rem', fontSize: '0.8rem', color: 'var(--gold)' }}
                >
                  Ouvrir dans Google Maps <ExternalLink size={12} />
                </a>
              </div>
            </div>

            <div className="info-row">
              <div className="info-row__icon">
                <Phone size={18} strokeWidth={1.5} />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.2rem' }}>
                  Téléphone &amp; WhatsApp
                </div>
                <a href={`tel:${(settings.phone || '').replace(/\s+/g, '')}`} style={{ color: 'var(--espresso)', fontWeight: 500 }}>
                  {settings.phone}
                </a>
                <div style={{ marginTop: '0.3rem' }}>
                  <a href={waUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.82rem', color: 'var(--gold)' }}>
                    Écrire sur WhatsApp →
                  </a>
                </div>
              </div>
            </div>

            <div className="info-row">
              <div className="info-row__icon">
                <Mail size={18} strokeWidth={1.5} />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.2rem' }}>
                  E-mail
                </div>
                <a href={`mailto:${settings.email}`} style={{ color: 'var(--espresso)', fontWeight: 500 }}>
                  {settings.email}
                </a>
              </div>
            </div>

            <div className="info-row">
              <div className="info-row__icon">
                <Instagram size={18} strokeWidth={1.5} />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.2rem' }}>
                  Instagram
                </div>
                <a
                  href={settings.instagram_url || 'https://www.instagram.com/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--espresso)', fontWeight: 500 }}
                >
                  {settings.instagram_handle || '@lazonespa.beauty'}
                </a>
              </div>
            </div>

            <div className="info-row" style={{ borderBottom: 'none' }}>
              <div className="info-row__icon">
                <Clock size={18} strokeWidth={1.5} />
              </div>
              <div style={{ width: '100%' }}>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)', marginBottom: '0.5rem' }}>
                  Horaires d’ouverture
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {HOURS.map((h) => {
                    const isToday = h.day === todayName;
                    return (
                      <div
                        key={h.day}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.88rem',
                          fontWeight: isToday ? 600 : 400,
                          color: h.closed ? 'var(--taupe)' : isToday ? 'var(--espresso)' : 'var(--chocolate)',
                        }}
                      >
                        <span>
                          {h.day}
                          {isToday && (
                            <span style={{ color: 'var(--gold)', marginLeft: '0.45rem', fontSize: '0.72rem' }}>
                              • Aujourd’hui
                            </span>
                          )}
                        </span>
                        <span>{h.hours}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              padding: 'clamp(1.5rem, 3vw, 2.5rem)',
            }}
          >
            <div className="overline" style={{ marginBottom: '0.75rem' }}>
              Écrivez-nous
            </div>
            <h2 style={{ fontSize: '2rem', marginBottom: '1.25rem' }}>Envoyer un message</h2>

            {sent ? (
              <div
                style={{
                  padding: '2rem',
                  backgroundColor: 'var(--ivory-soft)',
                  border: '1px solid var(--gold-hairline)',
                  textAlign: 'center',
                }}
              >
                <CheckCircle2 size={36} color="var(--gold)" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.65rem', marginBottom: '0.6rem' }}>Message bien reçu</h3>
                <p style={{ color: 'var(--taupe-dark)', marginBottom: '1.4rem' }}>
                  Merci pour votre confiance. Notre équipe vous répondra dans les plus brefs délais.
                </p>
                <button className="btn btn-outline btn-sm" onClick={() => setSent(false)}>
                  Envoyer un autre message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div className="field">
                  <label htmlFor="c-name">Nom &amp; prénom *</label>
                  <input
                    id="c-name"
                    className="input"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Ex. Sarah El Idrissi"
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                  <div className="field">
                    <label htmlFor="c-email">Adresse e-mail *</label>
                    <input
                      id="c-email"
                      type="email"
                      className="input"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="vous@exemple.ma"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="c-phone">Téléphone</label>
                    <input
                      id="c-phone"
                      type="tel"
                      className="input"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="06 XX XX XX XX"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="c-subject">Objet</label>
                  <select
                    id="c-subject"
                    className="select"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  >
                    <option value="Renseignement soin">Renseignement sur un soin</option>
                    <option value="Privatisation / Groupe">Privatisation &amp; journée entre amies</option>
                    <option value="Mariée / Événement">Forfait Mariée &amp; événement</option>
                    <option value="Club La Zone">Avantage membre Club La Zone (-20%)</option>
                    <option value="Autre demande">Autre demande</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="c-msg">Message *</label>
                  <textarea
                    id="c-msg"
                    className="textarea"
                    required
                    minLength={5}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Comment pouvons-nous vous accompagner ?"
                  />
                </div>
                <button className="btn btn-primary" disabled={busy}>
                  {busy ? 'Envoi en cours...' : 'Transmettre mon message'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Google Map embed */}
        <div className="container" style={{ marginTop: '3.5rem' }}>
          <div style={{ border: '1px solid var(--border)', overflow: 'hidden', backgroundColor: 'var(--champagne)' }}>
            <iframe
              title="Localisation La Zone SPA & Beauty - Sala Al Jadida"
              src={`https://maps.google.com/maps?q=${mapQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
              width="100%"
              height="380"
              style={{ border: 0, display: 'block', filter: 'sepia(14%) saturate(85%)' }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>
    </>
  );
};
