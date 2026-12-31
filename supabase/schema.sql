-- =============================================================================
-- La Zone SPA & Beauty — Schéma PostgreSQL / Supabase complet
-- Prévention atomique des doubles réservations via verrou transactionnel
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Catégories de prestations
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  tagline text not null default '',
  description text not null default '',
  image_url text not null default '',
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Prestations
create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  external_id text unique,
  category_slug text not null references categories(slug) on update cascade,
  subcategory text not null default '',
  name text not null,
  description text not null default '',
  duration_min int not null check (duration_min > 0),
  price_mad numeric(10, 2) not null check (price_mad >= 0),
  price_type text not null default 'FIXED' check (price_type in ('FIXED', 'STARTS_AT')),
  member_price_mad numeric(10, 2),
  image_url text not null default '',
  rating numeric(3, 2),
  reviews_count int,
  is_popular boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_services_category on services(category_slug);
create index if not exists idx_services_active on services(is_active);

-- 3. Personnel / Praticiennes
create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null,
  bio text not null default '',
  initials text not null default '',
  specialty_categories text[] not null default '{}',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 4. Horaires hebdomadaires du personnel (0 = Dimanche, 1 = Lundi, ..., 6 = Samedi)
create table if not exists staff_schedules (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  day_of_week int not null check (day_of_week between 0 and 6),
  is_working boolean not null default true,
  start_time text not null default '10:00',
  end_time text not null default '20:00',
  unique (staff_id, day_of_week)
);

-- 5. Indisponibilités / Congés / Blocages
create table if not exists blocked_slots (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references staff(id) on delete cascade, -- NULL = fermeture globale
  block_date date not null,
  start_time text not null default '00:00',
  end_time text not null default '23:59',
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_blocked_date on blocked_slots(block_date);

-- 6. Clientes
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email text not null unique,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Rendez-vous
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  client_id uuid not null references clients(id),
  staff_id uuid not null references staff(id),
  requested_any_staff boolean not null default false,
  booking_date date not null,
  start_time text not null, -- HH:MM
  end_time text not null,   -- HH:MM
  total_duration_min int not null check (total_duration_min > 0),
  total_price_mad numeric(10, 2) not null check (total_price_mad >= 0),
  is_club_member boolean not null default false,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  client_notes text not null default '',
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_date_staff on bookings(booking_date, staff_id, status);

-- 8. Prestations incluses dans un rendez-vous
create table if not exists booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  service_id uuid not null references services(id),
  service_name text not null,
  duration_min int not null,
  price_mad numeric(10, 2) not null
);

-- 9. Avis clientes
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  initials text not null,
  rating int not null check (rating between 1 and 5),
  text text not null,
  context text not null default '',
  review_date date not null default current_date,
  is_featured boolean not null default false,
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);

-- 10. Messages de contact
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null default '',
  subject text not null default '',
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 11. Paramètres du salon
create table if not exists settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Fonction RPC atomique anti-double-réservation
-- =============================================================================
create or replace function create_booking_atomic(
  p_reference text,
  p_full_name text,
  p_phone text,
  p_email text,
  p_staff_id uuid,
  p_requested_any boolean,
  p_booking_date date,
  p_start_time text,
  p_end_time text,
  p_total_duration_min int,
  p_total_price_mad numeric,
  p_is_club_member boolean,
  p_client_notes text
) returns uuid
language plpgsql
security definer
as $$
declare
  v_client_id uuid;
  v_booking_id uuid;
  v_conflict int;
begin
  -- Verrou transactionnel exclusif par praticienne + date
  perform pg_advisory_xact_lock(hashtext(p_staff_id::text || ':' || p_booking_date::text));

  -- Vérifie les conflits horaires actifs
  select count(*) into v_conflict
  from bookings
  where staff_id = p_staff_id
    and booking_date = p_booking_date
    and status in ('pending', 'confirmed')
    and start_time < p_end_time
    and end_time > p_start_time;

  if v_conflict > 0 then
    raise exception 'SLOT_CONFLICT' using errcode = '23P01';
  end if;

  -- Upsert cliente
  insert into clients (full_name, phone, email)
  values (p_full_name, p_phone, lower(p_email))
  on conflict (email) do update
    set full_name = excluded.full_name,
        phone = excluded.phone,
        updated_at = now()
  returning id into v_client_id;

  -- Insertion du rendez-vous
  insert into bookings (
    reference, client_id, staff_id, requested_any_staff,
    booking_date, start_time, end_time,
    total_duration_min, total_price_mad, is_club_member,
    status, client_notes
  ) values (
    p_reference, v_client_id, p_staff_id, p_requested_any,
    p_booking_date, p_start_time, p_end_time,
    p_total_duration_min, p_total_price_mad, p_is_club_member,
    'confirmed', coalesce(p_client_notes, '')
  )
  returning id into v_booking_id;

  return v_booking_id;
end;
$$;

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================
alter table categories enable row level security;
alter table services enable row level security;
alter table staff enable row level security;
alter table staff_schedules enable row level security;
alter table blocked_slots enable row level security;
alter table reviews enable row level security;
alter table bookings enable row level security;
alter table booking_items enable row level security;
alter table clients enable row level security;
alter table contact_messages enable row level security;
alter table settings enable row level security;

create policy "Lecture publique catégories" on categories for select using (is_active = true);
create policy "Lecture publique prestations" on services for select using (is_active = true);
create policy "Lecture publique équipe" on staff for select using (is_active = true);
create policy "Lecture publique horaires" on staff_schedules for select using (true);
create policy "Lecture publique avis approuvés" on reviews for select using (is_approved = true);
create policy "Lecture publique paramètres" on settings for select using (true);
create policy "Envoi public messages contact" on contact_messages for insert with check (true);
create policy "Admin complet bookings" on bookings for all using (auth.role() = 'authenticated');
create policy "Admin complet clients" on clients for all using (auth.role() = 'authenticated');
create policy "Admin complet services" on services for all using (auth.role() = 'authenticated');
create policy "Admin complet staff" on staff for all using (auth.role() = 'authenticated');
create policy "Admin complet schedules" on staff_schedules for all using (auth.role() = 'authenticated');
create policy "Admin complet blocked_slots" on blocked_slots for all using (auth.role() = 'authenticated');
create policy "Admin complet settings" on settings for all using (auth.role() = 'authenticated');
