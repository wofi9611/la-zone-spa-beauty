import React, { useEffect } from 'react';
import { X, Clock, Star, Check, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Service } from '../lib/types';
import { formatDuration, formatPrice } from '../lib/format';
import { useApp } from './AppContext';

interface ServiceDetailModalProps {
  service: Service | null;
  onClose: () => void;
}

export const ServiceDetailModal: React.FC<ServiceDetailModalProps> = ({ service, onClose }) => {
  const { addService, isSelected, toggleService } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (!service) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [service, onClose]);

  if (!service) return null;
  const selected = isSelected(service.id);

  const handleBookNow = () => {
    addService(service);
    onClose();
    navigate('/reservation');
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={service.name}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onClose}
          aria-label="Fermer"
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            zIndex: 4,
            width: '38px',
            height: '38px',
            borderRadius: '999px',
            backgroundColor: 'rgba(250, 247, 242, 0.92)',
            color: 'var(--espresso)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--border)',
          }}
        >
          <X size={18} />
        </button>

        <div style={{ aspectRatio: '16 / 9', overflow: 'hidden', backgroundColor: 'var(--champagne)' }}>
          <img
            src={service.image_url || '/images/hero-spa.jpg'}
            alt={service.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div style={{ padding: 'clamp(1.5rem, 3vw, 2.4rem)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
            {service.subcategory && <span className="badge badge-completed">{service.subcategory}</span>}
            {service.is_popular && (
              <span className="badge badge-gold">
                <Sparkles size={11} /> Populaire
              </span>
            )}
            {service.rating && (
              <span className="badge badge-confirmed">
                <Star size={11} fill="currentColor" /> {service.rating.toFixed(1).replace('.', ',')} ({service.reviews_count} avis)
              </span>
            )}
          </div>

          <h2 style={{ fontSize: 'clamp(1.85rem, 3vw, 2.4rem)', marginBottom: '1rem' }}>{service.name}</h2>
          <p style={{ color: 'var(--taupe-dark)', lineHeight: 1.78, marginBottom: '1.75rem' }}>
            {service.description}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '1rem',
              padding: '1.25rem',
              backgroundColor: 'var(--ivory-soft)',
              border: '1px solid var(--border)',
              marginBottom: '1.75rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                Durée du soin
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.3rem', fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
                <Clock size={15} color="var(--gold)" />
                <span>{formatDuration(service.duration_min)}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                Tarif
              </div>
              <div style={{ marginTop: '0.3rem', fontFamily: 'var(--font-display)', fontSize: '1.45rem', color: 'var(--espresso)' }}>
                {formatPrice(service.price_mad, service.price_type)}
              </div>
            </div>
            {service.member_price_mad && (
              <div>
                <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--gold)' }}>
                  Club La Zone (-20%)
                </div>
                <div style={{ marginTop: '0.3rem', fontFamily: 'var(--font-display)', fontSize: '1.45rem', color: 'var(--gold)' }}>
                  {formatPrice(service.member_price_mad)}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem' }}>
            <button className="btn btn-primary" style={{ flex: 1, minWidth: '200px' }} onClick={handleBookNow}>
              Réserver ce soin
            </button>
            <button
              className={`btn ${selected ? 'btn-gold' : 'btn-outline'}`}
              onClick={() => toggleService(service)}
            >
              {selected ? (
                <>
                  <Check size={14} /> Sélectionné
                </>
              ) : (
                'Ajouter à ma sélection'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
