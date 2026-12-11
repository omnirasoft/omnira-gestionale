-- Prospezione: ricerca di potenziali clienti (Google Places), analisi del loro sito,
-- messaggio di primo contatto preparato e conversione in lead quando li contattate.
-- Il contatto lo fa sempre una persona, uno alla volta (niente invii automatici in massa).

alter type public.lead_source add value if not exists 'prospezione';

create table public.prospect_searches (
  id uuid primary key default gen_random_uuid(),
  sector text not null check (char_length(btrim(sector)) between 2 and 120),
  area text not null check (char_length(btrim(area)) between 2 and 120),
  found integer not null default 0,
  added integer not null default 0,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.prospects (
  id uuid primary key default gen_random_uuid(),
  search_id uuid references public.prospect_searches (id) on delete set null,
  place_id text not null unique,
  name text not null,
  category text,
  address text,
  city text,
  phone text,
  website text,
  maps_url text,
  rating numeric(2, 1),
  reviews integer,
  business_status text,
  -- esito dell'analisi del sito (vedi src/modules/prospezione/site-check.ts)
  site jsonb,
  site_checked_at timestamptz,
  score smallint check (score between 1 and 5),
  reasons text[] not null default '{}',
  status text not null default 'da_valutare'
    check (status in ('da_valutare', 'da_contattare', 'contattato', 'interessato', 'non_interessato', 'scartato')),
  messages jsonb,
  messages_at timestamptz,
  channel text check (channel is null or channel in ('telefono', 'linkedin', 'email', 'di_persona')),
  contacted_at timestamptz,
  followup_on date,
  lead_id uuid references public.leads (id) on delete set null,
  owner_id uuid references public.profiles (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 4000),
  google_fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prospects_status_idx on public.prospects (status, score desc nulls last);
create index prospects_search_idx on public.prospects (search_id);
create index prospects_followup_idx on public.prospects (followup_on) where status = 'contattato';

create trigger prospects_updated_at before update on public.prospects for each row execute function public.set_updated_at();

alter table public.prospect_searches enable row level security;
alter table public.prospects enable row level security;
-- come i lead: li vede tutto il team, li gestisce chi si occupa di vendite
create policy prospect_searches_read on public.prospect_searches for select to authenticated using ((select public.is_staff()));
create policy prospect_searches_write on public.prospect_searches for insert to authenticated
  with check ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
create policy prospects_read on public.prospects for select to authenticated using ((select public.is_staff()));
create policy prospects_insert on public.prospects for insert to authenticated
  with check ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
create policy prospects_update on public.prospects for update to authenticated
  using ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])))
  with check ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
create policy prospects_delete on public.prospects for delete to authenticated
  using ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
grant select, insert on public.prospect_searches to authenticated;
grant select, insert, update, delete on public.prospects to authenticated;

-- Ogni mattina: promemoria dei richiami e pulizia dei dati Google non usati
-- (i termini di Google Maps permettono di conservare i dati dei luoghi solo per 30 giorni,
--  tranne l'identificativo: chi è diventato un vostro contatto resta, gli altri si cancellano)
create or replace function public.prospects_daily()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select coalesce(p.owner_id, p.lead_owner), 'promemoria', 'Da richiamare oggi: ' || p.name,
         'Contattato il ' || to_char(p.contacted_at at time zone 'Europe/Rome', 'DD/MM') || coalesce(' via ' || p.channel, '') || '. Senti com''è andata.',
         '/prospezione?aperto=' || p.id
  from (
    select pr.*, (select owner_id from public.leads l where l.id = pr.lead_id) as lead_owner
    from public.prospects pr
    where pr.status = 'contattato' and pr.followup_on = (now() at time zone 'Europe/Rome')::date
  ) p
  where coalesce(p.owner_id, p.lead_owner) is not null;

  delete from public.prospects
   where status in ('da_valutare', 'scartato', 'non_interessato') and lead_id is null
     and google_fetched_at < now() - interval '30 days';
end $$;
revoke execute on function public.prospects_daily() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('omnira-prospezione', '10 6 * * *', 'select public.prospects_daily()');
  end if;
end $$;
