# La Zone SPA & Beauty — Site Web & Plateforme de Réservation

Site web complet, élégant et fonctionnel pour **La Zone SPA & Beauty** (Sanctuaire Bien-Être 100% Femme — Sala Al Jadida, Maroc).

## Direction Artistique
- **Palette** : Beige champagne (`#EDE4D6`), Blanc ivoire (`#FAF7F2`), Taupe (`#8C7A69`), Brun chocolat (`#2E211B`), touches dorées discrètes (`#B49257`).
- **Typographies** : `Cormorant Garamond` (titres Serif éditoriaux) & `Jost` (textes modernes).
- **Photographies** : Photographies éditoriales sur mesure + photos authentiques de l’établissement (`public/images/venue/`).

## Fonctionnalités Clés
- **Page d’accueil éditoriale** : Hero immersif, présentation de la maison, 8 univers de soins, section Expérience & Sanctuaire, soins populaires, avis vérifiés (avec ajout d’avis), galerie Instagram interactive avec lightbox.
- **Catalogue complet** : 91 prestations réelles réparties sur 8 catégories (Hammam & Rituels Marocains, Massages, Soins du Visage & Skincare, Corps & Épilation, Soins Capillaires & Coiffure, Manucure & Pédicure, Beauté & Esthétique, Forfaits Club La Zone −20%), recherche instantanée, filtres et fiche détaillée.
- **Moteur de réservation 5 étapes** :
  1. Sélection multi-prestations avec option Membre Club La Zone (−20%).
  2. Choix de la praticienne (ou « Peu importe » avec attribution automatique équilibrée).
  3. Calendrier mensuel interactif et créneaux horaires en temps réel (blocage automatique des créneaux déjà réservés et des fermetures).
  4. Formulaire coordonnées client avec validation.
  5. Récapitulatif complet et confirmation atomique **anti-double-réservation** (`BEGIN IMMEDIATE` SQLite), génération de référence (`LZ-XXX-XXX`), téléchargement `.ics`, envoi WhatsApp et impression.
- **Tableau de bord administrateur (`/admin`)** : Authentification sécurisée (`scrypt` + sessions signées HMAC), KPIs, gestion des rendez-vous (statuts, report avec vérification des conflits, suppression), CRUD prestations, gestion équipe et horaires hebdomadaires, blocage d’indisponibilités, annuaire clientes & historique, modération avis & messages, paramètres du salon et changement de mot de passe.
- **Contact & Localisation (`/contact`)** : Coordonnées, horaires dynamiques, carte Google Maps intégrée, formulaire de contact persisté en base, bouton WhatsApp flottant.

## Démarrage Rapide

```bash
# Construire le frontend
npm run build

# Lancer le serveur (API + Frontend sur http://localhost:3001)
npm start
```

### Accès Administration initial
- URL : `http://localhost:3001/admin`
- E-mail : `admin@lazonespa.ma`
- Mot de passe initial : `LaZone2026!` *(modifiable via l’onglet Paramètres → Sécurité ou la variable d’environnement `ADMIN_INITIAL_PASSWORD`)*

## Base de Données & Migration Supabase
- **En local** : Base SQLite embarquée (`node:sqlite`, fichier `data/lazonespa.db`), zéro configuration externe nécessaire. Prévention atomique des doubles réservations via transactions `BEGIN IMMEDIATE`.
- **Supabase / PostgreSQL** : Le schéma complet avec Row Level Security (RLS) et fonction RPC transactionnelle `create_booking_atomic` (`pg_advisory_xact_lock`) est disponible dans `supabase/schema.sql`.
