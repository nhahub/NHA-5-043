<div align="center">

# El3abha

**Book a sports pitch in Egypt in a few taps.**

Find a football pitch or a padel court, pick a free slot, pay a 20% deposit with InstaPay, and play.

![Node.js](https://img.shields.io/badge/Node.js-22.18%2B%20%7C%2024.11%2B-5FA04E?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_ORM-8-2D3748?logo=prisma&logoColor=white)
![Swagger](https://img.shields.io/badge/API_docs-Swagger-85EA2D?logo=swagger&logoColor=black)

</div>

---

**El3abha** (العبها, Egyptian Arabic for "play it") is a web platform for booking sports venues. It has three kinds of users:

- **Players** find a stadium, see which slots are free, and book by paying a deposit with InstaPay.
- **Stadium owners** list their stadiums, check the deposit receipts, and manage their schedule and earnings.
- **Admins** approve new stadiums, manage accounts, and answer messages.

Supported sports: football, padel, basketball, tennis, squash and volleyball.

## Contents

- [Features](#features)
- [How booking works](#how-booking-works)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Demo accounts](#demo-accounts)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [API](#api)
- [Database](#database)
- [Security](#security)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [Team](#team)

## Features

### Players

- **Browse stadiums** with search and filters for sport, price range, governorate, neighborhood and facilities.
- **Stadium page** with a photo gallery, facilities, the average rating and reviews, and the location on Google Maps with directions.
- **Slot picker** for any day. Slots that are taken, closed by the owner, or already past can't be picked. Stadiums that stay open after midnight (for example 16:00 to 02:00) work as expected.
- **Checkout** with the full price, the 20% deposit and the owner's InstaPay address. The player books by uploading the transfer receipt (JPG, PNG or PDF, up to 10 MB).
- **My bookings** with tabs (All, Upcoming, Pending, Completed, Rejected) and summary cards such as the next game and the games played this month.
- **Favorites** with a heart button.
- **Reviews** with 1 to 5 stars and a comment. A player can review a stadium only after playing there, and can edit their review later.
- **Profile**: edit personal info and the profile picture, change the password, or delete the account.
- **Contact us** form, also open to guests.

### Stadium owners

- **Overview** dashboard.
- **Stadium editor** for adding and editing stadiums with up to 10 photos. The first photo is the cover. Changing the location of an approved stadium, or editing a rejected one, sends it back to the admin for review.
- **Opening hours that stay safe**: changing the hours or the slot length is refused if upcoming bookings would no longer fit.
- **Pause, resume or delete** a stadium.
- **Bookings**: open each receipt, then accept the booking or reject it with a reason.
- **Availability**: a week of slots at a glance. Owners can close a time range (maintenance, a private event) with a reason.
- **Earnings**: every deposit received with InstaPay, month by month.

### Admins

- **Overview** dashboard for the whole platform.
- **Users and owners**: search, and suspend or restore accounts. Admin accounts can't be suspended. A suspended user can't sign in, and their current session stops working.
- **Stadium approvals**: review new stadiums and approve them, or reject them with a reason.
- **Bookings** across every stadium, with full details.
- **Messages**: the Contact us inbox, with New, Read and Resolved states. Each new message can also be emailed to the support address.

## How booking works

```mermaid
sequenceDiagram
    autonumber
    actor Player
    participant App as El3abha
    actor Owner
    Player->>App: Pick a stadium, a day and a free slot
    App-->>Player: Full price, 20% deposit and the owner's InstaPay address
    Player->>Player: Send the deposit with InstaPay
    Player->>App: Upload the receipt and confirm
    App-->>Player: Booking is pending and the slot is held
    Owner->>App: Open the receipt
    alt Deposit received
        Owner->>App: Accept
        App-->>Player: Booking shows as Upcoming
    else Problem with the payment
        Owner->>App: Reject with a reason
        App-->>Player: Booking shows as Rejected and the slot is free again
    end
    Player->>Owner: Pay the remaining 80% in cash at the venue
```

The rules behind it:

- **Price**: total = hourly price × slot length in minutes ÷ 60, rounded to whole pounds. The deposit is 20% of the total, and the rest is paid at the venue. There are no card payments or payouts.
- **Statuses**: a new booking is `pending` and already holds the slot. The owner turns it into `confirmed` or `rejected`. A confirmed booking shows as **Upcoming**, then as **Completed** once the game has ended.
- **No double bookings**: a unique database constraint on (stadium, date, start time) protects every slot. If two players book the same slot at the same moment, the second one gets a clear "this slot was just booked" message.

A stadium also goes through a review before players can see it:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Pending: owner adds a stadium
    Pending --> Approved: admin approves
    Pending --> Rejected: admin rejects with a reason
    Rejected --> Pending: owner edits it
    Approved --> Pending: owner changes the location
    Approved --> Paused: owner pauses
    Paused --> Approved: owner resumes
```

Players only see stadiums that are approved and not paused.

## Tech stack

| Layer          | Technology                                                                 |
| -------------- | -------------------------------------------------------------------------- |
| Frontend       | React 19, React Router 7, Vite 8, Tailwind CSS 4, lucide-react icons       |
| Backend        | Node.js, Express 5, express-validator, multer                              |
| Database       | PostgreSQL 15+, Prisma ORM 8                                               |
| Authentication | JWT access tokens, refresh token in an httpOnly cookie, bcrypt             |
| Files          | Cloudinary (stadium photos, profile pictures, payment receipts)            |
| Email          | Resend (password reset codes, Contact us notifications)                    |
| API docs       | OpenAPI 3 with Swagger UI                                                  |
| Security       | helmet, CORS allowlist, rate limiting                                      |

## Architecture

```mermaid
flowchart LR
    UI["React app<br/>(browser)"] -- "JSON over /api/v1<br/>Bearer token + refresh cookie" --> API["Express API<br/>+ Swagger UI"]
    API --> DB[("PostgreSQL<br/>via Prisma ORM")]
    API --> Cloud["Cloudinary<br/>photos and receipts"]
    API --> Mail["Resend<br/>emails"]
```

- In development, Vite serves the app on port 5173 and forwards every `/api` request to the API on port 5000.
- In production, a single Node server runs the API **and** serves the built app from `Frontend/dist`, so both share one domain.
- Each API request goes through the same chain:

  ```text
  route → protect (who are you?) → allowedTo (your role) → file upload → validator → controller → JSON response
  ```

  Every error, from any step, ends in one error handler, so all errors have the same shape.

## Project structure

```text
El3abha/
├── package.json              # workspace scripts: run, build and migrate both apps from here
├── Backend/
│   ├── prisma/schema.prisma  # the data model
│   ├── migrations/           # database migrations (generated by Prisma)
│   ├── scripts/              # seed.js (demo data), make-admin.js
│   └── src/
│       ├── server.js         # connects to the database and starts the server
│       ├── app.js            # middleware, routes, Swagger, serving the built frontend
│       ├── routes/           # URL → middleware → controller
│       ├── controllers/      # request handlers
│       ├── validators/       # express-validator rules
│       ├── middlewares/      # auth, uploads, rate limit, 404 and error handling
│       ├── utils/            # filtering and paging, booking times, emails, Cloudinary
│       ├── docs/             # OpenAPI spec (one file per area in docs/paths)
│       └── prisma/           # generated by Prisma, do not edit
└── Frontend/
    ├── vite.config.js        # dev proxy for /api
    └── src/
        ├── api/              # fetch client (adds the token, refreshes it on 401)
        ├── services/         # one file per API area
        ├── Context/          # auth, booking, favorites, owner data, alerts
        ├── Pages/            # Auth, Main, User, Owner, Admin
        ├── Components/       # layouts, navbars, modals, form fields
        ├── Hooks/ utils/ Data/
        └── assets/
```

## Getting started

### Prerequisites

- **Node.js 22 (22.18 or newer) or 24 (24.11 or newer).** The Prisma 8 CLI only supports these versions, so Node 23 and 25 won't work.
- **PostgreSQL 15 or newer**, either local or hosted.
- A **Cloudinary** account (the free plan is enough). Any upload needs it: stadium photos, payment receipts and profile pictures.
- A **Resend** API key for password reset emails.

> [!IMPORTANT]
> The server won't start without `RESEND_API_KEY`. If you don't need emails locally, put any placeholder (for example `re_placeholder`). The server will start, and only password reset emails will fail.

### 1. Clone and install

```bash
git clone https://github.com/omar-gamal18/El3abha.git
cd El3abha
npm install
```

Running `npm install` in the root folder also installs the `Backend` and `Frontend` packages.

### 2. Configure

Copy the example file:

```bash
cp Backend/.env.example Backend/.env
```

On Windows PowerShell, use `Copy-Item Backend/.env.example Backend/.env` instead.

Then fill in `Backend/.env` (see [Environment variables](#environment-variables)). This command makes a good JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Create the tables

```bash
npm run migrate
```

### 4. Add demo data (optional)

```bash
npm run seed --prefix Backend
```

### 5. Run

```bash
npm run dev
```

| What         | URL                                  |
| ------------ | ------------------------------------ |
| Web app      | <http://localhost:5173>              |
| API          | <http://localhost:5000/api/v1>       |
| API docs     | <http://localhost:5000/api/v1/docs>  |
| Health check | <http://localhost:5000/api/v1/health> |

### Make an admin

Sign up only creates player and owner accounts. To make an admin, sign up normally, then run:

```bash
npm run make-admin -- you@example.com
```

## Demo accounts

After `npm run seed --prefix Backend`, every demo account uses the password **`Password123`**:

| Role   | Email                 | What to try                                                       |
| ------ | --------------------- | ----------------------------------------------------------------- |
| Admin  | `admin@el3abha.test`  | Approve the pending stadium, read the Contact us messages         |
| Owner  | `owner@el3abha.test`  | Nasr City, Maadi and New Cairo stadiums, plus one pending approval |
| Owner  | `owner2@el3abha.test` | Zayed, Dokki and Smouha stadiums, plus one rejected stadium       |
| Player | `player@el3abha.test` | Has played at Maadi but hasn't reviewed it yet: try the review form |
| Player | `player2@el3abha.test`| Another player with bookings and reviews                          |

The seed adds 7 users, 8 stadiums, and bookings, reviews and messages. It's safe to run again: it only replaces accounts whose email ends in `@el3abha.test`, and real accounts stay untouched.

## Scripts

Run these from the root folder:

| Script                          | What it does                                                        |
| ------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                   | Runs the API and the web app together, reloading on changes         |
| `npm run dev:api`               | Runs the API only                                                   |
| `npm run dev:web`               | Runs the web app only                                               |
| `npm run build`                 | Builds the web app into `Frontend/dist`                             |
| `npm run prod`                  | Production: runs the API, which also serves `Frontend/dist`         |
| `npm run lint`                  | Lints the frontend with ESLint                                      |
| `npm run migrate`               | Turns schema changes into a migration and applies it                |
| `npm run db:update`             | Updates the database to match the schema without writing a migration (quick local experiments) |
| `npm run contract:emit`         | Regenerates the Prisma files in `Backend/src/prisma`                |
| `npm run make-admin -- <email>` | Promotes an account to admin                                        |
| `npm run seed --prefix Backend` | Adds the demo data                                                  |

## Environment variables

### Backend (`Backend/.env`)

| Variable                     | Required          | Description                                                                 |
| ---------------------------- | ----------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`               | Yes               | PostgreSQL connection string                                                |
| `PORT`                       | Yes               | API port. Use `5000`, which is where the Vite dev proxy expects the API     |
| `NODE_ENV`                   | Recommended       | `development` adds error details to responses. `production` sends cookies over HTTPS only |
| `JWT_ACCESS_SECRET`          | Yes               | Long random string that signs access tokens                                 |
| `JWT_REFRESH_SECRET`         | Yes               | A different long random string that signs refresh tokens                    |
| `JWT_ACCESS_EXPIRES_MINUTES` | Yes               | Access token lifetime with a unit, for example `15m`                        |
| `JWT_REFRESH_EXPIRES_DAYS`   | Yes               | Refresh token lifetime in days, for example `30`                            |
| `CLOUDINARY_CLOUD_NAME`      | Yes, for uploads  | Cloudinary account                                                          |
| `CLOUDINARY_API_KEY`         | Yes, for uploads  | Cloudinary account                                                          |
| `CLOUDINARY_API_SECRET`      | Yes, for uploads  | Cloudinary account                                                          |
| `RESEND_API_KEY`             | Yes               | Resend API key. The server won't start without it                           |
| `SUPPORT_EMAIL`              | No                | Emails each new Contact us message to this address. Messages are always saved either way |
| `CLIENT_URL`                 | No                | The frontend's address, only when it runs on another domain than the API    |

### Frontend (`Frontend/.env`, optional)

| Variable         | Description                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `VITE_API_URL`   | Leave it empty when the API serves the app, and in development. Set it only when the API runs on another domain |
| `VITE_API_PROXY` | Development only: where Vite forwards `/api` requests. Default: `http://localhost:5000`         |

## API

**Base URL:** `/api/v1`. The interactive docs are at **`/api/v1/docs`**, where you can sign in and try every endpoint. The raw spec is at `/api/v1/docs.json`.

### Authentication

1. `POST /auth/signup` or `POST /auth/login` returns an access `token` and sets an httpOnly `refresh_token` cookie.
2. Send the token with every request: `Authorization: Bearer <token>`.
3. When the token expires (a `401` response), `POST /auth/refresh` returns a new one using the cookie. The web app does this for you.

Password reset takes three steps: `POST /auth/forgotPassword` emails a 6-digit code, `POST /auth/verifyResetCode` checks it, and `POST /auth/resetPassword` sets the new password.

### Responses

Success:

```json
{
  "success": true,
  "message": "data retrieved successfully",
  "data": { "...": "..." },
  "meta": { "page": 1, "limit": 10, "total": 37, "totalPages": 4 }
}
```

`meta` only appears on lists. Errors look like this:

```json
{ "success": false, "error": { "message": "Venue not found" } }
```

In development, errors also include `error.details` with the error name and stack.

Status codes used: `200`, `201`, `204`, `400` (validation), `401` (not signed in), `403` (not allowed or suspended), `404`, `409` (conflict, for example a slot that's already taken), `413` (file too large), `429` (too many requests).

### Lists: filter, search, sort, page

List endpoints share one query style. Each endpoint accepts only its own fields, and Swagger lists them.

| You want                      | Example                                     |
| ----------------------------- | ------------------------------------------- |
| An exact value (or any of several) | `?sportCategory=football,padel`        |
| Text that contains something  | `?city=cai`                                 |
| A number or date range        | `?hourlyPrice[gte]=300&hourlyPrice[lte]=800` (`gt`, `gte`, `lt`, `lte`) |
| Items that have all of these  | `?facilities=parking,showers`               |
| No filter                     | `?status=all`                               |
| Search                        | `?search=arena`                             |
| Sort (`-` means descending)   | `?sort=-rating,hourlyPrice`                 |
| Paging                        | `?page=2&limit=20` (limit 1 to 100, default 10) |
| Only some fields              | `?fields=name,hourlyPrice` (`id` is always included) |

### Endpoints

67 endpoints in 9 areas. Swagger has every endpoint, with examples.

| Area            | Base path                 | Who                          | What it covers                                                        |
| --------------- | ------------------------- | ---------------------------- | --------------------------------------------------------------------- |
| Auth            | `/auth`                   | Public                       | Sign up, log in, refresh, log out, password reset                     |
| Profile         | `/users/profile`          | Signed in                    | Personal info, profile picture, change password, delete account       |
| Stadiums        | `/venues`                 | Public, owners, admins       | Browse, details, add, pause, resume, delete, approve, reject          |
| Bookings        | `/bookings`               | Public, players, owners, admins | Free slots, checkout, book, my bookings, accept or reject, details    |
| Favorites       | `/favorites`              | Players                      | List, add, remove                                                     |
| Reviews         | `/reviews/venue/{id}`     | Public, players              | List, add or update, delete                                           |
| Owner dashboard | `/owners`                 | Owners                       | Overview, bookings, availability and blocks, earnings, stadiums, photos |
| Admin dashboard | `/admins`                 | Admins                       | Overview, users, stadium approvals, bookings, messages                |
| Contact         | `/contact`                | Public                       | Send a message (5 per 15 minutes per IP address)                      |

## Database

```mermaid
erDiagram
    User ||--o{ Venue : owns
    User ||--o{ Booking : makes
    User ||--o{ Review : writes
    User ||--o{ Favorite : saves
    User |o--o{ ContactMessage : sent
    Venue ||--o{ VenuePhoto : has
    Venue ||--o{ Booking : receives
    Venue ||--o{ BlockedSlot : closes
    Venue ||--o{ Review : gets
    Venue ||--o{ Favorite : appears_in
```

| Model            | What it stores                                                                      |
| ---------------- | ----------------------------------------------------------------------------------- |
| `User`           | Players, owners and admins: role, active flag, profile picture, password reset data |
| `Venue`          | A stadium: sport, pitch size, surface, price, hours, facilities, location, InstaPay address, status |
| `VenuePhoto`     | Stadium photos on Cloudinary. The first one is the cover                            |
| `Booking`        | One slot on one date: prices, contact details, the receipt and the status           |
| `BlockedSlot`    | A time range the owner closed, with the reason                                      |
| `Review`         | A 1 to 5 rating and a comment, one per player per stadium                           |
| `Favorite`       | A stadium a player saved                                                            |
| `ContactMessage` | A Contact us message and its status                                                 |

Deleting an account also deletes its stadiums, bookings, reviews and favorites. The account's Contact us messages are kept for the admins.

**Changing the schema:** edit `Backend/prisma/schema.prisma`, then run `npm run migrate`. Commit the new files in `Backend/migrations` and `Backend/src/prisma`.

## Security

- **Passwords** are hashed with bcrypt. Login answers the same way for an unknown email and a wrong password, so it doesn't reveal which accounts exist.
- **Sessions**: access tokens are short-lived and the web app keeps them in memory, not in localStorage. The refresh token lives in an httpOnly, `SameSite=Strict` cookie that only `/api/v1/auth` receives, and in production it's sent over HTTPS only.
- **Password reset codes** have 6 digits, are stored hashed, and expire after 10 minutes. The forgot password response never says whether an email is registered.
- **Access control**: every protected route checks the role (player, owner or admin) and whether the account is suspended. Another player's booking and a hidden stadium answer `404`, so IDs can't be probed.
- **Validation**: express-validator checks request bodies, query strings and URL IDs before they reach the controllers. User data goes out through a whitelist, so password hashes and reset codes are never sent.
- **Uploads** are checked for type and size: photos are JPEG, PNG or WebP up to 5 MB, and receipts are JPG, PNG or PDF up to 10 MB. If saving a new stadium, booking or profile picture fails, the files just uploaded are deleted from Cloudinary.
- **HTTP hardening**: helmet with a Content Security Policy, a CORS allowlist, a rate limit on the Contact us form, and no stack traces in production errors.

## Deployment

The simplest setup is one Node server, for example on Render. The API serves the built app, so the app and the API share a domain. There's no CORS to set up, and the refresh cookie works without extra settings.

| Setting       | Value                                                              |
| ------------- | ------------------------------------------------------------------ |
| Build command | `npm install && npm run build`                                     |
| Start command | `npm run prod`                                                     |
| Environment   | Everything in `Backend/.env.example`, with `NODE_ENV=production`   |

Run `npm run migrate` against the production database once, and again after every schema change.

To host the frontend on its own, set `VITE_API_URL` (when building the frontend) to the API's address, and `CLIENT_URL` on the API to the frontend's address. Keep both on the same site, for example `app.example.com` and `api.example.com`. The refresh cookie is `SameSite=Strict`, so browsers won't send it between two different sites.

## Known limitations

- There are no automated tests yet.
- A pending booking doesn't expire on its own. It holds the slot until the owner answers or the time passes.
- Players can't cancel a booking yet. The `cancelled` status exists in the database, but no endpoint sets it.
- The rate limiter keeps its counts in memory, so they reset when the server restarts and aren't shared between several server instances.
- Payments are manual: owners check the InstaPay receipts themselves. There are no card payments, refunds or payouts.

## Contributing

1. Create a branch from `main`.
2. Keep the API docs in sync: when you add or change an endpoint, update its file in `Backend/src/docs/paths/`.
3. When you change the schema, run `npm run migrate` and commit the generated files.
4. Run `npm run lint` before you push.
5. Open a pull request.

## Team

Built as a graduation project for the **Digital Egypt Pioneers Initiative (DEPI)**.

- **Backend:** Omar Gamal, Ahmed Arafa
- **Frontend:** Youssef Wageh, Habiba Mohamed, Farah Shabaan, Rewan Tarek

Demo stadium photos in the seed data come from [Unsplash](https://unsplash.com).
