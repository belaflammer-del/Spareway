-- DEAL-NIVO V5: Produktwissensdatenbank, Deal Finder, Verhandlung, Community.
-- Rein additiv: keine bestehende Tabelle verliert Daten.

-- ── Verhandlung als Kaufakte-Modul ─────────────────────────────
alter table public.kaufakte_modules drop constraint if exists kaufakte_modules_kind_check;
alter table public.kaufakte_modules
  add constraint kaufakte_modules_kind_check
  check (kind in ('chat_check','inspection','costs','image_match','snapshot','outcome','negotiation'));

-- ── Wissensdatenbank ───────────────────────────────────────────
create table if not exists public.kn_brands (
  id text primary key,
  name text not null,
  aliases text[] not null default '{}',
  parent_id text references public.kn_brands(id) on delete set null,
  categories text[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index if not exists kn_brands_name_idx on public.kn_brands (lower(name));

create table if not exists public.kn_products (
  id text primary key,
  category text not null,
  brand_id text not null references public.kn_brands(id) on delete restrict,
  family text not null,
  generation text,
  body_style text,
  display_name text not null,
  aliases text[] not null default '{}',
  production_from integer check (production_from between 1900 and 2100),
  production_to integer check (production_to between 1900 and 2100),
  model_numbers text[] not null default '{}',
  region text,
  specs jsonb not null default '{}',
  norm_key text not null unique,
  origin text not null default 'admin' check (origin in ('import','admin','auto')),
  verified boolean not null default false,
  merged_into text references public.kn_products(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check (production_from is null or production_to is null or production_from <= production_to)
);
create index if not exists kn_products_cat_brand_idx on public.kn_products (category, brand_id);
create index if not exists kn_products_aliases_idx on public.kn_products using gin (aliases);

create table if not exists public.kn_variants (
  id text primary key,
  product_id text not null references public.kn_products(id) on delete cascade,
  name text not null,
  code text,
  aliases text[] not null default '{}',
  production_from integer,
  production_to integer,
  specs jsonb not null default '{}',
  norm_key text not null,
  created_at timestamptz not null default now(),
  unique (product_id, norm_key)
);
create index if not exists kn_variants_product_idx on public.kn_variants (product_id);

create table if not exists public.kn_sources (
  id text primary key,
  title text not null,
  url text check (url is null or url like 'https://%'),
  publisher text,
  source_class text not null check (source_class in ('official','expert','community_verified','community_unverified','ai_suggestion')),
  published_at text,
  license text,
  created_at timestamptz not null default now()
);
create unique index if not exists kn_sources_url_idx on public.kn_sources (url) where url is not null;

create table if not exists public.kn_entries (
  id text primary key,
  product_id text not null references public.kn_products(id) on delete cascade,
  variant_ids text[] not null default '{}',
  year_from integer,
  year_to integer,
  entry_type text not null check (entry_type in ('weakness','defect','maintenance','repair_cost','part_cost','recommendation','inspection_check','fraud_risk','counterfeit_hint','recall','spec_note')),
  title text not null,
  detail text not null,
  severity text not null check (severity in ('low','medium','high')),
  check_advice text,
  cost_min_eur numeric check (cost_min_eur >= 0),
  cost_max_eur numeric check (cost_max_eur >= 0),
  cost_note text,
  source_id text references public.kn_sources(id) on delete set null,
  source_class text not null check (source_class in ('official','expert','community_verified','community_unverified','ai_suggestion')),
  confidence text not null check (confidence in ('high','medium','low')),
  status text not null check (status in ('pending_review','approved','rejected','outdated')),
  version integer not null default 1,
  dedupe_key text not null,
  published_at text,
  collected_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  review_due_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  fts tsvector generated always as (to_tsvector('german', coalesce(title,'') || ' ' || coalesce(detail,'') || ' ' || coalesce(check_advice,''))) stored,
  -- KI-Vorschläge und unbestätigte Berichte dürfen nie freigegeben sein
  check (not (status = 'approved' and source_class in ('ai_suggestion','community_unverified'))),
  check (not (status = 'approved' and source_id is null))
);
create index if not exists kn_entries_product_status_idx on public.kn_entries (product_id, status);
create index if not exists kn_entries_queue_idx on public.kn_entries (status, source_class, created_at desc);
create index if not exists kn_entries_review_due_idx on public.kn_entries (review_due_at) where status = 'approved';
create index if not exists kn_entries_variants_idx on public.kn_entries using gin (variant_ids);
create index if not exists kn_entries_fts_idx on public.kn_entries using gin (fts);
create unique index if not exists kn_entries_dedupe_idx on public.kn_entries (dedupe_key) where status in ('pending_review','approved');

create table if not exists public.kn_entry_history (
  id text primary key,
  entry_id text not null references public.kn_entries(id) on delete cascade,
  version integer not null,
  action text not null,
  snapshot jsonb not null,
  actor text not null,
  at timestamptz not null default now()
);
create index if not exists kn_entry_history_entry_idx on public.kn_entry_history (entry_id, at desc);

-- ── Deal Finder ────────────────────────────────────────────────
create table if not exists public.finder_searches (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  query_text text,
  spec jsonb not null,
  priorities text[] not null default '{}',
  notify boolean not null default false,
  active boolean not null default true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  last_result_count integer,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists finder_searches_user_idx on public.finder_searches (user_id, created_at desc);
create index if not exists finder_searches_due_idx on public.finder_searches (active, next_run_at);

create table if not exists public.finder_seen (
  id text primary key,
  search_id text not null references public.finder_searches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  offer_key text not null,
  first_seen_at timestamptz not null default now(),
  last_price numeric,
  notified_at timestamptz,
  unique (search_id, offer_key)
);

create table if not exists public.finder_marks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  offer_key text not null,
  mark text not null check (mark in ('saved','hidden')),
  offer jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, offer_key, mark)
);

-- ── Community (freiwillig, Feature-Flag) ───────────────────────
create table if not exists public.community_reports (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  analysis_id text references public.analyses(id) on delete set null,
  product_id text references public.kn_products(id) on delete set null,
  variant_id text references public.kn_variants(id) on delete set null,
  category text not null,
  consent_at timestamptz not null,
  consent_version text not null,
  share_community boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected','spam')),
  trust text not null default 'normal' check (trust in ('low','normal','high')),
  bought boolean not null,
  paid_eur numeric check (paid_eur > 0),
  asking_eur numeric,
  condition_rating integer check (condition_rating between 1 and 5),
  matched_listing text check (matched_listing in ('yes','partly','no')),
  defects text[] not null default '{}',
  defects_note text,
  repairs_needed text,
  repair_cost_eur numeric check (repair_cost_eur >= 0),
  assessment_confirmed text check (assessment_confirmed in ('yes','partly','no')),
  satisfaction integer check (satisfaction between 1 and 5),
  flags text[] not null default '{}',
  moderated_by text,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (user_id, analysis_id)
);
create index if not exists community_reports_product_idx on public.community_reports (product_id, status);
create index if not exists community_reports_queue_idx on public.community_reports (status, created_at desc);

create table if not exists public.ai_feedback (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  analysis_id text not null references public.analyses(id) on delete cascade,
  helpful text[] not null default '{}',
  wrong text[] not null default '{}',
  missed text,
  price_accuracy text check (price_accuracy in ('accurate','too_high','too_low','unsure')),
  comment text,
  created_at timestamptz not null default now(),
  unique (user_id, analysis_id)
);

-- ── Row Level Security ─────────────────────────────────────────
-- Der App-Server nutzt die service_role. Für anon/authenticated gibt es keine
-- Tabellenrechte; RLS ist zusätzlich aktiv. Eigene Zeilen sind per Policy lesbar.
alter table public.kn_brands enable row level security;
alter table public.kn_products enable row level security;
alter table public.kn_variants enable row level security;
alter table public.kn_sources enable row level security;
alter table public.kn_entries enable row level security;
alter table public.kn_entry_history enable row level security;
alter table public.finder_searches enable row level security;
alter table public.finder_seen enable row level security;
alter table public.finder_marks enable row level security;
alter table public.community_reports enable row level security;
alter table public.ai_feedback enable row level security;

drop policy if exists "own finder searches" on public.finder_searches;
create policy "own finder searches" on public.finder_searches for select using (auth.uid() = user_id);
drop policy if exists "own finder marks" on public.finder_marks;
create policy "own finder marks" on public.finder_marks for select using (auth.uid() = user_id);
drop policy if exists "own community reports" on public.community_reports;
create policy "own community reports" on public.community_reports for select using (auth.uid() = user_id);
drop policy if exists "own ai feedback" on public.ai_feedback;
create policy "own ai feedback" on public.ai_feedback for select using (auth.uid() = user_id);

grant select, insert, update, delete on all tables in schema public to service_role;
