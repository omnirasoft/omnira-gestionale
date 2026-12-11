-- Prospezione: email di contatto modificabile e conservazione finché non si scarta.
-- I dati di Google vengono riletti prima dei 30 giorni (all'apertura della pagina),
-- quindi la pulizia automatica tocca solo le aziende scartate.
alter table public.prospects add column if not exists email text check (email is null or char_length(email) <= 200);

update public.prospects set email = site -> 'emails' ->> 0 where email is null and site -> 'emails' ->> 0 is not null;

create or replace function public.prospects_daily()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select coalesce(p.owner_id, p.lead_owner), 'promemoria', 'Da richiamare oggi: ' || p.name,
         'Contattato il ' || to_char(p.contacted_at at time zone 'Europe/Rome', 'DD/MM') || coalesce(' via ' || p.channel, '') || '. Senti com''è andata.',
         '/prospezione/' || p.id
  from (
    select pr.*, (select owner_id from public.leads l where l.id = pr.lead_id) as lead_owner
    from public.prospects pr
    where pr.status = 'contattato' and pr.followup_on = (now() at time zone 'Europe/Rome')::date
  ) p
  where coalesce(p.owner_id, p.lead_owner) is not null;

  -- scartate da più di 30 giorni: via (i termini di Google non permettono di tenerle oltre)
  delete from public.prospects
   where status = 'scartato' and lead_id is null and updated_at < now() - interval '30 days';
end $$;
revoke execute on function public.prospects_daily() from public, anon, authenticated;
