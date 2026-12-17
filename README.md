# Appli muscu

En ligne : https://appli-muscu.vercel.app

PWA perso de coaching muscu, pensée pour l'iPhone (à ajouter à l'écran d'accueil). Fonctionne hors ligne, sans compte ni serveur.

- React, TypeScript, Vite, IndexedDB (Dexie), vite-plugin-pwa.
- Toutes les données (profil, séances, photos) restent sur le téléphone. Aucune donnée personnelle dans ce dépôt.
- Règles de coaching : `src/logic/coach.ts`, testées dans `src/logic/coach.test.ts`.
- Programme de départ : `src/data/program.ts` (copié en base au premier lancement, modifiable dans l'app).

```
npm install
npm run dev     # développement
npm test        # tests des règles et de l'export/import
npm run build   # build de production (Vercel le fait à chaque push)
```
