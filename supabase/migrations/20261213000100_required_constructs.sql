-- v1.5: areas the patient rated 3 or lower on the numeric screen. The conversation may not end
-- (except on the patient's request, a safety halt, or the hard time cap) until each was asked about.
alter table public.sessions
  add column required_constructs text[] not null default '{}';
