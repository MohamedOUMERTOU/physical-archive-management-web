# Archive Web

Front end of the physical archive API (`../archive-api`), built from the "Vue salle d'archives" mockup.

Stack: **React 19** · **Vite** · **TypeScript** · React Router. No UI library: the styles in `src/styles.css` copy the mockup's colours, fonts and sizes.

## Run it

The API must be running on `http://localhost:3000` (see `../archive-api/README.md`).

```bash
npm install
npm run seed        # once: demo tenant "cabinet-demo" shaped like the mockup
npm run dev         # http://localhost:5173
```

Log in with cabinet `cabinet-demo`, `admin@cabinet.ma` (or `archiviste@` / `lecteur@cabinet.ma`), password `Archives-2026!`.
The login page can also create a new, empty cabinet. Then open **Administration**: its "Mise en route" list gives the order to enter the data (companies, levels, room, bureau d'ordre, shelves and boxes, document types, users).

API somewhere else: `API_URL=http://host:port npm run dev` (and the same for `npm run seed`).

## Screens

| Route | Screen (mockup board) | API used |
|---|---|---|
| `/` | Tableau de bord | `/documents`, `/pieces/pending`, `/incidents`, `/destruction-batches` |
| `/salles` | Salle 1 — plan | `/nodes/tree`, `/nodes` (add box, virtual box, shelf), `/nodes/:id/move` |
| `/dossiers` | list + new folder, with its place in the plan de classement (not in the mockup) | `/documents`, `/document-types/:id`, `/classification` |
| `/dossiers/:id` | Fiche dossier | `/documents/:id`, pieces receive/file/withdraw, `/requests`, legal hold, move, report an incident |
| `/scan`, `/scan/:qr` | Scan d'une boîte (mobile) | `/scan/:qrCode`, `/documents/:id/pieces/:pieceId/file` |
| `/incidents` | report, investigate, notify the company, close (archivists and admins) | `/incidents` |
| `/recolement` | shelf check, box check, campaign report (archivists and admins) | `/inventory/*` |
| `/destruction` | batches: propose, exclude, firm approval, company approval, execution with PV, cancel | `/destruction-batches` |
| `/configuration` | Configuration d'un type de dossier: create and edit | `/document-types` (POST, PATCH) |
| `/plan` | plan de classement, one tree per company | `/classification` |
| `/administration` | companies, users, access, levels, rooms, restitutions (admin only) | `/organisations`, `/users`, `/access`, `/level-types`, `/nodes`, `/requests/restitution` |

Screens other than the five mockup boards follow the same styles; they are not in the mockup.

## How it is built

- `src/api.ts`: fetch wrapper (JWT from localStorage, `/api` prefix proxied by Vite) and the API's types.
- `src/auth.tsx`: login state; `canWrite()` mirrors the API's `@CanWrite()` (admin, archivist).
- `src/lib.ts`: data-loading hook, one colour per organisation, French labels for statuses and events.
- `src/components/ui.tsx`: navigation, modal form (shows the API's refusal message), chips, switch.
- The API enforces every rule; the UI only hides buttons a role cannot use.

## Limits

- The scan screen reads a QR code typed or sent by a USB/Bluetooth scanner (keyboard mode). No camera scanning yet.
- Refusal messages come from the API, in English.
- The récolement page remembers recent campaign names in the browser only (the API has no list of campaigns).
