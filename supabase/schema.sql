-- =============================================================================
-- Pizza Night - Complete Supabase Database Schema, Seed Data & Realtime Setup
-- =============================================================================
-- Paste this entire file into your Supabase project's SQL Editor and click Run.
-- Safe to re-run: tables, policies, realtime publication, and seeds are idempotent.

-- Enable UUID generation (already enabled by default in Supabase, included for safety)
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. MENU ITEMS TABLE (Sauces & Toppings managed in /kitchen Menu Prep)
-- -----------------------------------------------------------------------------
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category text not null check (category in ('sauce', 'topping')),
  color text not null default '#D94826',
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_menu_items_category_sort
  on public.menu_items (category, sort_order, created_at);

-- -----------------------------------------------------------------------------
-- 2. ORDERS TABLE (Guest orders synced live between / and /kitchen)
-- -----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  guest_name text not null,
  sauce text,
  sauce_slug text,
  has_cheese boolean not null default true,
  toppings text[] not null default '{}',
  topping_slugs text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at
  on public.orders (created_at asc);

create index if not exists idx_orders_status
  on public.orders (status);

-- Keep updated_at current automatically on order updates
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
  before update on public.orders
  for each row
  execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- Open policies tailored for a private QR-code family pizza party.
-- -----------------------------------------------------------------------------
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;

-- menu_items policies
drop policy if exists "Public can read menu_items" on public.menu_items;
create policy "Public can read menu_items"
  on public.menu_items
  for select
  using (true);

drop policy if exists "Public can insert menu_items" on public.menu_items;
create policy "Public can insert menu_items"
  on public.menu_items
  for insert
  with check (true);

drop policy if exists "Public can update menu_items" on public.menu_items;
create policy "Public can update menu_items"
  on public.menu_items
  for update
  using (true)
  with check (true);

drop policy if exists "Public can delete menu_items" on public.menu_items;
create policy "Public can delete menu_items"
  on public.menu_items
  for delete
  using (true);

-- orders policies
drop policy if exists "Public can read orders" on public.orders;
create policy "Public can read orders"
  on public.orders
  for select
  using (true);

drop policy if exists "Public can insert orders" on public.orders;
create policy "Public can insert orders"
  on public.orders
  for insert
  with check (true);

drop policy if exists "Public can update orders" on public.orders;
create policy "Public can update orders"
  on public.orders
  for update
  using (true)
  with check (true);

drop policy if exists "Public can delete orders" on public.orders;
create policy "Public can delete orders"
  on public.orders
  for delete
  using (true);

-- -----------------------------------------------------------------------------
-- 4. ENABLE SUPABASE REALTIME
-- REPLICA IDENTITY FULL ensures UPDATE and DELETE events include complete rows.
-- -----------------------------------------------------------------------------
alter table public.orders replica identity full;
alter table public.menu_items replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'menu_items'
  ) then
    alter publication supabase_realtime add table public.menu_items;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5. SEED DEFAULT SAUCES & TOPPINGS
-- -----------------------------------------------------------------------------
insert into public.menu_items (name, slug, category, color, is_available, sort_order)
values
  -- Sauces
  ('Tomato Sauce', 'tomato-sauce', 'sauce', '#C83E2B', true, 1),
  ('Tahini',       'tahini',       'sauce', '#DEC392', true, 2),

  -- Vegetables / Toppings
  ('Mushrooms',    'mushrooms',    'topping', '#8C6D53', true, 1),
  ('Sweetcorn',    'sweetcorn',    'topping', '#F4C430', true, 2),
  ('Peppers',      'peppers',      'topping', '#E65124', true, 3),
  ('Black Olives', 'black-olives', 'topping', '#2D2A32', true, 4),
  ('Green Olives', 'green-olives', 'topping', '#6F9334', true, 5),
  ('Jalapeños',    'jalapenos',    'topping', '#2E8B57', true, 6)
on conflict (slug) do nothing;
