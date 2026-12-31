import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Star, Clock, Sparkles, Instagram, Check, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../components/AppContext';
import { Reveal } from '../components/Reveal';
import { ServiceDetailModal } from '../components/ServiceDetailModal';
import type { Service } from '../lib/types';
import { formatDuration, formatPrice } from '../lib/format';
import { apiFetch } from '../lib/api';

const HERO_SLIDES = [
  {
    src: '/images/hero-slides/slide-4.jpg',
    alt: 'Massage relaxant à la lueur des bougies',
    position: 'center 35%',
  },
  {
    src: '/images/hero-slides/slide-5.jpg',
    alt: 'Soin du visage et masque au ghassoul sur mesure',
    position: 'center 30%',
  },
  {
    src: '/images/hero-slides/slide-6.jpg',
    alt: 'Beauté du regard & soins esthétiques de précision',
    position: 'center 35%',
  },
];

const INSTAGRAM_TILES = [
  { src: '/images/venue/salon-detente-the.jpg', caption: 'Moment thé & détente entre amies en peignoir' },
  { src: '/images/cat-facial.jpg', caption: 'Soin du visage & masque purifiant sur mesure' },
  { src: '/images/cat-massage.jpg', caption: 'Massage relaxant à la lueur des bougies' },
  { src: '/images/cat-hair.jpg', caption: 'Rituel capillaire & massage crânien apaisant' },
  { src: '/images/cat-nails.jpg', caption: 'Manucure soignée & finition naturelle' },
  { src: '/images/venue/lounge-pedicure.jpg', caption: 'Notre lounge manucure & pédicure à Sala Al Jadida' },
];

export const HomePage: React.FC = () => {
  const { bootstrap, settings, addService, isSelected, toggleService, refreshBootstrap, showToast } = useApp();
  const navigate = useNavigate();
  const [activeService, setActiveService] = useState<Service | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; caption: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState({ authorName: '', rating: 5, text: '', context: '' });
  const [reviewBusy, setReviewBusy] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  const prevSlide = () => setHeroIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const nextSlide = () => setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);

  const categories = bootstrap?.categories || [];
  const popularServices = bootstrap?.popularServices || [];
  const reviews = bootstrap?.reviews || [];
  const stats = bootstrap?.stats || { total_services: 91, total_staff: 9, rating: 4.6, reviews_total: 81 };

  const handleBookQuick = (service: Service) => {
    addService(service);
    navigate('/reservation');
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewBusy(true);
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(reviewForm),
      });
      setReviewForm({ authorName: '', rating: 5, text: '', context: '' });
      setReviewOpen(false);
      await refreshBootstrap();
      showToast('Merci chaleureusement pour votre précieux avis !');
    } catch (err: any) {
      showToast(err.message || 'Impossible d’enregistrer votre avis.');
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <>
      {/* 1. HERO IMMERSIF AVEC DIAPORAMA */}
      <section className="hero">
        <div className="hero__media">
          {HERO_SLIDES.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              alt={slide.alt}
              className={`hero__img hero__slide ${idx === heroIndex ? 'is-active' : ''}`}
              style={{ objectPosition: slide.position }}
            />
          ))}
        </div>
        <div className="hero__scrim" />

        <div className="hero__slider-controls" aria-label="Contrôles du diaporama">
          <button
            type="button"
            className="hero__arrow"
            onClick={prevSlide}
            aria-label="Photo précédente"
          >
            <ChevronLeft size={18} strokeWidth={1.5} />
          </button>
          <div className="hero__dots" role="tablist" aria-label="Sélectionner une image">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                role="tab"
                aria-selected={idx === heroIndex}
                aria-label={`Image ${idx + 1}`}
                className={`hero__dot ${idx === heroIndex ? 'is-active' : ''}`}
                onClick={() => setHeroIndex(idx)}
              />
            ))}
          </div>
          <button
            type="button"
            className="hero__arrow"
            onClick={nextSlide}
            aria-label="Photo suivante"
          >
            <ChevronRight size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="container hero__content">
          <div className="overline hero__overline">
            Sala Al Jadida · Sanctuaire 100% Femme
          </div>
          <h1 className="hero__title">
            L’art du <em>bien<span className="hero__hyphen">-</span>être</em>,
            <br />
            élevé au rang de rituel
          </h1>
          <p className="hero__subtitle">
            À l’abri du rythme du quotidien, La Zone SPA &amp; Beauty vous ouvre les portes d’une
            parenthèse d’exception : hammam marocain traditionnel et royal, massages enveloppants,
            haute esthétique du visage et rituels de beauté sur mesure.
          </p>
          <div className="hero__actions">
            <Link to="/reservation" className="btn btn-ivory">
              <span>Réserver un soin</span>
              <ArrowRight size={15} strokeWidth={1.6} />
            </Link>
            <Link to="/prestations" className="btn btn-outline-light">
              Découvrir la carte
            </Link>
          </div>

          <div className="hero__meta">
            <div>
              <div className="hero__meta-label">Note Clientes</div>
              <div className="hero__meta-val">
                {stats.rating.toFixed(1).replace('.', ',')} / 5 · {stats.reviews_total} avis
              </div>
            </div>
            <div>
              <div className="hero__meta-label">La Carte</div>
              <div className="hero__meta-val">{stats.total_services} soins &amp; rituels</div>
            </div>
            <div>
              <div className="hero__meta-label">Horaires</div>
              <div className="hero__meta-val">Mar – Dim · 10h – 20h</div>
            </div>
            <div>
              <div className="hero__meta-label">Privilège Club</div>
              <div className="hero__meta-val">−20% sur nos hammams</div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PRÉSENTATION DE L'ÉTABLISSEMENT */}
      <section className="section">
        <div className="container split-grid">
          <Reveal className="split-media">
            <div className="split-media__frame">
              <img
                src="/images/venue/accueil-lumineux.jpg"
                alt="Intérieur lumineux de La Zone SPA & Beauty à Sala Al Jadida"
              />
            </div>
            <div className="split-media__badge">
              <div className="split-media__badge-num">100%</div>
              <div className="split-media__badge-label">Espace dédié aux femmes</div>
            </div>
          </Reveal>

          <Reveal delay={1}>
            <div className="overline" style={{ marginBottom: '1.1rem' }}>
              La Maison
            </div>
            <h2 className="display-title" style={{ marginBottom: '1.5rem' }}>
              Un havre de paix pensé pour <em>sublimer</em> chaque instant
            </h2>
            <hr className="gold-rule" style={{ marginBottom: '1.6rem' }} />
            <p className="lead" style={{ marginBottom: '1.25rem' }}>
              Situé au cœur du Lotissement Maamoura à Sala Al Jadida, <strong>La Zone SPA &amp; Beauty</strong>{' '}
              conjugue l’authenticité des rituels marocains et la finesse des protocoles esthétiques contemporains
              dans une atmosphère feutrée, baignée de tons champagne, ivoire et bois sombre.
            </p>
            <p style={{ color: 'var(--taupe-dark)', lineHeight: 1.75, marginBottom: '2rem' }}>
              De l’accueil chaleureux de Nabila et Habiba au savoir-faire reconnu de nos praticiennes — Loubna,
              Fatima Ezzahra, Imane, Amal, Souad, Radia et Binta — chaque geste est pensé pour vous offrir une
              détente absolue et des résultats visibles. Les membres du <strong>Club La Zone</strong> bénéficient
              d’un tarif privilégié de <strong>−20%</strong> sur l’ensemble de nos rituels hammam.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
              <Link to="/reservation" className="btn btn-primary">
                Réserver ma parenthèse
              </Link>
              <Link to="/contact" className="btn btn-ghost">
                Nous rendre visite
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 3. UNIVERS / CATÉGORIES */}
      <section className="section section-champagne">
        <div className="container">
          <div className="section-head">
            <Reveal>
              <div className="overline" style={{ marginBottom: '0.9rem' }}>
                Nos Prestations
              </div>
              <h2 className="display-title">
                Huit univers de <em>soins</em> &amp; de sérénité
              </h2>
            </Reveal>
            <Reveal delay={1}>
              <Link to="/prestations" className="btn btn-outline">
                Voir les {stats.total_services} prestations
              </Link>
            </Reveal>
          </div>

          <div className="categories-grid">
            {categories.map((cat, idx) => (
              <Reveal key={cat.slug} delay={(idx % 4) as 0 | 1 | 2 | 3}>
                <Link to={`/prestations?cat=${cat.slug}`} className="cat-card" style={{ height: '100%' }}>
                  <div className="cat-card__media">
                    <img src={cat.image_url} alt={cat.name} loading="lazy" />
                    <span className="cat-card__count">
                      {cat.services_count || 0} soin{(cat.services_count || 0) > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="cat-card__body">
                    <h3 className="cat-card__title">{cat.name}</h3>
                    <p className="cat-card__desc">{cat.description}</p>
                    <div className="cat-card__foot">
                      <span>Explorer</span>
                      <ArrowRight size={14} strokeWidth={1.5} />
                    </div>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. L'EXPÉRIENCE & LE SANCTUAIRE */}
      <section id="experience" className="section section-dark">
        <div className="container">
          <div className="split-grid">
            <Reveal>
              <div className="overline" style={{ marginBottom: '1rem', color: 'var(--gold-light)' }}>
                L’Expérience La Zone
              </div>
              <h2 className="display-title" style={{ marginBottom: '1.5rem' }}>
                Une évasion <em>sensorielle</em> hors du temps
              </h2>
              <p className="lead" style={{ marginBottom: '1.5rem' }}>
                Jasmin &amp; Vanille, Panna Cotta, Caramel Macchiato ou Fleur d’Orient : chaque parcours
                signature débute par le choix de votre univers olfactif. La vapeur enveloppante du hammam,
                le massage en cabine et une infusion servie dans notre salon achèvent de suspendre le temps.
              </p>
              <Link to="/reservation" className="btn btn-gold">
                Composer mon rituel
              </Link>
            </Reveal>

            <Reveal delay={1}>
              <div className="split-media__frame" style={{ border: '1px solid var(--gold-hairline)' }}>
                <img
                  src="/images/venue/salon-experience.jpg"
                  alt="Le salon La Zone SPA & Beauty à Sala Al Jadida"
                  loading="lazy"
                />
              </div>
            </Reveal>
          </div>

          <div className="pillars-grid">
            <Reveal className="pillar-card">
              <div className="pillar-card__num">01</div>
              <h3 className="pillar-card__title">Rituels Authentiques</h3>
              <p className="pillar-card__text">
                Savon noir parfumé, tabrima traditionnelle, henné, gommage au café ou au gant de crin et
                enveloppement à l’argile issus de la grande tradition marocaine.
              </p>
            </Reveal>
            <Reveal className="pillar-card" delay={1}>
              <div className="pillar-card__num">02</div>
              <h3 className="pillar-card__title">Savoir-Faire Expert</h3>
              <p className="pillar-card__text">
                Des marques d’excellence telles que Kuo’s, Aquasafir, Emmy Secret, The GelBottle BIAB et
                Ker Factor Diamond Gold entre les mains de praticiennes passionnées.
              </p>
            </Reveal>
            <Reveal className="pillar-card" delay={2}>
              <div className="pillar-card__num">03</div>
              <h3 className="pillar-card__title">Intimité &amp; Exclusivité</h3>
              <p className="pillar-card__text">
                Un établissement 100% féminin pensé pour la sérénité absolue, la propreté irréprochable et
                un accompagnement attentif dès votre arrivée.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* 5. SOINS LES PLUS POPULAIRES */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <Reveal>
              <div className="overline" style={{ marginBottom: '0.9rem' }}>
                Incontournables
              </div>
              <h2 className="display-title">
                Les soins <em>préférés</em> de nos clientes
              </h2>
            </Reveal>
            <Reveal delay={1}>
              <Link to="/prestations" className="btn btn-ghost">
                Tout explorer
              </Link>
            </Reveal>
          </div>

          <div className="services-grid">
            {popularServices.slice(0, 6).map((service, idx) => {
              const selected = isSelected(service.id);
              return (
                <Reveal key={service.id} delay={(idx % 3) as 0 | 1 | 2}>
                  <article className={`svc-card ${selected ? 'is-selected' : ''}`} style={{ height: '100%' }}>
                    <div className="svc-card__media" onClick={() => setActiveService(service)}>
                      <img src={service.image_url} alt={service.name} loading="lazy" />
                      <div className="svc-card__badges">
                        <span className="badge badge-gold">
                          <Sparkles size={10} /> Signature
                        </span>
                        {service.rating && (
                          <span className="badge" style={{ backgroundColor: 'rgba(33,23,18,0.75)', color: 'var(--ivory)' }}>
                            <Star size={10} fill="currentColor" color="var(--gold-light)" /> {service.rating.toFixed(1).replace('.', ',')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="svc-card__body">
                      <div className="svc-card__sub">{service.subcategory}</div>
                      <h3 className="svc-card__title" onClick={() => setActiveService(service)}>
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
                            {formatPrice(service.price_mad, service.price_type)}
                          </span>
                          {service.member_price_mad && (
                            <span className="svc-card__member">
                              Club : {formatPrice(service.member_price_mad)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="svc-card__actions">
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1 }}
                          onClick={() => handleBookQuick(service)}
                        >
                          Réserver
                        </button>
                        <button
                          className={`btn btn-sm ${selected ? 'btn-gold' : 'btn-outline'}`}
                          onClick={() => toggleService(service)}
                          title={selected ? 'Retirer de la sélection' : 'Ajouter à ma sélection'}
                        >
                          {selected ? <Check size={14} /> : '+'}
                        </button>
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. AVIS DES CLIENTES */}
      <section className="section section-champagne">
        <div className="container">
          <div className="section-head">
            <Reveal>
              <div className="overline" style={{ marginBottom: '0.9rem' }}>
                Témoignages
              </div>
              <h2 className="display-title">
                La voix de nos <em>clientes</em>
              </h2>
            </Reveal>
            <Reveal delay={1} className="rating-summary">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.2rem', lineHeight: 1, color: 'var(--espresso)' }}>
                    {stats.rating.toFixed(1).replace('.', ',')} <span style={{ fontSize: '1.15rem', color: 'var(--taupe)' }}>/ 5</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '2px', color: 'var(--gold)', marginBlock: '0.25rem' }}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} size={13} fill="currentColor" />
                    ))}
                  </div>
                  <div style={{ fontSize: '0.72rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--taupe)' }}>
                    {stats.reviews_total} avis vérifiés
                  </div>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => setReviewOpen(true)}>
                  Laisser un avis
                </button>
              </div>
            </Reveal>
          </div>

          <div className="reviews-grid">
            {reviews.slice(0, 6).map((rev, idx) => (
              <Reveal key={rev.id} delay={(idx % 3) as 0 | 1 | 2}>
                <article className="review-card" style={{ height: '100%' }}>
                  <div className="review-card__stars" aria-label={`${rev.rating} étoiles sur 5`}>
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} size={14} fill="currentColor" />
                    ))}
                  </div>
                  <p className="review-card__text">« {rev.text} »</p>
                  <div className="review-card__author">
                    <div className="avatar-circle">{rev.initials}</div>
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '0.92rem', color: 'var(--espresso)' }}>
                        {rev.author_name}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--taupe)' }}>
                        {rev.context || 'Cliente vérifiée'}
                      </div>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 7. GALERIE INSTAGRAM */}
      <section className="section">
        <div className="container">
          <div className="section-head section-head--center">
            <div className="overline overline-center" style={{ marginBottom: '0.85rem' }}>
              Instagram
            </div>
            <h2 className="display-title" style={{ marginBottom: '0.6rem' }}>
              Dans l’intimité de <em>La Zone</em>
            </h2>
            <p style={{ color: 'var(--taupe-dark)', marginBottom: '1.25rem' }}>
              Coulisses, rituels de saison et instants de sérénité partagés chaque jour.
            </p>
            <a
              href={settings.instagram_url || 'https://www.instagram.com/'}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline btn-sm"
            >
              <Instagram size={14} />
              <span>Suivre {settings.instagram_handle || '@lazonespa.beauty'}</span>
            </a>
          </div>

          <div className="insta-grid">
            {INSTAGRAM_TILES.map((tile, i) => (
              <button
                key={i}
                className="insta-tile"
                onClick={() => setLightboxImg(tile)}
                aria-label={tile.caption}
              >
                <img src={tile.src} alt={tile.caption} loading="lazy" />
                <div className="insta-tile__overlay">
                  <Instagram size={18} strokeWidth={1.5} />
                  <span>{tile.caption}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 8. CALL TO ACTION FINAL */}
      <section className="cta-band">
        <img
          src="/images/cat-packages.jpg"
          alt="Rituel thé et peignoirs La Zone SPA"
          className="cta-band__bg"
          loading="lazy"
        />
        <div className="container cta-band__inner">
          <div className="overline overline-center" style={{ marginBottom: '1.1rem', color: 'var(--gold-light)' }}>
            Réservation en ligne
          </div>
          <h2 className="display-title" style={{ fontSize: 'clamp(2.3rem, 4.6vw, 3.6rem)', marginBottom: '1.25rem' }}>
            Votre parenthèse d’exception <em>vous attend</em>
          </h2>
          <p className="lead" style={{ marginBottom: '2.2rem', maxWidth: '48ch', marginInline: 'auto' }}>
            Choisissez vos soins, sélectionnez votre praticienne favorite et réservez instantanément votre
            créneau au cœur de Sala Al Jadida.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <Link to="/reservation" className="btn btn-ivory">
              <span>Réserver maintenant</span>
              <ArrowRight size={15} />
            </Link>
            <Link to="/prestations" className="btn btn-outline-light">
              Consulter les tarifs
            </Link>
          </div>
        </div>
      </section>

      <ServiceDetailModal service={activeService} onClose={() => setActiveService(null)} />

      {/* Lightbox galerie */}
      {lightboxImg && (
        <div className="modal-backdrop" onClick={() => setLightboxImg(null)}>
          <div
            className="modal-panel"
            style={{ maxWidth: '820px', backgroundColor: 'var(--espresso)', borderColor: 'var(--gold-hairline)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxImg(null)}
              aria-label="Fermer"
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                width: '36px',
                height: '36px',
                borderRadius: '999px',
                backgroundColor: 'rgba(33,23,18,0.8)',
                color: 'var(--ivory)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid var(--gold-hairline)',
              }}
            >
              <X size={18} />
            </button>
            <img src={lightboxImg.src} alt={lightboxImg.caption} style={{ width: '100%', maxHeight: '72vh', objectFit: 'cover' }} />
            <div style={{ padding: '1rem 1.4rem', color: 'var(--champagne)', fontSize: '0.88rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <span>{lightboxImg.caption}</span>
              <a
                href={settings.instagram_url || 'https://www.instagram.com/'}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--gold-light)', fontSize: '0.72rem', letterSpacing: '0.14em', textTransform: 'uppercase' }}
              >
                Voir sur Instagram →
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal laisser un avis */}
      {reviewOpen && (
        <div className="modal-backdrop" onClick={() => setReviewOpen(false)}>
          <div className="modal-panel" style={{ maxWidth: '520px', padding: '2rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.9rem' }}>Partager votre expérience</h3>
              <button onClick={() => setReviewOpen(false)} aria-label="Fermer">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={submitReview} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="field">
                <label>Votre prénom et initiale</label>
                <input
                  className="input"
                  required
                  value={reviewForm.authorName}
                  onChange={(e) => setReviewForm({ ...reviewForm, authorName: e.target.value })}
                  placeholder="Ex. Sarah B."
                />
              </div>
              <div className="field">
                <label>Note</label>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => setReviewForm({ ...reviewForm, rating: star })}
                      style={{ color: star <= reviewForm.rating ? 'var(--gold)' : 'var(--taupe-light)' }}
                    >
                      <Star size={24} fill={star <= reviewForm.rating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>Soin effectué (optionnel)</label>
                <input
                  className="input"
                  value={reviewForm.context}
                  onChange={(e) => setReviewForm({ ...reviewForm, context: e.target.value })}
                  placeholder="Ex. Hammam Royal avec Loubna"
                />
              </div>
              <div className="field">
                <label>Votre témoignage</label>
                <textarea
                  className="textarea"
                  required
                  minLength={10}
                  value={reviewForm.text}
                  onChange={(e) => setReviewForm({ ...reviewForm, text: e.target.value })}
                  placeholder="Racontez-nous votre moment chez La Zone SPA & Beauty..."
                />
              </div>
              <button className="btn btn-primary" disabled={reviewBusy}>
                {reviewBusy ? 'Envoi en cours...' : 'Publier mon avis'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
