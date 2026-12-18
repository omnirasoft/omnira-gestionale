-- Modelli dei messaggi di primo contatto (WhatsApp, email, telefonata, LinkedIn), condivisi tra i soci.
-- I segnaposto tra graffe ({contatto}, {attività}, {gancio}…) li riempie il gestionale con i dati dell'azienda scelta.
create table if not exists public.message_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  channel text not null check (channel in ('whatsapp', 'email', 'telefono', 'linkedin')),
  tone text not null default 'tu' check (tone in ('tu', 'voi')),
  subject text check (subject is null or char_length(subject) <= 200),
  body text not null check (char_length(body) between 1 and 4000),
  is_default boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- un solo modello predefinito per canale
create unique index if not exists message_templates_one_default on public.message_templates (channel) where is_default;
create trigger message_templates_updated_at before update on public.message_templates for each row execute function public.set_updated_at();

alter table public.message_templates enable row level security;
create policy message_templates_read on public.message_templates for select to authenticated using ((select public.is_staff()));
create policy message_templates_insert on public.message_templates for insert to authenticated
  with check ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
create policy message_templates_update on public.message_templates for update to authenticated
  using ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])))
  with check ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));
create policy message_templates_delete on public.message_templates for delete to authenticated
  using ((select public.has_role(array['admin', 'project_manager', 'commerciale']::public.app_role[])));

-- il nome della persona da salutare (es. "Valentina"): Google non lo dà, lo scrivete voi
alter table public.prospects add column if not exists contact_name text check (contact_name is null or char_length(contact_name) <= 80);

insert into public.message_templates (name, channel, tone, subject, body, is_default, created_by) values
('Presentazione di Rudi', 'whatsapp', 'tu', null,
$t$Buongiorno {contatto}, mi chiamo {nome}, co-fondatore di {azienda}: da più di 18 anni realizzo siti web e software per piccole e medie imprese.

Ho fatto un'analisi di mercato per il settore {settore} a {città} e ho notato che per {attività} {gancio}.

Se ti interessa, mi piacerebbe proporti una soluzione per {proposta}: potrei fare un salto da te oppure possiamo sentirci al telefono.

Tieni conto che grazie all'intelligenza artificiale abbiamo ridotto i tempi e i costi di realizzazione, e questo si traduce in un notevole risparmio per i nostri clienti.

Se invece non ti interessa o hai già trovato un'altra soluzione, nessun problema: se in futuro avessi bisogno di una consulenza di questo tipo, puoi contattarmi a questo numero.

Per saperne di più su {azienda} ti rimando al nostro sito omnirasoft.it.

{nome_breve}$t$, true, null),
('Presentazione via email', 'email', 'voi', 'Un sito per {attività}',
$t$Buongiorno {contatto},

mi chiamo {nome}, co-fondatore di {azienda}: da più di 18 anni realizzo siti web e software per piccole e medie imprese.

Ho fatto un'analisi di mercato per il settore {settore} a {città} e ho notato che per {attività} {gancio}.

Se vi interessa, mi piacerebbe proporvi una soluzione per {proposta}: posso passare da voi oppure possiamo sentirci al telefono.

Grazie all'intelligenza artificiale abbiamo ridotto i tempi e i costi di realizzazione, e questo si traduce in un notevole risparmio per i nostri clienti.

Se invece non vi interessa, nessun problema: basta rispondere «no grazie» e non vi scriverò più.

Per saperne di più su {azienda} vi rimando al nostro sito omnirasoft.it.

Buona giornata,
{nome}
{azienda} · {telefono}$t$, true, null),
('Scaletta telefonata', 'telefono', 'voi', null,
$t$• Presentati: «Buongiorno, sono {nome_breve} di {azienda}: da 18 anni realizziamo siti e software per le attività di {città}.»
• Il motivo: «Vi chiamo perché ho visto che {gancio}.»
• La proposta: «Potremmo aiutarvi con {proposta}, con costi ridotti grazie all'intelligenza artificiale.»
• Domanda: «È un tema su cui state ragionando, o non è il momento?»
• Se sì: proponi di passare da loro o una telefonata con calma. Se no: chiedi se puoi richiamare fra qualche mese.
• Chiedi sempre con chi parlare: il titolare o chi segue il sito.$t$, true, null),
('Messaggio LinkedIn', 'linkedin', 'voi', null,
$t$Buongiorno {contatto}, sono {nome_breve} di {azienda}. Ho visto che per {attività} {gancio}: potremmo aiutarvi con {proposta}, con costi ridotti grazie all'intelligenza artificiale. Ne parliamo 15 minuti?$t$, true, null);
