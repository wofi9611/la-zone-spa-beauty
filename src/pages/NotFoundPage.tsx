import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => (
  <section
    style={{
      minHeight: '72vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      padding: '8rem 1.5rem 4rem',
    }}
  >
    <div style={{ maxWidth: '520px' }}>
      <div className="overline overline-center" style={{ marginBottom: '1rem' }}>
        Erreur 404
      </div>
      <h1 className="display-title" style={{ marginBottom: '1rem' }}>
        Page <em>introuvable</em>
      </h1>
      <p className="lead" style={{ marginBottom: '2rem' }}>
        La page que vous recherchez semble avoir été déplacée ou n’existe plus.
      </p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <Link to="/" className="btn btn-primary">
          Retour à l’accueil
        </Link>
        <Link to="/reservation" className="btn btn-outline">
          Réserver un soin
        </Link>
      </div>
    </div>
  </section>
);
