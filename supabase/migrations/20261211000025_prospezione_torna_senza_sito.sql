-- Si torna alla versione precedente: niente ricerca del sito dal nome.
-- Le aziende senza sito su Google Business riprendono il punteggio di prima.
update public.prospects
   set score = case when coalesce(reviews, 0) >= 50 then 5 else 4 end,
       reasons = array_prepend('Senza sito su Google Business: nella scheda Google non è indicato un sito', reasons[2:]),
       site_checked_at = coalesce(site_checked_at, now())
 where website is null and coalesce(business_status, 'OPERATIONAL') = 'OPERATIONAL';

alter table public.prospects drop column if exists site_source, drop column if exists site_guessed_at;

-- Toglie i comuni che Google aveva restituito come se fossero aziende (es. "Longobucco", "Cosenza"):
-- non hanno categoria, il nome coincide con il comune e non sono collegati a un lead.
delete from public.prospects
 where category is null and lead_id is null and lower(name) = lower(coalesce(city, ''));
