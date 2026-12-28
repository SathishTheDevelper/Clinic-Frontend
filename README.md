# ClinicOS

Software for hair and skin clinics. One system, many clinics, each clinic's data kept apart.

This folder is the whole project: website and API together.

| Folder | What it is |
|---|---|
| `backend/` | API: Node, Express 5, MongoDB (Mongoose) |
| `frontend/` | Web app: React, Vite, Tailwind, Ant Design |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md), [security](docs/SECURITY.md), [phase status](docs/STATUS.md) |
| `.data/` | Local database and demo logins. Never share or commit |

## Run on this computer

Needs Node 20 or newer and a local MongoDB. Use one terminal for each of the first three.

```bash
npm run db            # database, port 27117
npm run dev:api       # API, port 7100
npm run dev:web       # website, port 5300
```

First time only:

```bash
npm run install:all
cp backend/.env.example backend/.env   # then fill in the secrets
npm run db:init                        # turns on transactions
npm run demo                           # sample clinic; logins go to .data/demo-logins.txt
npm run demo:skin-atlas                # second sample: Skin Atlas Clinic
```

| Open | Address |
|---|---|
| ClinicOS page | http://localhost:5300 |
| Super Admin | http://admin.localhost:5300/admin |
| Demo clinic website | http://demo.localhost:5300 |
| Demo clinic panel | http://demo.localhost:5300/admin |

`npm run demo` works only with a database on this computer. For a real first Super Admin use `npm run create-superadmin`.

## Tests

`npm test` uses its own temporary database and removes it afterwards.

## Website themes

Super Admin > Website themes. Seven designs: Classic, Atlas, Compass, Layers, Silk, Glow, Noir. On a clinic's page, "Show buttons for all designs on this website" lets the clinic click through all of them while choosing; turn it off before going public. Only the Super Admin can give one to a clinic; the clinic keeps its own words, doctors, treatments and pictures.
Names and default colours: `backend/src/lib/themes.js`. Fonts, corners and text colours: `frontend/src/site/themes.js`. Banners: `frontend/src/site/designs.jsx`; Compass is in `Compass.jsx` and `compassScene.js` (three.js, loaded only for that design). A new theme needs an entry in the first two and, if wanted, its own banner.
