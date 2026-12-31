import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Clock, Star, Check, ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Service } from '../lib/types';
import { formatDuration, formatPrice } from '../lib/format';
import { useApp } from '../components/AppContext';
import { ServiceDetailModal } from '../components/ServiceDetailModal';

export const ServicesPage: React.FC = () => {
  const {
    bootstrap,
    selectedServices,
    toggleService,
    addService,
    isSelected,
    totalDuration,
    totalPrice,
    isClubMember,
    setIsClubMember,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyPopular, setOnlyPopular] = useState(false);
  const [detailService, setDetailService] = useState<Service | null>(null);

  const activeCategory = searchParams.get('cat') || 'all';
  const categories = bootstrap?.categories || [];

  useEffect(() => {
    setLoading(true);
    apiFetch<{ services: Service[] }>('/api/services')
      .then((res) => setServices(res.services))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const setCategory = (slug: string) => {
    const next = new URLSearchParams(searchParams);
    if (slug === 'all') next.delete('cat');
    else next.set('cat', slug);
    setSearchParams(next);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (activeCategory !== 'all' && s.category_slug !== activeCategory) return false;
      if (onlyPopular && !s.is_popular) return false;
      if (q) {
        const hay = `${s.name} ${s.description} ${s.subcategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [services, activeCategory, onlyPopular, search]);

  // Group filtered services by category -> subcategory for refined editorial browsing
  const grouped = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const svc of filtered) {
      const key = svc.subcategory || 'Autres prestations';
      const arr = map.get(key) || [];
      arr.push(svc);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const activeCatObj = categories.find((c) => c.slug === activeCategory);

  const handleDirectBook = (service: Service) => {
    addService(service);
    navigate('/reservation');
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="overline" style={{ marginBottom: '0.9rem' }}>
            Carte des Soins &amp; Tarifs
          </div>
          <h1 className="display-title" style={{ fontSize: 'var(--text-2xl)', marginBottom: '0.9rem' }}>
            {activeCatObj ? activeCatObj.name : <>Toutes nos <em>prestations</em></>}
          </h1>
          <p className="lead" style={{ maxWidth: '62ch' }}>
            {activeCatObj
              ? activeCatObj.description
              : 'Sélectionnez un ou plusieurs soins pour composer votre parenthèse sur mesure et réserver instantanément votre créneau.'}
          </p>
        </div>
      </section>

      <div className="catalog-toolbar">
        <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="cat-pills" role="tablist" aria-label="Catégories de prestations">
            <button
              role="tab"
              aria-selected={activeCategory === 'all'}
              className={`cat-pill ${activeCategory === 'all' ? 'is-active' : ''}`}
              onClick={() => setCategory('all')}
            >
              Tout ({services.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.slug}
                role="tab"
                aria-selected={activeCategory === cat.slug}
                className={`cat-pill ${activeCategory === cat.slug ? 'is-active' : ''}`}
                onClick={() => setCategory(cat.slug)}
              >
                {cat.short_name}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: '14px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--taupe)',
                }}
              />
              <input
                type="search"
                className="input"
                style={{ paddingLeft: '2.5rem', paddingBlock: '0.62rem', fontSize: '0.88rem' }}
                placeholder="Rechercher un soin (hammam, massage, BIAB, Kuo's...)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
              <button
                className={`cat-pill ${onlyPopular ? 'is-active' : ''}`}
                onClick={() => setOnlyPopular((v) => !v)}
              >
                <Sparkles size={11} style={{ display: 'inline', marginRight: '4px' }} />
                Populaires
              </button>
              <button
                className={`cat-pill ${isClubMember ? 'is-active' : ''}`}
                onClick={() => setIsClubMember(!isClubMember)}
                title="Afficher les tarifs préférentiels Club La Zone (-20% sur les Hammams)"
              >
                Membre Club −20%
              </button>
              <span style={{ fontSize: '0.78rem', color: 'var(--taupe)' }}>
                {filtered.length} résultat{filtered.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      <section className="section-tight" style={{ paddingBottom: selectedServices.length > 0 ? '8rem' : '5rem' }}>
        <div className="container">
          {loading ? (
            <div style={{ paddingBlock: '5rem', textAlign: 'center', color: 'var(--taupe)' }}>
              Chargement de la carte des soins...
            </div>
          ) : grouped.length === 0 ? (
            <div style={{ paddingBlock: '5rem', textAlign: 'center' }}>
              <h2 style={{ fontSize: '1.8rem', marginBottom: '0.75rem' }}>Aucun soin trouvé</h2>
              <p style={{ color: 'var(--taupe-dark)', marginBottom: '1.5rem' }}>
                Essayez d’effacer votre recherche ou de parcourir une autre catégorie.
              </p>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setSearch('');
                  setOnlyPopular(false);
                  setCategory('all');
                }}
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3.5rem' }}>
              {grouped.map(([subcat, items]) => (
                <div key={subcat}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      paddingBottom: '0.85rem',
                      marginBottom: '1.6rem',
                      borderBottom: '1px solid var(--border-strong)',
                    }}
                  >
                    <h2 style={{ fontSize: 'clamp(1.6rem, 2.5vw, 2.1rem)' }}>{subcat}</h2>
                    <span style={{ fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                      {items.length} soin{items.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="services-grid">
                    {items.map((service) => {
                      const selected = isSelected(service.id);
                      const displayPrice =
                        isClubMember && service.member_price_mad ? service.member_price_mad : service.price_mad;
                      return (
                        <article key={service.id} className={`svc-card ${selected ? 'is-selected' : ''}`}>
                          <div className="svc-card__media" onClick={() => setDetailService(service)}>
                            <img src={service.image_url} alt={service.name} loading="lazy" />
                            <div className="svc-card__badges">
                              {service.is_popular && (
                                <span className="badge badge-gold">
                                  <Sparkles size={10} /> Populaire
                                </span>
                              )}
                              {service.rating && (
                                <span
                                  className="badge"
                                  style={{ backgroundColor: 'rgba(33,23,18,0.75)', color: 'var(--ivory)' }}
                                >
                                  <Star size={10} fill="currentColor" color="var(--gold-light)" />{' '}
                                  {service.rating.toFixed(1).replace('.', ',')}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="svc-card__body">
                            <div className="svc-card__sub">{service.subcategory}</div>
                            <h3 className="svc-card__title" onClick={() => setDetailService(service)}>
                              {service.name}
                            </h3>
                            <p className="svc-card__desc">{service.description}</p>

                            <div className="svc-card__meta">
                              <span className="svc-card__duration">
                                <Clock size={14} color="var(--gold)" />
                                {formatDuration(service.duration_min)}
                              </span>
                              <div className="svc-card__price-wrap">
                                <span className="svc-card__price">
                                  {formatPrice(displayPrice, service.price_type)}
                                </span>
                                {service.member_price_mad && !isClubMember && (
                                  <span className="svc-card__member">
                                    Club : {formatPrice(service.member_price_mad)}
                                  </span>
                                )}
                                {service.member_price_mad && isClubMember && (
                                  <span className="svc-card__member" style={{ textDecoration: 'line-through', opacity: 0.7 }}>
                                    Tarif normal : {formatPrice(service.price_mad)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="svc-card__actions">
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => handleDirectBook(service)}
                              >
                                Réserver
                              </button>
                              <button
                                className={`btn btn-sm ${selected ? 'btn-gold' : 'btn-outline'}`}
                                onClick={() => toggleService(service)}
                                title={selected ? 'Retirer' : 'Ajouter à ma sélection'}
                              >
                                {selected ? <Check size={14} /> : '+'}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {selectedServices.length > 0 && (
        <div className="selection-tray" role="region" aria-label="Sélection en cours">
          <div>
            <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--gold-light)' }}>
              {selectedServices.length} soin{selectedServices.length > 1 ? 's' : ''} · {formatDuration(totalDuration)}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', lineHeight: 1.1 }}>
              {formatPrice(totalPrice)}
            </div>
          </div>
          <Link to="/reservation" className="btn btn-gold btn-sm">
            <span>Continuer</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      <ServiceDetailModal service={detailService} onClose={() => setDetailService(null)} />
    </>
  );
};
