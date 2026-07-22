alter table public.challenges
add column timer jsonb;

alter table public.challenges
add constraint challenges_timer_object_check
check (timer is null or jsonb_typeof(timer) = 'object');
