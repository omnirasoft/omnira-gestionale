-- Primo contatto anche via WhatsApp, e il link alla demo preparata per l'azienda
alter table public.prospects drop constraint if exists prospects_channel_check;
alter table public.prospects add constraint prospects_channel_check
  check (channel is null or channel in ('telefono', 'linkedin', 'email', 'di_persona', 'whatsapp'));

alter table public.prospects
  add column if not exists demo_url text check (demo_url is null or (char_length(demo_url) <= 500 and demo_url ~* '^https?://'));
