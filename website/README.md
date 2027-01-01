# ClinicOS website

The public website for clinic owners: what ClinicOS does, a demo form and a link to the clinic login. It is separate from the app in `frontend/` and needs no database or API.

React, Vite and Tailwind, like the app. The build writes ready HTML for each page, so Google can read it.

## Run on this computer

From this folder (`website/`), with Node 20.19 or newer:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5400. `npm run build` makes the finished website in `dist/`, and `npm run preview` shows it.

## Fill in before going live

Everything is in `site.config.js`. Empty values show as a dashed placeholder on the page, and `npm run build` lists them.

| Setting | What it is |
|---|---|
| `appUrl` | Address of the ClinicOS app. "Clinic login" needs it |
| `siteUrl` | Address of this website, for Google and link previews |
| `phone`, `email`, `address` | Shown in the contact section |
| `whatsapp` | Demo requests open a WhatsApp chat to this number |
| `demoFormUrl` | Optional: an address that accepts the form as JSON. Used instead of WhatsApp or email |
| `prices` | Price text of Starter, Growth and Professional |

The demo form uses the first one that is filled in: `demoFormUrl`, `whatsapp`, `email`. With none, it says that nothing was sent.

## Where things are

| File | What it is |
|---|---|
| `src/content.js` | All product words. Add a feature only after it is built in the app |
| `src/Home.jsx`, `src/Login.jsx` | The pages |
| `src/parts/` | Header, footer and demo form |
| `public/screens/` | Real app screens, taken from the invented demo clinic. Never use screens of a real clinic |

## Put it online

`dist/` is plain files, so any static host works. Nothing is deployed yet and `cloudbuild.yaml` does not build this folder.

- **Netlify:** make a new site from this repository and set "Base directory" to `website`. `netlify.toml` has the rest.
- **Address:** the app already answers on the main domain, `www`, `admin` and every clinic name. Give this website its own address in DNS, for example `www`, and keep the rest on the app.
