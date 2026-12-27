# Archive Web

Front end of the physical archive API (`../archive-api`), built from the "Vue salle d'archives" mockup.

Stack: **React 19** · **Vite** · **TypeScript** · React Router · **Tailwind CSS 4** · **shadcn/ui**. The original styles in `src/styles.css` stay until every page has moved to Tailwind.

## Run it

The API must be running on `http://localhost:3000` (see `../archive-api/README.md`).

```bash
npm install
npm run seed        # once: demo tenant "cabinet-demo" shaped like the mockup
npm run dev         # http://localhost:5173
```

Log in with cabinet `cabinet-demo`, `admin@cabinet.ma` (or `archiviste@` / `lecteur@cabinet.ma`), password `Archives-2026!`.
The login page can also create a new, empty cabinet. Then the cabinet admin uses the **Paramétrage du cabinet** group of the menu: *Structure de l'archive* (levels, rooms, cabinets, shelves, boxes), *Types de dossiers*, *Plan de classement*, *Sociétés et utilisateurs* (whose "Mise en route" list gives the order).

API somewhere else: `API_URL=http://host:port npm run dev` (and the same for `npm run seed`).

## Screens

| Route | Screen (mockup board) | API used |
|---|---|---|
| `/` | Tableau de bord | `/documents`, `/pieces/pending`, `/incidents`, `/destruction-batches` |
| `/salles` | Salle 1 — plan, for any structure (a card per place that holds boxes, titled by its path) | `/nodes/tree`, `/nodes` (add box, virtual box), `/nodes/:id/move` |
| `/salles/:id/plan` | Plan de la salle: put each cabinet against a wall or in the centre, reorder, slide it (drag or slider) (admin only) | `/nodes/tree`, `PATCH /nodes/:id` (`layout`), `POST /nodes` |
| `/structure` | Structure de l'archive (with an icon per level: room, cabinet, shelf, box): level presets, insert/rename/delete a level, add places several at once, edit, delete (admin only) | `/level-types`, `/nodes` |
| `/dossiers` | list + new folder, with its place in the plan de classement (not in the mockup) | `/documents`, `/document-types/:id`, `/classification` |
| `/dossiers/:id` | Fiche dossier | `/documents/:id`, pieces receive/file/withdraw, `/requests`, legal hold, move, report an incident |
| `/scan`, `/scan/:qr` | Scan d'une boîte (mobile) | `/scan/:qrCode`, `/documents/:id/pieces/:pieceId/file` |
| `/incidents` | report, investigate, notify the company, close (archivists and admins) | `/incidents` |
| `/recolement` | shelf check, box check, campaign report (archivists and admins) | `/inventory/*` |
| `/destruction` | batches: propose, exclude, firm approval, company approval, execution with PV, cancel | `/destruction-batches` |
| `/configuration` | Configuration d'un type de dossier: create and edit | `/document-types` (POST, PATCH) |
| `/plan` | plan de classement, one tree per company | `/classification` |
| `/administration` | Sociétés et utilisateurs: companies, users, access, restitutions (admin only) | `/organisations`, `/users`, `/access`, `/requests/restitution` |

Screens other than the five mockup boards follow the same styles; they are not in the mockup.

## How it is built

- `src/api.ts`: fetch wrapper (JWT from localStorage, `/api` prefix proxied by Vite) and the API's types.
- `src/auth.tsx`: login state; `canWrite()` mirrors the API's `@CanWrite()` (admin, archivist).
- `src/lib.ts`: data-loading hook, one colour per organisation, French labels for statuses and events.
- `src/index.css`: design tokens (`bg-primary`, `text-muted-foreground`, `bg-success-soft`…) and the order of the style layers. Tailwind classes win over `src/styles.css`.
- `src/components/ui/`: shadcn/ui components, set to the app's sizes and colours. Add one with `npx shadcn@latest add <name>`.
- `src/components/shared/`: the app's own components built on them: `Modal`, `FormModal` (shows the API's refusal message), `Field`, `Switch`, `IconAction`, `ActionMenu` (three-dots list), `PageHeader`, and the states `Loading`, `LoadingRows`, `EmptyState`, `ErrorBox`, `SuccessBox`.
- `src/style.ts`: the two looks, "Clair" and "Menu sombre", chosen by each person in the account menu and kept in their browser. Their variables are at the top of `src/styles.css`; printed pages never change.
- `src/components/ui.tsx`: app frame and header; also re-exports the shared components, so pages import everything from here.
- The API enforces every rule; the UI only hides buttons a role cannot use.

## Limits

- The scan screen reads a QR code typed or sent by a USB/Bluetooth scanner (keyboard mode). No camera scanning yet.
- Refusal messages come from the API, in English.
- The récolement page remembers recent campaign names in the browser only (the API has no list of campaigns).
