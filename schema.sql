-- Run once in Supabase SQL editor as project owner.
begin;
create table public.rc_access (user_id uuid primary key references auth.users(id) on delete cascade, can_write boolean not null default false);
create table public.rc_snapshot (id integer primary key check(id=1), revision integer not null default 0, payload jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
insert into public.rc_snapshot(id) values(1);
alter table public.rc_access enable row level security;
alter table public.rc_snapshot enable row level security;
revoke all on public.rc_access, public.rc_snapshot from anon, authenticated;
grant select on public.rc_access, public.rc_snapshot to authenticated;
create policy rc_own_access on public.rc_access for select to authenticated using(user_id=auth.uid());
create policy rc_read on public.rc_snapshot for select to authenticated using(exists(select 1 from public.rc_access where user_id=auth.uid()));
create function public.rc_publish(expected_revision integer,new_payload jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare result integer;
begin
 if not exists(select 1 from public.rc_access where user_id=auth.uid() and can_write) then raise exception 'Write access denied'; end if;
 if new_payload is null or jsonb_typeof(new_payload) <> 'object' or octet_length(new_payload::text)>1000000 or not (new_payload ?& array['members','cars','money','property','ids','nextId']) or jsonb_typeof(new_payload->'members') <> 'array' or jsonb_typeof(new_payload->'cars') <> 'array' or jsonb_typeof(new_payload->'money') <> 'array' or jsonb_typeof(new_payload->'property') <> 'array' then raise exception 'Invalid snapshot'; end if;
 update public.rc_snapshot set payload=new_payload,revision=revision+1,updated_at=now() where id=1 and revision=expected_revision returning revision into result;
 if result is null then raise exception 'Revision conflict: reload cloud data'; end if;
 return result;
end; $$;
revoke all on function public.rc_publish(integer,jsonb) from public,anon,authenticated;
grant execute on function public.rc_publish(integer,jsonb) to authenticated;
commit;
