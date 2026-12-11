-- Confronto con i concorrenti (parole chiave della zona, posizioni su Google Maps, siti dei concorrenti).
-- Dati di Google: si rifanno su richiesta e non si tengono oltre i 30 giorni (vedi prospects_daily).
alter table public.prospects
  add column if not exists comparison jsonb,
  add column if not exists compared_at timestamptz;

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

  delete from public.prospects
   where status = 'scartato' and lead_id is null and updated_at < now() - interval '30 days';

  -- i confronti contengono dati di Google: dopo 30 giorni si cancellano (si possono rifare)
  update public.prospects set comparison = null, compared_at = null
   where compared_at < now() - interval '30 days';
end $$;
revoke execute on function public.prospects_daily() from public, anon, authenticated;
