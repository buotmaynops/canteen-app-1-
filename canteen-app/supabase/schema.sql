-- =====================================================================
-- Campus Canteen Pre-Order & Pickup Slot Manager
-- Supabase (PostgreSQL) schema: tables, constraints, functions,
-- triggers, view, and Row Level Security (RLS)
--
-- How to run: Supabase Dashboard -> SQL Editor -> paste this whole
-- file -> Run. Run it ONCE on a fresh project.
-- =====================================================================


-- =====================================================================
-- 1. TABLES (3NF) + CONSTRAINTS
-- =====================================================================

-- 1.1 profiles: one row per Supabase Auth user (holds the RBAC role)
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text not null unique,
  role        text not null default 'user' check (role in ('admin', 'user')),
  created_at  timestamptz not null default now()
);

-- 1.2 stalls: food stalls inside the canteen
create table public.stalls (
  id        uuid primary key default gen_random_uuid(),
  name      text not null unique,
  location  text,
  is_open   boolean not null default true
);

-- 1.3 menu_items: food/drinks sold by a stall
create table public.menu_items (
  id            uuid primary key default gen_random_uuid(),
  stall_id      uuid not null references public.stalls(id) on delete restrict,
  name          text not null,
  category      text not null,
  price         numeric(8,2) not null check (price > 0),
  stock         int not null default 0 check (stock >= 0),
  is_available  boolean not null default true,
  image_url     text,
  unique (stall_id, name)
);

-- 1.4 pickup_slots: time windows with a maximum number of orders
create table public.pickup_slots (
  id          uuid primary key default gen_random_uuid(),
  slot_date   date not null,
  start_time  time not null,
  end_time    time not null,
  max_orders  int not null check (max_orders > 0),
  check (end_time > start_time),
  unique (slot_date, start_time)
);

-- 1.5 orders: one order is placed by one student for one pickup slot
--     (a slot can receive many orders, up to its max_orders)
create table public.orders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete restrict,
  slot_id     uuid not null references public.pickup_slots(id) on delete restrict,
  status      text not null default 'pending'
              check (status in ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
  created_at  timestamptz not null default now()
);

-- 1.6 order_items: M:N junction table (orders <-> menu_items)
--     unit_price is the price at the time of ordering (historical snapshot)
create table public.order_items (
  order_id      uuid not null references public.orders(id) on delete cascade,
  menu_item_id  uuid not null references public.menu_items(id) on delete restrict,
  quantity      int not null check (quantity > 0),
  unit_price    numeric(8,2) not null check (unit_price > 0),
  primary key (order_id, menu_item_id)
);

-- 1.7 reviews: at most one review per order (UNIQUE order_id => 1:1)
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.orders(id) on delete cascade,
  rating      int not null check (rating between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now()
);

-- Indexes on foreign keys (faster joins, filters, and RLS checks)
create index idx_menu_items_stall_id     on public.menu_items(stall_id);
create index idx_orders_user_id          on public.orders(user_id);
create index idx_orders_slot_id          on public.orders(slot_id);
create index idx_order_items_menu_item   on public.order_items(menu_item_id);


-- =====================================================================
-- 2. FUNCTIONS AND TRIGGERS
-- =====================================================================

-- 2.1 is_admin(): helper used by RLS policies.
--     SECURITY DEFINER so it can read profiles without triggering RLS
--     recursion when it is used inside policies on profiles itself.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- 2.2 TRIGGER 1: automatically create a profiles row when someone signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    new.email,
    'user'   -- everyone starts as a normal user; admins are promoted manually
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2.3 TRIGGER 2a: block orders for a pickup slot that is already full.
--     The slot row is locked (FOR UPDATE) so two students cannot take
--     the last place at the same time.
create or replace function public.enforce_slot_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max     int;
  v_current int;
begin
  select max_orders into v_max
  from public.pickup_slots
  where id = new.slot_id
  for update;

  if v_max is null then
    raise exception 'Pickup slot does not exist.';
  end if;

  select count(*) into v_current
  from public.orders
  where slot_id = new.slot_id
    and status <> 'cancelled';

  if v_current >= v_max then
    raise exception 'This pickup slot is already full.';
  end if;

  return new;
end;
$$;

create trigger trg_orders_enforce_slot_capacity
  before insert on public.orders
  for each row execute function public.enforce_slot_capacity();

-- 2.4 TRIGGER 2b: when an item is added to an order, check availability,
--     copy the real price from menu_items (so the client cannot fake it),
--     and reduce the stock.
create or replace function public.apply_order_item_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price      numeric(8,2);
  v_stock      int;
  v_available  boolean;
begin
  select price, stock, is_available
    into v_price, v_stock, v_available
  from public.menu_items
  where id = new.menu_item_id
  for update;

  if v_price is null then
    raise exception 'Menu item does not exist.';
  end if;

  if not v_available then
    raise exception 'This menu item is not available.';
  end if;

  if v_stock < new.quantity then
    raise exception 'Not enough stock for this menu item.';
  end if;

  update public.menu_items
  set stock = stock - new.quantity
  where id = new.menu_item_id;

  new.unit_price := v_price;
  return new;
end;
$$;

create trigger trg_order_items_apply_stock
  before insert on public.order_items
  for each row execute function public.apply_order_item_stock();


-- 2.5 place_order(): create an order AND its items in ONE transaction.
--     Enforces "an order has one or more items" and avoids leaving an
--     empty order (which would still use up a slot place) if an item fails.
--     SECURITY INVOKER (default) => RLS and the triggers above still apply.
--     unit_price is a dummy value: trg_order_items_apply_stock overwrites it
--     with the real price from menu_items before the row is stored.
--     p_items example: [{"menu_item_id": "<uuid>", "quantity": 2}]
create or replace function public.place_order(p_slot_id uuid, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order_id uuid;
  v_item     jsonb;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in to place an order.';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'An order must contain at least one item.';
  end if;

  insert into public.orders (user_id, slot_id)
  values (auth.uid(), p_slot_id)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.order_items (order_id, menu_item_id, quantity, unit_price)
    values (
      v_order_id,
      (v_item->>'menu_item_id')::uuid,
      (v_item->>'quantity')::int,
      1  -- placeholder; replaced by the trigger with the real price
    );
  end loop;

  return v_order_id;
end;
$$;

revoke execute on function public.place_order(uuid, jsonb) from public, anon;
grant  execute on function public.place_order(uuid, jsonb) to authenticated;

-- =====================================================================
-- 3. SQL VIEW (powers the admin dashboard)
--    security_invoker = true => RLS of the logged-in user still applies
--    (admins see all orders, normal users only see their own).
--    Cancelled orders are listed with total_sales = 0 so they never
--    inflate the sales figures.
-- =====================================================================
create or replace view public.dashboard_order_summary
with (security_invoker = true) as
select
  o.status,
  count(distinct o.id)                          as total_orders,
  coalesce(sum(case when o.status <> 'cancelled'
                    then oi.quantity * oi.unit_price end), 0) as total_sales
from public.orders o
left join public.order_items oi on oi.order_id = o.id
group by o.status;


-- =====================================================================
-- 4. ROW LEVEL SECURITY (enabled on EVERY table)
-- =====================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter table public.profiles     enable row level security;
alter table public.stalls       enable row level security;
alter table public.menu_items   enable row level security;
alter table public.pickup_slots enable row level security;
alter table public.orders       enable row level security;
alter table public.order_items  enable row level security;
alter table public.reviews      enable row level security;

-- ---------- profiles ----------
-- (no INSERT policy: rows are created only by the signup trigger)
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.is_admin());

-- A user can edit their own profile but can NOT promote themselves to admin
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id and (role = 'user' or public.is_admin()));

create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "profiles_delete_admin" on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- ---------- stalls ----------
create policy "stalls_select_authenticated" on public.stalls
  for select to authenticated using (true);

create policy "stalls_insert_admin" on public.stalls
  for insert to authenticated with check (public.is_admin());

create policy "stalls_update_admin" on public.stalls
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "stalls_delete_admin" on public.stalls
  for delete to authenticated using (public.is_admin());

-- ---------- menu_items ----------
create policy "menu_items_select_authenticated" on public.menu_items
  for select to authenticated using (true);

create policy "menu_items_insert_admin" on public.menu_items
  for insert to authenticated with check (public.is_admin());

create policy "menu_items_update_admin" on public.menu_items
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "menu_items_delete_admin" on public.menu_items
  for delete to authenticated using (public.is_admin());

-- ---------- pickup_slots ----------
create policy "pickup_slots_select_authenticated" on public.pickup_slots
  for select to authenticated using (true);

create policy "pickup_slots_insert_admin" on public.pickup_slots
  for insert to authenticated with check (public.is_admin());

create policy "pickup_slots_update_admin" on public.pickup_slots
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "pickup_slots_delete_admin" on public.pickup_slots
  for delete to authenticated using (public.is_admin());

-- ---------- orders ----------
create policy "orders_select_own_or_admin" on public.orders
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- A student can only create their own order, and it must start as 'pending'
create policy "orders_insert_own" on public.orders
  for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

-- A student can only cancel their own order while it is still 'pending'
create policy "orders_update_own_cancel" on public.orders
  for update to authenticated
  using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'cancelled');

create policy "orders_update_admin" on public.orders
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "orders_delete_admin" on public.orders
  for delete to authenticated using (public.is_admin());

-- ---------- order_items ----------
create policy "order_items_select_own_or_admin" on public.order_items
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = auth.uid()
    )
  );

-- Items can only be added to the student's own pending order
create policy "order_items_insert_own_pending" on public.order_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.user_id = auth.uid()
        and o.status = 'pending'
    )
  );

create policy "order_items_update_admin" on public.order_items
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "order_items_delete_admin" on public.order_items
  for delete to authenticated using (public.is_admin());

-- ---------- reviews ----------
create policy "reviews_select_authenticated" on public.reviews
  for select to authenticated using (true);

-- Only the owner of a COMPLETED order can review it
create policy "reviews_insert_own_completed" on public.reviews
  for insert to authenticated
  with check (
    exists (
      select 1 from public.orders o
      where o.id = reviews.order_id
        and o.user_id = auth.uid()
        and o.status = 'completed'
    )
  );

-- Only the owner can edit a review, and it must stay attached to one of
-- their own COMPLETED orders (WITH CHECK is re-evaluated on the new row)
create policy "reviews_update_own" on public.reviews
  for update to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = reviews.order_id and o.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = reviews.order_id
        and o.user_id = auth.uid()
        and o.status = 'completed'
    )
  );

create policy "reviews_delete_own_or_admin" on public.reviews
  for delete to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = reviews.order_id and o.user_id = auth.uid()
    )
  );


-- =====================================================================
-- 5. OPTIONAL MOCK SEED DATA (anonymized; safe to delete)
-- =====================================================================
insert into public.stalls (name, location) values
  ('Rice Meals Corner', 'Canteen - Left Wing'),
  ('Snacks & Drinks',   'Canteen - Right Wing');

insert into public.menu_items (stall_id, name, category, price, stock)
select s.id, v.name, v.category, v.price, v.stock
from (values
  ('Rice Meals Corner', 'Chicken Adobo with Rice', 'Meals',  65.00, 30),
  ('Rice Meals Corner', 'Pork Sinigang with Rice', 'Meals',  70.00, 25),
  ('Snacks & Drinks',   'Banana Cue',              'Snacks', 15.00, 50),
  ('Snacks & Drinks',   'Iced Tea',                'Drinks', 20.00, 60)
) as v(stall_name, name, category, price, stock)
join public.stalls s on s.name = v.stall_name;

insert into public.pickup_slots (slot_date, start_time, end_time, max_orders) values
  (current_date + 1, '10:00', '10:15', 10),
  (current_date + 1, '10:15', '10:30', 10),
  (current_date + 1, '12:00', '12:15', 15);



-- =====================================================================
-- 7. STORAGE BUCKETS AND POLICIES (menu pictures and avatars)
-- =====================================================================
insert into storage.buckets (id, name, public) values
  ('menu-images', 'menu-images', true),
  ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- avatars: anyone can view; users manage only files in their own folder
create policy "avatars_public_read" on storage.objects
  for select to public
  using (bucket_id = 'avatars');

create policy "avatars_own_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars_own_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars_own_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- menu-images: anyone can view; only admins can upload, change, or delete
create policy "menu_images_public_read" on storage.objects
  for select to public
  using (bucket_id = 'menu-images');

create policy "menu_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-images' and public.is_admin());

create policy "menu_images_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'menu-images' and public.is_admin())
  with check (bucket_id = 'menu-images' and public.is_admin());

create policy "menu_images_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-images' and public.is_admin());
-- =====================================================================
-- 6. MAKE YOUR FIRST ADMIN (run AFTER you sign up in the app)
--    Replace the email with your own, then run only this statement.
-- =====================================================================
-- update public.profiles set role = 'admin' where email = 'your-email@example.com';
-- TRIGGER 3: give the stock back when an order is cancelled
create or replace function public.restore_stock_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status <> 'cancelled' and new.status = 'cancelled' then
    update public.menu_items m
    set stock = m.stock + oi.quantity
    from public.order_items oi
    where oi.order_id = new.id and m.id = oi.menu_item_id;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    update public.menu_items m
    set stock = m.stock - oi.quantity
    from public.order_items oi
    where oi.order_id = new.id and m.id = oi.menu_item_id;
  end if;
  return new;
end;
$$;

create trigger trg_orders_restore_stock
  after update of status on public.orders
  for each row execute function public.restore_stock_on_cancel();
