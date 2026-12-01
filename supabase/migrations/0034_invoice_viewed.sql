-- When a client opens the pay link for their final invoice, so Home can show sent, opened and paid.
alter table public.requests
  add column if not exists final_viewed_at timestamptz,
  add column if not exists final_view_count integer not null default 0;
