# Pizza Night

A mobile-first, real-time home pizzeria web app built with **Next.js (App Router)**, **Tailwind CSS**, and **Supabase Realtime**, ready to deploy on **Vercel** so guests can scan a QR code on their phone, build a custom spinning SVG pizza, and watch it bake live while parents manage the queue from `/kitchen`.

---

## Features

- **Guest Ordering Flow (`/`)**
  1. **Name Entry** — Warm welcome screen with bottom-anchored `Next` button.
  2. **Build Your Pizza** — Sticky top 1/3 spinning layered SVG pizza that animates sauce, melted mozzarella cheese, and toppings in real time, paired with a scrollable bottom 2/3 menu synced live from Supabase.
  3. **Confirmation ("Ready?")** — Large centered spinning pizza preview, lock-in notice, prominent `Yes!` submit button (with duplicate-submit protection), and `localStorage` persistence.
  4. **Live Order Status** — Real-time tracker (`Order Received` → `In Progress (In the Oven!)` → `Done!`) with celebratory confetti, gentle chime, and haptic vibration when the pizza is ready.
- **Kitchen Dashboard (`/kitchen`)**
  - **Live FIFO Order Queue** — New orders pop in immediately in oldest-first chronological order with bold guest names, timestamps, bullet-point sauce / cheese / topping lists, and large `In Progress` and `Done` controls.
  - **Completed Section** — Completed orders move to a dimmed `Completed` section at the bottom so active orders stay front and center.
  - **Menu Prep Drawer** — Add, edit, toggle on/off, or delete sauces and toppings on the day before guests arrive; changes immediately sync to guests' phones without touching code.

---

## Step 1: Set Up Supabase (Database & Realtime)

1. Go to [supabase.com](https://supabase.com) and sign in (the free tier is plenty for Pizza Night).
2. Click **New Project**, name it `pizza-night`, choose a region close to home, and wait ~1 minute for provisioning.
3. In the left sidebar, open **SQL Editor** → **New query**.
4. Open [`supabase/schema.sql`](./supabase/schema.sql) from this repository, copy its **entire contents**, paste it into the Supabase SQL Editor, and click **Run**.
   - This creates the `menu_items` and `orders` tables, seeds the default sauces (`Tomato Sauce`, `Tahini`) and toppings (`Mushrooms`, `Sweetcorn`, `Peppers`, `Black Olives`, `Green Olives`, `Jalapeños`), configures Row Level Security policies, and enables **Supabase Realtime** on both tables.
5. In the left sidebar, go to **Project Settings** (gear icon) → **API** (or **Data API** / **API Keys**) and copy:
   - **Project URL** (looks like `https://abcdefghijklmno.supabase.co`)
   - **anon / public key** (starts with `eyJ...` or `sb_publishable_...`)

---

## Step 2: Run Locally (Optional)

> Requires Node.js 18.18+ (Node 20 LTS recommended).

1. Create a `.env.local` file in the project root (you can copy `.env.example`):

   ```bash
   cp .env.example .env.local
   ```

2. Paste your Supabase credentials into `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key-here
   ```

3. Install dependencies and start the dev server:

   ```bash
   npm install
   npm run dev
   ```

4. Open:
   - Guest view: `http://localhost:3000`
   - Kitchen dashboard: `http://localhost:3000/kitchen`

---

## Step 3: Deploy to Vercel (for QR Code Guest Access)

1. Push this repository to **GitHub** (or GitLab / Bitbucket).
2. Go to [vercel.com](https://vercel.com), click **Add New… → Project**, and import your `pizza-night` repository.
3. Under **Environment Variables**, add the two variables from Step 1:
   - `NEXT_PUBLIC_SUPABASE_URL` → your Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → your Supabase anon public key
4. Leave the Framework Preset as **Next.js** and click **Deploy**.
5. Once live (e.g., `https://your-pizza-night.vercel.app`):
   - **Guests** scan a QR code pointing to `https://your-pizza-night.vercel.app/`
   - **Kitchen (Parents)** open `https://your-pizza-night.vercel.app/kitchen` on a tablet or phone on the counter.

---

## Day-Of Pizza Night Checklist

1. **Prep the Menu:** Open `/kitchen`, tap **Menu Prep**, and toggle off any ingredients you don't have or add custom sauces/toppings (they automatically get a custom SVG layer on the spinning pizza!).
2. **Optional Order Bell:** Tap **Bell Off → Bell On** in the `/kitchen` header if you'd like a gentle service-bell ding whenever a new order arrives.
3. **Share the QR Code:** Print or display a QR code linking to your Vercel URL (`/`).
4. **Resetting for Next Time:** Before your next Pizza Night, you can clear old orders in the Supabase SQL Editor by running:

   ```sql
   delete from public.orders;
   ```
