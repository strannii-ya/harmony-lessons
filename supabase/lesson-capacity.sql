-- Only widen the two bounds. Do not change IDs, references, RLS or grants.
alter table public.lessons
 drop constraint lessons_id_check,
 add constraint lessons_id_check check (id between 1 and 26),
 drop constraint lessons_position_check,
 add constraint lessons_position_check check (position between 1 and 26);
