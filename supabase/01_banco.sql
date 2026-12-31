-- TIAFLIX 2.0: banco e segurança. Rode uma vez, em um projeto Supabase NOVO.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  created_at timestamptz not null default now()
);

create table public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','team')),
  can_content boolean not null default false,
  can_top10 boolean not null default false,
  added_at timestamptz not null default now()
);
create unique index um_so_owner on public.staff_roles (role) where role = 'owner';

create table public.media_catalog (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('movie','series')),
  external_key text not null,
  title text not null,
  description text not null default '',
  year text not null default '',
  category text not null default '',
  poster text not null default '',
  backdrop text not null default '',
  video_url text not null default '',
  duration text not null default '',
  featured boolean not null default false,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (type, external_key)
);

create table public.media_top10 (
  position int primary key check (position between 1 and 10),
  media_id uuid not null unique references public.media_catalog(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table public.my_list (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_id uuid not null references public.media_catalog(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, media_id)
);
create table public.watched (like public.my_list including all);
alter table public.watched
  add foreign key (user_id) references auth.users(id) on delete cascade,
  add foreign key (media_id) references public.media_catalog(id) on delete cascade;

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target uuid,
  at timestamptz not null default now()
);

-- Funções de permissão: a resposta vem sempre do banco, nunca do navegador.
create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.staff_roles where user_id = auth.uid() and role = 'owner')
$$;

create function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.staff_roles where user_id = auth.uid()
    and (role = 'owner' or (p = 'content' and can_content) or (p = 'top10' and can_top10)))
$$;

create function public.set_staff(p_email text, p_content boolean, p_top10 boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare alvo uuid;
begin
  if not public.is_owner() then raise exception 'Sem permissão'; end if;
  select id into alvo from auth.users where lower(email) = lower(trim(p_email));
  if alvo is null then raise exception 'Conta não encontrada'; end if;
  insert into public.staff_roles as s (user_id, role, can_content, can_top10)
  values (alvo, 'team', p_content, p_top10)
  on conflict (user_id) do update
    set can_content = excluded.can_content, can_top10 = excluded.can_top10
    where s.role <> 'owner';
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'definir_equipe', alvo);
end $$;

create function public.revoke_staff(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Sem permissão'; end if;
  delete from public.staff_roles where user_id = p_user and role <> 'owner';
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'revogar_equipe', p_user);
end $$;

create function public.list_staff()
returns table (user_id uuid, email text, name text, role text, can_content boolean, can_top10 boolean)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, p.name, s.role, s.can_content, s.can_top10
  from public.staff_roles s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.id = s.user_id
  where public.is_owner()
$$;

create function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'name', ''), 80));
  return new;
end $$;
create trigger novo_perfil after insert on auth.users
  for each row execute function public.novo_perfil();

create function public.registrar_catalogo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, action, target)
  values (auth.uid(), 'catalogo_' || lower(tg_op), case when tg_op = 'DELETE' then old.id else new.id end);
  return null;
end $$;
create trigger auditoria after insert or update or delete on public.media_catalog
  for each row execute function public.registrar_catalogo();

-- RLS e privilégios
alter table public.profiles enable row level security;
alter table public.staff_roles enable row level security;
alter table public.media_catalog enable row level security;
alter table public.media_top10 enable row level security;
alter table public.my_list enable row level security;
alter table public.watched enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_owner(), public.has_perm(text), public.list_staff(),
  public.set_staff(text, boolean, boolean), public.revoke_staff(uuid) to authenticated;

grant select on public.profiles, public.staff_roles, public.audit_log to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, update, delete on public.media_catalog, public.media_top10 to authenticated;
grant select, insert, delete on public.my_list, public.watched to authenticated;

create policy ver on public.profiles for select to authenticated using (id = auth.uid());
create policy editar on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy ver on public.staff_roles for select to authenticated using (user_id = auth.uid() or public.is_owner());
create policy ver on public.audit_log for select to authenticated using (public.is_owner());
create policy ver on public.media_catalog for select to authenticated using (true);
create policy gerir on public.media_catalog for all to authenticated
  using (public.has_perm('content')) with check (public.has_perm('content'));
create policy ver on public.media_top10 for select to authenticated using (true);
create policy gerir on public.media_top10 for all to authenticated
  using (public.has_perm('top10')) with check (public.has_perm('top10'));
create policy proprio on public.my_list for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy proprio on public.watched for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
