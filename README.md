# Inspectd Dev + Staging

The prototype environment for the Inspectd platform. Everything here is a mock: there
is no backend, and pricing, VIN decode, provider lookup, payment and messaging are all
stubbed. It exists for three things:

- **Demos.** Walk a partner, customer or investor through the product end to end.
- **Prototyping.** Build a new screen or flow here before it goes into a production repo.
- **Ideation.** Try variants side by side (see SRP v2 / VDP v2) without touching anything real.

It covers both sides of the platform: the **Platform** surfaces we operate (enterprise,
provider and internal workspaces) and the **External** surfaces we embed on partner
sites (dealer listings, marketplaces, auctions).

## Fidelity bar

Build these as close to the shipped product as we can. A surface should look, read and
behave like the real thing:

- Real-looking copy, data and states (empty, loading, error, terminal), not lorem ipsum
  or "TODO" boxes.
- Interactions work end to end. If a button exists, it does something credible.
- State carries across surfaces where it would in production. An order placed on a dealer
  VDP should show up in the portals.
- Partner surfaces should feel like the partner's site, with Inspectd as the inserted
  third-party piece. Mock partners stay generic and are never real dealers or brands.
- Mocks can be faked, but they shouldn't feel fake. Stub the backend, not the experience.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs to dist/
npm run preview    # serve the build locally
```

The app sits behind an access gate. The code is `inspectd`, or whatever you set as
`VITE_DEMO_ACCESS_CODE`. Access is remembered for the browser session.

Stack: Vite 5, React 18, Tailwind 3 and lucide-react. It's plain JSX with no TypeScript and
no router library. Leaflet and `us-zips` power the provider job-board map.

## Map of the environment

The top bar (**INSPECTD DEV+STAGING**) switches between sections. Apart from
`/job/:token`, `/r/:token` and `/inspect/:token`, navigation is view state, not URLs.

### Platform

| Tab | File | What it is |
| --- | --- | --- |
| Operations | `platform/Console.jsx` | High-fidelity clone of the Inspectd operations console: sidebar with live counts, Open and Closed jobs boards (status cards, search, filters, sortable table, simulated lookup), and Providers, Customers, Reports and Settings sections. The app opens here. |
| Client portal | `platform/Portal.jsx` | High-fidelity clone of the Inspectd client portal, signed in as Cam (Inspectd team) in Meridian Fleet Services. One workspace per kind of customer: Inspectd Consumers, Meridian Fleet Services (fleet), Crestview Denver (dealer) and ReBuilt Autos (marketplace). It has: workspace switcher, Overview, Jobs, New inspection request, Upload a list (CSV or Excel; demo files in `public/demo/`) the job page, Reports and the report viewer (photos, configuration, inspector notes and every checklist area, from ten real Lemon Squad reports), Vehicles, Team, Settings and Invoices. Shares the console's request list: a portal request is a job on the console's board, and console changes show in the portal. A console job's report "Open" opens that report here. |
| Enterprise | `EnterprisePortal.jsx` | Business customer portal: dashboard, jobs, reports, and the multi-step Create Job wizard (vehicle → service → location → contact → review). |
| Provider | `ProviderPortal.jsx` | Inspector workspace: job board (list + map + filters), job details, active claimed jobs, upload data, completed reports. |
| Internal | `InternalRequests.jsx` | Ops console: incoming requests, provider research by area, notes/outcomes, duplicate detection, and **Dispatch**, which turns a job into a shareable provider link. |
| VINadvocate | `vinadvocate/VINadvocate.jsx` | The standalone consumer shopping product, at `/vinadvocate`. See below. |

### Capture app: `/app`

`src/app/` is the inspector's guided capture flow on a sample job (2018 Crosstrek, Lockport, IL). It uses the
real camera and microphone and keeps everything on the phone: inspection state in `localStorage`
(`inspectd_capture_v1`), photos and voice notes in IndexedDB (`inspectd-capture`). The `/app` click-through and the demo send nothing; only real links (`/i/<token>`) do.

- 1, Vehicle ID: weather and lighting, the VIN plate, door sticker and odometer, the 12-shot
  walk-around (landscape), and a photo of the keys with the key count. Skip with a reason, automatic
  captions, and a time and location stamp on every photo.
- 2, Cold start and systems check: cold start, OBD scan (photo or screenshot), functions check.
- 4, Wheels, tires and brakes: the four guided wheel shots with an optional tire match note, tread depth at each corner (gauge photo plus reading), a brake photo at each corner through the spokes, then free photos.
- 3 to 7: the photo loop. Shoot, mark OK or Issue, then say or type the caption (and severity for an issue).
- 8, Road test. 9, Inspector overview. 10, Review and submit: gaps need a reason, never block.
- Each section opens with an overview card. **Reset sample inspection** on the job screen starts over.

The design notes behind it live in the Capture app flow spec doc.

**Shareable demo.** `npm run build:demo` writes a self-contained static copy of the capture app to `dist-demo/`
(no access gate, relative paths, host it anywhere). It never asks for the camera or microphone: the shutter drops
in a simple drawn stand-in for the shot (VIN plate, door sticker, odometer, keys, the car or wheel outline, a tread gauge, or a plain sample card), and Hold to talk types a sample note word by word. Demo-only behaviour is
behind `VITE_CAPTURE_DEMO`, set only by `vite.demo.config.js`, so `/app` here is unchanged. Sample photos and
notes are in `src/app/demo.js`.

### VINadvocate: `/vinadvocate`

`src/vinadvocate/` is the standalone shopping product (planned for inspectd.ai): a shopper brings in a car, sees it next
to four others like it for free, and pays only to have one inspected. One sample search, a 2021 Honda CR-V EX in Dallas.

| Address | Screen |
| --- | --- |
| `/vinadvocate` | Start: bring in a car |
| `/vinadvocate/car` | The free first read |
| `/vinadvocate/inspected` | The same car after its inspection |

- The sample search is in `model.js`. Costs, the order of the five and the price counts are worked out from it, so change
  the data there rather than the screens.
- `halftone.js` draws the car live. A car nobody has inspected is coarse dots; an inspected one is fine. The car is an
  original shape made by `tools/halftone-car`.
- Not built yet: the composer and suggested questions, Sign in, the full report, writing the message to the dealer, and
  ordering an inspection. Whatever is typed on the start screen opens the same sample car, and Inspect goes straight to
  the result.

### External surfaces

| Area / tab | File | What it is |
| --- | --- | --- |
| Dealer → SRP / VDP | `Dealer.jsx` | Generic dealer site (Crestview Auto Group). Page-level Inspectd band on search; Inspectd module in the VDP's CTA stack. |
| Dealer → SRP v2 / VDP v2 | `DigitalNative.jsx` | Digital-native retailer variant (AxleAuto) with chat assistant, saved vehicles and a "check this vehicle" module. |
| Auction | `Wholesale.jsx` | Wholesale/auction inventory table with bulk "order inspection" and a self-inspect flow. |

Ordering from a dealer surface opens a **simulated new tab** (`Inspectd.jsx`: landing →
order → confirm) skinned for that partner. In production this is a real tab to a
partner-skinned Inspectd page.

### Provider offer link: `/job/:token`

A standalone mobile page an inspector opens from a texted link. The token is the auth, so it
renders outside the access gate and the dev chrome. It covers offered → claim (with
verification) → post-claim → submit, plus coded declines and terminal states.

- Seeded tokens: `/job/t_k4rav`, `/job/t_r9rav` (two providers, same job, to demo
  first-claim-wins across two tabs), `/job/t_k2tsl`, `/job/t_r7f15`, `/job/t_r3sup`
  (superseded).
- Dispatch in the Internal console mints new tokens.
- Add `?dev=1` to get the demo operator panel, which moves the job forward and resets state.
- Hosting needs a rewrite of `/job/*` to `index.html`; on Vercel it lives in `vercel.json`.

### Client portal links: `/r/:token` and `/inspect/:token`

Two more standalone pages, outside the access gate, reading and writing the same `PlatformStore` as
the Operations console and Client portal:

- `/r/<token>` is the customer's report link (the portal's viewer, public, in the dark share colours).
  Each report's token is `reports[].share.token` in `inspectd_platform_v1`.
- `/inspect/<token>` is the inspector's job link: the job facts, Claim (with the terms) or Decline on
  an offered link, then the received state. Uploads show a demo notice. Each job's token is
  `rows[].meta.inspect.token`; the console's job panel shows the link.
- Hosting needs the same rewrite for `/r/*` and `/inspect/*`, also in `vercel.json`.

## Shared state

The surfaces talk to each other through small context stores persisted to `localStorage`.
That's what makes cross-surface demos work, for example ordering on a VDP and then seeing it
in the Enterprise and Provider portals.

| Store | Key | Holds | Written by / read by |
| --- | --- | --- | --- |
| `OrderStore.jsx` | `inspectd_orders_v2` | Orders, service levels, client types, payout math | Dealer/DN tab, Wholesale, Enterprise wizard → Enterprise, Provider, Internal |
| `RequestStore.jsx` | (in memory) | Internal console overlay keyed by order id: research, notes, outcome | Internal only, never touches order status |
| `OfferStore.jsx` | `inspectd_offers_v1` | Jobs, providers, tokens, offer state machine; syncs across tabs | Internal Dispatch → `/job/:token` |
| `SavedStore.jsx` | `inspectd_saved_vins` | Saved vehicles | Digital-native surfaces |
| `platform/PlatformStore.jsx` | `inspectd_platform_v1` | Request records in the production console's exact shape, seeded from `platform/seed.js` (dates relative to first load); `reset()` reseeds | Operations, Client portal |

To reset a demo, clear those keys or use **Reset** in the `?dev=1` panel for offers.

## Structure

```
src/
  main.jsx              root: OfferStore → (/job/:token | /r/:token | /inspect/:token | stores → AccessGate → App)
  router.jsx            hand-rolled /job, /r and /inspect token matches + ?flag reader
  AccessGate.jsx        demo access code screen
  App.jsx               dev chrome, section/tab switching, simulated-tab overlay
  data.js               mock partners (Crestview, AxleAuto), inventory, price
  ui.jsx                primitives shared by customer-facing surfaces
  InternalUI.jsx        primitives for internal surfaces (kept out of ui.jsx on purpose)

  Dealer.jsx            dealer SRP / VDP / About
  DigitalNative.jsx     SRP v2 / VDP v2 / Saved
  Wholesale.jsx         auction surface
  Inspectd.jsx          embed modules + new-tab order flow

  EnterprisePortal.jsx  enterprise customer portal
  ProviderPortal.jsx    provider workspace
  VINmap.jsx            Leaflet job map, zip → coords, distance
  InternalRequests.jsx  internal ops console + Dispatch

  JobOffer.jsx          /job/:token screens
  JobOfferFlows.jsx     claim / decline / submit bottom sheets
  OfferDevPanel.jsx     ?dev=1 operator panel

  OrderStore.jsx  RequestStore.jsx  OfferStore.jsx  SavedStore.jsx

  vinadvocate/          the VINadvocate shopping product at /vinadvocate, self-contained

  platform/             Operations console + client portal clones, self-contained
    platform.css        the console design system, scoped to .ip
    portal.css          the portal design system, scoped to .ipp
    ui.jsx  derive.js   console primitives, vocabulary, derived views
    seed.js  PlatformStore.jsx  authServer.js  portalServer.js
    Console.jsx  Board.jsx  JobPanel.jsx  Sections.jsx  Settings.jsx
    Portal.jsx  PortalJobs.jsx  PortalReports.jsx  PortalTeam.jsx  ReportView.jsx
    PublicPages.jsx  portalUi.jsx  vin.js  xlsx.js
    reportIndex.js      generated: each converted report's summary row
public/                 brand marks, partner assets, vehicle photos
  portal/reports/       the ten converted reports: <id>/report.json and images/ (WebP)
tools/
  report-conversion/    turns inspection PDFs into those reports; not part of the build (see its README)
```

## Adding a surface

1. Build it as its own `src/<Name>.jsx`. Read and write shared state through the stores
   rather than inventing local copies of orders or jobs.
2. Register the view in `App.jsx`: add it to `DEALER_SURFACES`, `PLATFORM_SURFACES` or
   `EXTERNAL_AREAS`, and render it in the view switch.
3. Use `ui.jsx` primitives for customer-facing pages and `InternalUI.jsx` for internal ones.
4. Put mock partners and inventory in `data.js`. Partners are fictional; Inspectd product copy
   lives with the surface that uses it.

This repo is also where the production `widget.js` embed loader will start out.

## The inspector app for real inspections

`/i/<token>` (`field.html`, `src/app/field-main.jsx`) is the capture app on its own page: a real camera and microphone, no sample photos or notes, and no access gate. `/i/sample` stays on the phone; every other link comes from the server and sends to it. The click-through at `/app` and the shareable demo are separate and keep their sample photos and notes.

- **Saved on the phone first.** Photos, recordings and answers are kept in the page's own storage, separately for each link. A photo is shown as taken only once it is saved; if a save fails, the shot stays up and the page says so.
- **Photo size.** Photos are at most 2560 px on the long side (`src/app/photoPrep.js`), with a 480 px copy for the tiles.
- **No signal.** `/i/sw.js` keeps the page, code, styles and fonts, so a link that has been opened once with signal opens without it. It is generated by `fieldWorker` in `vite.config.js` from `tools/field-worker.js`.
- **Recordings count as notes.** A recording with no text yet is marked in `recorded` and satisfies anything that needs a note.
- **Voice** (`src/app/liveVoice.js`, `supabase/functions/capture/words.js`). With signal, the phone gets a five-minute pass from the server and streams the microphone to Deepgram, so words show as the inspector talks. The recording is always made as well. Without signal, or if the line drops, the server turns the recording into text when it arrives, and the phone fills the note in unless something was typed there since. The Deepgram key lives only in the Supabase secret `DEEPGRAM_API_KEY` and must have the Member role, or live words stay off. Car terms to listen for are listed in `words.js`; recordings are opted out of Deepgram's training.
- **Sending** (`src/app/sync.js`). Whatever still has to be sent is listed in the phone's `outbox`, written together with the photo or recording. Answers go first, then files one at a time, while the inspection is under way. It pauses without signal and picks up again when the page is open and back in signal; browsers cannot send while the page is closed.
- **Submit.** The page says received only after the server has checked that every photo and recording on the phone's list arrived.
- **Open inspections** (`/new`, `src/app/open.js`, `src/app/NewInspection.jsx`). An inspector starts one with no link: their details first (kept on the phone for next time), then the vehicle, by a photo of the VIN, a typed VIN or by hand. The phone makes the token itself and moves to `/i/<token>`, so it works with no signal; the server hears of it before anything else is sent and gives it an `OS-` ID. The VIN photo is also the VIN plate photo in Section 1. A typed VIN is looked up at NHTSA from the phone; a photo is read by the server with Claude (secret `ANTHROPIC_API_KEY`), and without that the inspector types it. They are `source = 'open'` in `capture_inspections`, with the inspector's details in `inspector`. The page is not linked from anywhere, and the database allows 300 a day.
- **Two phones.** Answers and files are kept per phone, so a second phone never overwrites the first.
- **Server.** `supabase/functions/capture` in the Inspectd-DB project, with the `capture_*` tables and the private `capture-media` bucket from `supabase/migrations`. The tables are closed to the public keys; only the function reaches them. It is deployed with JWT checks off because it checks the link token itself.

Links are made and results seen in the Inspectd portal (`apps/requests/inspection_app.py` in `inspectd-portal`), behind its own login. The portal makes a link when an inspector gets the inspection, and its migration `20261226_inspection_app.sql` adds the columns and functions it uses to these tables. This repo has no page for either.
