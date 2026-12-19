# Khourageous Electrical Engineering Hub website

Website for Khourageous Electrical Engineering Hub: Electrical Engineering & Installation Services in Amasaman – Hobor, Greater Accra.

This is a plain website made of HTML, CSS and JavaScript files. There is no build step and nothing to install, which keeps it simple to understand and to host.

## What is in this folder

| Path | What it does |
| --- | --- |
| `index.html` | The home page: services, how it works, safety notes, projects, about, and the quote form. |
| `privacy.html` | The Privacy Policy linked from the quote form. |
| `admin/index.html` | The private admin page where you sign in to read enquiries and manage projects. |
| `css/styles.css`, `css/admin.css` | How everything looks. |
| `js/config.js` | The public Supabase address and key (safe to publish, see below). |
| `js/api.js` | A small helper that talks to Supabase. |
| `js/site.js` | Makes the home page work: the main switch, the menu, services and projects from the database, and the quote form. |
| `js/admin.js` | Makes the admin page work. |
| `_headers` | Security rules for Cloudflare Pages (see "Putting it online"). |

## How it connects to Supabase

The Supabase project is `khourageous-electrical-hub`. The website talks to it directly from the visitor's browser.

- **Visitors** can read the active services and the published projects, and can send a quote request. They cannot read, change or delete anything else.
- **Admins** (you) sign in on `/admin/` and can read and update enquiries and manage projects and their photos.
- The rules that decide who can do what live in the database (row level security), not in this website. That is why it is safe for `js/config.js` to be public.

**Never put the Supabase `service_role` key, a database password or any other secret key in this repository.** The repository is public.

## See it on your computer

You need Python, which is already on most computers. In this folder run:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in your browser.

## Putting it online (Cloudflare Pages)

1. In Cloudflare, create a Pages project and connect this GitHub repository.
2. Build command: leave empty. Output directory: `/` (the repository root).
3. The `_headers` file is picked up automatically. It stops the site loading anything except its own files, Google Fonts and your Supabase project, which limits the damage if someone ever manages to inject code.

If you use a different host, copy the rules in `_headers` into that host's header settings.

## Admin access

Admins are listed in a private table in Supabase (`private.admins`). Creating a login is not enough: a user must also be added to that list before they can see anything. Ask Claude to add or remove an admin, or add the user's id in the Supabase SQL editor.

## Not done yet

- Customers and invoices are in the database but have no screens yet.
- Two-factor authentication for admin logins is not built into the admin page yet.
- No domain name is set up, so there is no sitemap yet.
- The project gallery stays empty until you add real, completed projects in the admin page.

## Content rules

Only publish things that are true and checkable: no invented statistics, testimonials, projects, qualifications, licences or certifications.
