-- Da dove viene il sito di un'azienda in Prospezione:
--   google  = indicato nella scheda Google
--   trovato = Google non lo indica, l'abbiamo trovato provando gli indirizzi dal nome (e verificato)
--   manuale = inserito a mano
--   nessuno = confermato a mano che non ha un sito
alter table public.prospects
  add column if not exists site_source text check (site_source in ('google', 'trovato', 'manuale', 'nessuno')),
  add column if not exists site_guessed_at timestamptz;

update public.prospects set site_source = 'google' where website is not null and site_source is null;

-- le aziende già trovate senza sito vanno rianalizzate: si prova a trovare il sito dal nome e si ricalcola il punteggio
update public.prospects set site_checked_at = null where website is null and site_source is null;
