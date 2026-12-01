-- Two held visits can no longer overlap in real time. The "over 2 hours blocks the whole day" rule stays in the
-- client booking screen only, so the owner can add a job at any open time, such as 2 PM after a 10 AM to 1 PM visit.
alter table public.requests drop constraint if exists requests_no_double_booking;
alter table public.requests
  add constraint requests_no_double_booking
  exclude using gist (
    (tsrange(
      confirmed_date::timestamp
        + make_interval(hours => split_part(confirmed_time, ':', 1)::int, mins => split_part(confirmed_time, ':', 2)::int),
      confirmed_date::timestamp
        + make_interval(hours => split_part(confirmed_time, ':', 1)::int + block_hours, mins => split_part(confirmed_time, ':', 2)::int)
    )) with &&
  )
  where (status = 'confirmed');
