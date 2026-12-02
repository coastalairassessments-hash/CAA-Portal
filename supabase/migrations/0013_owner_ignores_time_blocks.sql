-- Time away stops clients, never the owner: a signed-in admin may confirm a visit on a closed day.
create or replace function public.check_time_blocks() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return new; end if;
  if new.status = 'confirmed' and new.confirmed_date is not null and exists (
    select 1 from public.time_blocks b
    where b.day = new.confirmed_date
      and (b.slot = 'all' or b.slot = new.confirmed_time or new.block_hours > 2)
  ) then
    raise exception 'That time is closed' using errcode = '23P01';
  end if;
  return new;
end $$;
