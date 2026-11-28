# Afterfive — Web frontend

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4

## Run
```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```
Set `NEXT_PUBLIC_SITE_URL` to the production domain (used for canonical URLs, sitemap, OG tags).

## Routes
| Public (indexed) | Signed-in (noindex) |
|---|---|
| `/` landing + splash | `/home` top picks + notifications panel (xl) |
| `/login` | `/notifications` (mobile/tablet) |
| `/signup` 6-step flow (account → about → work → verify → code → preferences) | `/profile/[id]` with gallery lightbox |
| `/forgot-password` (email → reset → success) | `/likes`, `/chats`, `/chats/[id]` |
| `/terms`, `/privacy` | `/me`, `/more`, `/more/[section]` (edit profile, preferences, password, toggles) |

Layouts: below `lg` (1024px) uses the mobile prototype (floating bottom nav, dark auth header + sheet); `lg+` uses the web prototype (side rail, brand panel + card).

## Notes
- Data is mocked in `src/lib/data.ts`; auth/save actions simulate latency in `src/lib/auth.ts`. Swap these for your API.
- Photos in `public/images` were cropped from the Figma frames — replace with originals/CDN images.
- Fonts (Outfit, Cormorant Garamond) are self-hosted via Fontsource.
- SEO: per-page metadata, canonical URLs, OpenGraph image, JSON-LD, `robots.txt`, `sitemap.xml`, web manifest; the app area is `noindex`.
- Accessibility: skip link, landmarks, labelled fields with error announcements, native `<dialog>` modals (focus trap/Esc), keyboard OTP + lightbox, `aria-current` nav, reduced-motion support. axe-core reports 0 violations on all audited pages.
