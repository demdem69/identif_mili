# IDENTIF·MILI

Web app d'entraînement à la reconnaissance des **véhicules militaires** (terrestres et aériens) du monde entier, façon Anki.

- **Données 100 % live** : English Wikipedia, Wikidata et Wikimedia Commons via leurs API publiques (CORS `origin=*`). Aucune base de données locale (seul un cache localStorage de 24h accélère les rechargements).
- **Explorer** : consultation par milieu (Terrestre / Aérien), sous-catégorie et recherche, avec fiches détaillées et galeries photos Commons.
- **Révision** : decks par catégorie + packs personnalisés sauvegardés ; à chaque carte, une **photo est tirée au hasard** dans la galerie Commons du véhicule ; auto-évaluation « Encore / Compris » avec statistiques locales.

## Stack

Vite + React 19 + TypeScript + Tailwind CSS v4. Déployé sur GitHub Pages (`/identif_mili/`) via `.github/workflows/static.yml`.

## Développement

```bash
npm install
npm run dev
npm run build
```
