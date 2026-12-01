-- Why a client cancelled, so we can see whether it is availability, price or something else.
alter table public.requests
  add column if not exists cancel_reason text,
  add column if not exists cancel_note text;

alter table public.requests
  drop constraint if exists requests_cancel_reason_check;
alter table public.requests
  add constraint requests_cancel_reason_check check (cancel_reason is null or cancel_reason in ('no_time', 'price', 'other_provider', 'changed_mind', 'declined_to_say', 'other'));
