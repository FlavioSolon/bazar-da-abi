-- Migration: AbacatePay v2 Checkout + Atomic Reservations + Manaus Launch Shipping + Split/National Standby
-- Non-destructive & idempotent SQL for Supabase Postgres (products.id is bigint)

create extension if not exists pgcrypto;

-- 1. Standby table: partners (for future split & partner consignment)
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  document text null,
  origin_cep char(8) null check (origin_cep is null or origin_cep ~ '^[0-9]{8}$'),
  abacatepay_account_id text null,
  commission_rate_bps integer not null default 0 check (commission_rate_bps >= 0 and commission_rate_bps <= 10000),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Non-destructive evolution of public.products
-- Note: width / length_cm already exist as text garment measurements; package_* / weight_g are standby parcel metrics.
alter table public.products
  add column if not exists owner_type text not null default 'store',
  add column if not exists partner_id uuid null references public.partners(id),
  add column if not exists origin_cep char(8) not null default '69093415',
  add column if not exists allow_local_delivery boolean not null default true,
  add column if not exists allow_national_shipping boolean not null default false,
  add column if not exists weight_g integer null,
  add column if not exists package_width_cm integer null,
  add column if not exists package_height_cm integer null,
  add column if not exists package_length_cm integer null,
  add column if not exists reserved_until timestamptz null,
  add column if not exists reserved_by_order_id uuid null,
  add column if not exists abacatepay_product_id text null;

-- Add constraints cleanly if missing
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_owner_type_check') then
    alter table public.products add constraint products_owner_type_check check (owner_type in ('store', 'partner'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_origin_cep_check') then
    alter table public.products add constraint products_origin_cep_check check (origin_cep ~ '^[0-9]{8}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_weight_g_check') then
    alter table public.products add constraint products_weight_g_check check (weight_g is null or weight_g > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_package_width_cm_check') then
    alter table public.products add constraint products_package_width_cm_check check (package_width_cm is null or package_width_cm > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_package_height_cm_check') then
    alter table public.products add constraint products_package_height_cm_check check (package_height_cm is null or package_height_cm > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_package_length_cm_check') then
    alter table public.products add constraint products_package_length_cm_check check (package_length_cm is null or package_length_cm > 0);
  end if;
end $$;

-- Backfill origin_cep safely from existing origin_zip when valid 8 digits exist
update public.products
set origin_cep = regexp_replace(origin_zip, '\D', '', 'g')
where origin_zip is not null
  and length(regexp_replace(origin_zip, '\D', '', 'g')) = 8
  and origin_cep = '69093415';

-- 3. Single-row operational settings table (controllable in /admin without redeploy)
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  manaus_only boolean not null default true,
  flat_shipping_manaus_cents integer not null default 1500 check (flat_shipping_manaus_cents >= 0),
  allow_pickup boolean not null default false,
  national_shipping_enabled boolean not null default false,
  split_enabled boolean not null default false,
  default_origin_cep char(8) not null default '69093415' check (default_origin_cep ~ '^[0-9]{8}$'),
  reservation_minutes integer not null default 15 check (reservation_minutes between 5 and 120),
  updated_at timestamptz not null default now()
);

insert into public.store_settings (
  id,
  manaus_only,
  flat_shipping_manaus_cents,
  allow_pickup,
  national_shipping_enabled,
  split_enabled,
  default_origin_cep,
  reservation_minutes
)
values (1, true, 1500, false, false, false, '69093415', 15)
on conflict (id) do nothing;

-- 4. Order code sequence & orders table
create sequence if not exists public.order_code_seq start 1;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  public_token text unique not null,
  status text not null check (
    status in (
      'pending_payment',
      'paid',
      'preparing',
      'shipped',
      'delivered',
      'expired',
      'canceled',
      'refunded'
    )
  ),
  payment_provider text not null default 'abacatepay',
  abacatepay_billing_id text unique null,
  abacatepay_checkout_url text null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  customer_tax_id text not null,
  shipping_cep char(8) not null check (shipping_cep ~ '^[0-9]{8}$'),
  shipping_street text not null,
  shipping_number text not null,
  shipping_complement text null,
  shipping_district text not null,
  shipping_city text not null,
  shipping_state char(2) not null,
  shipping_method text not null check (shipping_method in ('manaus_flat', 'pickup', 'national_quote')),
  shipping_amount_cents integer not null check (shipping_amount_cents >= 0),
  tracking_code text null,
  subtotal_cents integer not null check (subtotal_cents > 0),
  total_cents integer not null check (total_cents > 0),
  dev_fee_cents integer not null default 0,
  split_snapshot jsonb null,
  conflict_note text null,
  expires_at timestamptz not null,
  paid_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Order items snapshot
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id bigint not null references public.products(id),
  quantity integer not null default 1 check (quantity > 0),
  title_snapshot text not null,
  price_cents_snapshot integer not null check (price_cents_snapshot > 0),
  origin_cep_snapshot char(8) not null check (origin_cep_snapshot ~ '^[0-9]{8}$'),
  owner_type_snapshot text not null default 'store' check (owner_type_snapshot in ('store', 'partner')),
  partner_id_snapshot uuid null,
  allow_local_snapshot boolean not null default true,
  allow_national_snapshot boolean not null default false,
  image_url_snapshot text null
);

-- 6. Webhook idempotency & audit log
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'abacatepay',
  external_event_id text unique not null,
  event_type text not null,
  payload jsonb not null,
  status text not null check (status in ('processed', 'ignored', 'error')),
  error_message text null,
  received_at timestamptz not null default now(),
  processed_at timestamptz null
);

-- 7. Indexes
create index if not exists idx_orders_public_token on public.orders (public_token);
create index if not exists idx_orders_billing_id on public.orders (abacatepay_billing_id);
create index if not exists idx_orders_status_expires on public.orders (status, expires_at);
create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_products_reserved_until on public.products (reserved_until);
create index if not exists idx_webhook_events_external_id on public.webhook_events (external_event_id);

-- 8. Row Level Security (strict server-side service_role access only for checkout/admin tables)
alter table public.partners enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.webhook_events enable row level security;

-- 9. Atomic PL/pgSQL Functions for Serverless Concurrency Control

create or replace function public.next_order_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
  v_year text;
begin
  v_seq := nextval('public.order_code_seq');
  v_year := to_char(now() at time zone 'America/Manaus', 'YYYY');
  return 'AG-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.reserve_products_for_order(
  p_product_ids bigint[],
  p_order_id uuid,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids bigint[];
  v_id bigint;
  v_row public.products%rowtype;
  v_unavailable bigint[] := '{}';
  v_now timestamptz := now();
begin
  select array_agg(distinct x order by x)
  into v_ids
  from unnest(coalesce(p_product_ids, '{}'::bigint[])) as x;

  if v_ids is null or array_length(v_ids, 1) is null then
    return jsonb_build_object('ok', false, 'unavailable_ids', '[]'::jsonb, 'reason', 'EMPTY_ITEMS');
  end if;

  -- Lock candidate product rows in ascending id order to prevent deadlocks
  perform 1
  from public.products
  where id = any(v_ids)
  order by id
  for update;

  -- Clear already-expired reservations on locked rows (respecting 2-min webhook grace only in cron;
  -- for new explicit reservation after expires_at strictly passed, expired rows are eligible if reserved_until <= now())
  foreach v_id in array v_ids loop
    select * into v_row from public.products where id = v_id;

    if not found then
      v_unavailable := array_append(v_unavailable, v_id);
      continue;
    end if;

    if v_row.reserved_until is not null and v_row.reserved_until <= v_now then
      update public.products
      set reserved_until = null,
          reserved_by_order_id = null
      where id = v_id;
      v_row.reserved_until := null;
      v_row.reserved_by_order_id := null;
    end if;

    if coalesce(v_row.is_visible, false) = false
       or coalesce(v_row.quantity, 1) <= 0
       or (v_row.reserved_until is not null and v_row.reserved_until > v_now and v_row.reserved_by_order_id is distinct from p_order_id)
    then
      v_unavailable := array_append(v_unavailable, v_id);
    end if;
  end loop;

  if array_length(v_unavailable, 1) is not null then
    return jsonb_build_object('ok', false, 'unavailable_ids', to_jsonb(v_unavailable));
  end if;

  update public.products
  set reserved_until = p_expires_at,
      reserved_by_order_id = p_order_id
  where id = any(v_ids);

  return jsonb_build_object('ok', true, 'unavailable_ids', '[]'::jsonb);
end;
$$;

create or replace function public.release_reservation_for_order(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released integer := 0;
begin
  update public.products
  set reserved_until = null,
      reserved_by_order_id = null
  where reserved_by_order_id = p_order_id;

  get diagnostics v_released = row_count;
  return v_released;
end;
$$;

create or replace function public.release_expired_reservations()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cutoff timestamptz := now() - interval '2 minutes';
  v_released_products integer := 0;
  v_expired_orders integer := 0;
begin
  update public.products
  set reserved_until = null,
      reserved_by_order_id = null
  where reserved_until is not null
    and reserved_until <= v_cutoff;

  get diagnostics v_released_products = row_count;

  update public.orders
  set status = 'expired',
      updated_at = now()
  where status = 'pending_payment'
    and expires_at <= v_cutoff;

  get diagnostics v_expired_orders = row_count;

  return jsonb_build_object(
    'released_products', v_released_products,
    'expired_orders', v_expired_orders
  );
end;
$$;

create or replace function public.complete_order_payment(
  p_order_id uuid,
  p_billing_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_prod public.products%rowtype;
  v_conflicts text[] := '{}';
  v_now timestamptz := now();
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'ORDER_NOT_FOUND');
  end if;

  if v_order.status in ('paid', 'preparing', 'shipped', 'delivered') then
    return jsonb_build_object('ok', true, 'already_paid', true, 'conflict', false);
  end if;

  -- Lock products in ascending id order
  perform 1
  from public.products p
  join public.order_items oi on oi.product_id = p.id
  where oi.order_id = p_order_id
  order by p.id
  for update;

  for v_item in
    select oi.product_id, oi.quantity, oi.title_snapshot
    from public.order_items oi
    where oi.order_id = p_order_id
    order by oi.product_id
  loop
    select * into v_prod from public.products where id = v_item.product_id;

    if not found
       or coalesce(v_prod.quantity, 1) < v_item.quantity
       or (
         v_prod.reserved_by_order_id is not null
         and v_prod.reserved_by_order_id <> p_order_id
         and v_prod.reserved_until > v_now
       )
    then
      v_conflicts := array_append(v_conflicts, v_item.title_snapshot || ' (#' || v_item.product_id::text || ')');
    end if;
  end loop;

  if array_length(v_conflicts, 1) is not null then
    -- Late payment after expiration and another buyer bought/reserved the item:
    -- record paid order + conflict note without overwriting the other buyer's item.
    update public.products
    set reserved_until = null,
        reserved_by_order_id = null
    where reserved_by_order_id = p_order_id;

    update public.orders
    set status = 'paid',
        paid_at = coalesce(paid_at, v_now),
        abacatepay_billing_id = coalesce(p_billing_id, abacatepay_billing_id),
        conflict_note = 'Pagamento confirmado após expiração; item(ns) já reservado(s)/vendido(s): ' || array_to_string(v_conflicts, ', '),
        updated_at = v_now
    where id = p_order_id;

    return jsonb_build_object(
      'ok', true,
      'already_paid', false,
      'conflict', true,
      'conflict_note', 'Pagamento confirmado após expiração; conferir estoque manualmente.'
    );
  end if;

  for v_item in
    select oi.product_id, oi.quantity
    from public.order_items oi
    where oi.order_id = p_order_id
    order by oi.product_id
  loop
    update public.products
    set quantity = greatest(0, coalesce(quantity, 1) - v_item.quantity),
        reserved_until = null,
        reserved_by_order_id = null
    where id = v_item.product_id;
  end loop;

  update public.orders
  set status = 'paid',
      paid_at = coalesce(paid_at, v_now),
      abacatepay_billing_id = coalesce(p_billing_id, abacatepay_billing_id),
      updated_at = v_now
  where id = p_order_id;

  return jsonb_build_object('ok', true, 'already_paid', false, 'conflict', false);
end;
$$;

create or replace function public.cancel_or_expire_order(
  p_order_id uuid,
  p_next_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_released integer := 0;
begin
  if p_next_status not in ('expired', 'canceled') then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_STATUS');
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'ORDER_NOT_FOUND');
  end if;

  if v_order.status in ('paid', 'preparing', 'shipped', 'delivered', 'refunded') then
    return jsonb_build_object('ok', false, 'reason', 'ORDER_ALREADY_FINALIZED', 'status', v_order.status);
  end if;

  update public.orders
  set status = p_next_status,
      updated_at = now()
  where id = p_order_id;

  v_released := public.release_reservation_for_order(p_order_id);

  return jsonb_build_object('ok', true, 'status', p_next_status, 'released_products', v_released);
end;
$$;

-- Restrict RPC execution strictly to service_role
revoke all on function public.next_order_code() from public, anon, authenticated;
grant execute on function public.next_order_code() to service_role;

revoke all on function public.reserve_products_for_order(bigint[], uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_products_for_order(bigint[], uuid, timestamptz) to service_role;

revoke all on function public.release_reservation_for_order(uuid) from public, anon, authenticated;
grant execute on function public.release_reservation_for_order(uuid) to service_role;

revoke all on function public.release_expired_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_reservations() to service_role;

revoke all on function public.complete_order_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_order_payment(uuid, text) to service_role;

revoke all on function public.cancel_or_expire_order(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_or_expire_order(uuid, text) to service_role;

notify pgrst, 'reload_schema';
