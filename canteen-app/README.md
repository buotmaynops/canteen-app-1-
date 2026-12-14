# Campus Canteen Pre-order & Pickup Slot Manager

Full-stack web app: students pre-order food and reserve a pickup slot; canteen staff manage stalls, menu, slots, and orders.

**Live URL:** https://canteen-app-six-gamma.vercel.app

## Tech stack
React + Vite (TypeScript), Tailwind CSS, React Router, Supabase (PostgreSQL, Auth, Row Level Security), GitHub, Vercel.

## Setup
1. `npm install`
2. Create a Supabase project, open the SQL Editor, and run `supabase/schema.sql` once.
3. Copy `.env.example` to `.env.local` and fill in your Supabase URL and **anon** key.
4. `npm run dev`
5. Register an account in the app, then make it an admin by running the last (commented) statement in `supabase/schema.sql` with your email.

## Deployment (Vercel)
Import the GitHub repo, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables, then deploy. `vercel.json` rewrites all routes to `index.html`. In Supabase -> Authentication -> URL Configuration, set the Site URL and Redirect URLs to your Vercel URL.

## Database
7 normalized (3NF) tables: profiles, stalls, menu_items, pickup_slots, orders, order_items (M:N junction), reviews. RLS is enabled on every table. See `supabase/schema.sql`.

_Add screenshots and the ERD image here._

## Entity-Relationship Diagram

![ERD](erd.png)

## Entity-Relationship Diagram

![ERD](erd.png)


## Features
- Student pre-ordering with pickup slots
- Admin management of menu, slots, and order status
- Mobile-friendly layout
