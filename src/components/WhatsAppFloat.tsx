import React from 'react';
import { useApp } from './AppContext';
import { buildWhatsAppUrl } from '../lib/format';

export const WhatsAppFloat: React.FC = () => {
  const { settings } = useApp();
  const displayPhone = settings.phone_display || '06 79 64 02 17';
  const url = buildWhatsAppUrl(
    settings.whatsapp || '212679640217',
    'Bonjour La Zone SPA & Beauty, je souhaiterais réserver ou me renseigner sur un soin.'
  );

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-float"
      aria-label={`Contacter La Zone SPA & Beauty sur WhatsApp au ${displayPhone}`}
      title={`WhatsApp · ${displayPhone}`}
    >
      <svg
        className="whatsapp-float__icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
      <span className="whatsapp-float__label">WhatsApp · {displayPhone}</span>
    </a>
  );
};
