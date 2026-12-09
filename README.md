# Swastam Studio

The content manager and lead CRM for [swastaminteriors.com](https://swastaminteriors.com). It's an installable PWA built with React 19 and Vite, in an ivory and walnut theme.

Related repositories: [swastham-backend](https://github.com/auxxweb/swastham-backend) (API) · [swastham-frontend](https://github.com/auxxweb/swastham-frontend) (website).

Published by GitHub Actions (`.github/workflows/pages.yml`) to GitHub Pages on every push to `main`. It needs a deployed API: set the repository variable `VITE_API_URL`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Development

```bash
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:4000/api/v1, VITE_SITE_URL=http://localhost:5173
npm run dev              # http://localhost:5174 (next free port if busy)
npm run build            # → dist/ (BASE_PATH=swastham-adminpanel for a GitHub Pages project site)
npm run lint
npm run icons            # regenerate PNG app icons from public/icons/icon.svg
```

Run the API locally with `npm run dev:memory` in the backend repo.

## What's inside

- **Dashboard**: real enquiry figures, follow-ups, pipeline, content waiting to be published.
- **Website editing**: forms generated from the API's schema (`GET /admin/schemas`).
  - Covers the homepage, pages (block builder), navigation, contact details, SEO, projects, services, manufacturing, gallery, journal, testimonials, FAQs and the enquiry form.
  - **SAVE DRAFT** / **PUBLISH TO WEBSITE**, with split-screen live preview, versions and restore.
  - Detects when someone else saved in the meantime, and keeps unsaved edits on the device.
- **Leads CRM**: filters, stages, assignment, follow-up reminders, notes, contact log, CSV export.
- **Media library**: uploads, alt text, replace everywhere, safe delete. Also **Users** (roles), **Activity log**, **Notifications** and **Settings**.

## Security

There are no secrets in this app; every `VITE_` value is public. The access token is kept in memory only, and the session uses an HttpOnly refresh cookie set by the API.

The service worker caches only the app shell, never API data such as leads. Production builds add a Content-Security-Policy.

The team guide is [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md).
