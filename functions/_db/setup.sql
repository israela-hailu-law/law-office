-- אזור הניהול של אתר עו"ד ישראלה היילו
create type public.item_kind as enum ('story','faq','situation','service','contact','sections');
create type public.item_status as enum ('draft','published','hidden','trash');

create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade, name text not null default '');

-- draft = מה שנערך בניהול. live = מה שמופיע באתר.
create table public.items (
  id uuid primary key default gen_random_uuid(),
  kind public.item_kind not null,
  status public.item_status not null default 'draft',
  sort int not null default 0,
  draft jsonb not null default '{}' check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 20000),
  live jsonb check (live is null or (jsonb_typeof(live) = 'object' and pg_column_size(live) < 20000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_has_live check (status <> 'published' or live is not null)
);
create index items_order on public.items(kind, sort);

-- העתק של כל מה שעלה לאתר, עם תאריך (שמירת פרסומים)
create table public.item_versions (
  id bigint generated always as identity primary key,
  item_id uuid not null, kind public.item_kind not null, event text not null, content jsonb, at timestamptz not null default now()
);

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create function public.items_touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;
create trigger items_touch before update on public.items for each row execute function public.items_touch();

create function public.items_log() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published' or old.live is distinct from new.live) then
    insert into public.item_versions(item_id,kind,event,content) values (new.id,new.kind,'published',new.live);
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status <> 'published' then
    insert into public.item_versions(item_id,kind,event) values (new.id,new.kind,'removed');
  end if;
  return null;
end $$;
revoke execute on function public.items_log() from public, anon, authenticated;
create trigger items_log after insert or update on public.items for each row execute function public.items_log();

alter table public.admins enable row level security;
alter table public.items enable row level security;
alter table public.item_versions enable row level security;
revoke all on public.admins, public.items, public.item_versions from anon, authenticated;
grant select (id, kind, status, sort, live) on public.items to anon;   -- טיוטות לא נחשפות
grant select, insert, update on public.items to authenticated;         -- אין מחיקה לצמיתות
grant select on public.item_versions, public.admins to authenticated;

create policy "public reads live" on public.items for select to anon using (status = 'published');
create policy "admin reads"   on public.items for select to authenticated using ((select public.is_admin()));
create policy "admin inserts" on public.items for insert to authenticated with check ((select public.is_admin()));
create policy "admin updates" on public.items for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin versions" on public.item_versions for select to authenticated using ((select public.is_admin()));
create policy "own admin row" on public.admins for select to authenticated using (user_id = (select auth.uid()));

insert into public.items (kind, status, sort, draft, live)
select kind::public.item_kind, 'published', sort, d, d from (values
  ('service',1,'{"title":"דיני תעבורה","text":"ייצוג בעבירות תנועה והליכים הנלווים להן."}'::jsonb),
  ('service',2,'{"title":"משרד הרישוי","text":"שיטת הניקוד, פסילות והשבת רישיון נהיגה."}'),
  ('service',3,'{"title":"המכון הרפואי לבטיחות בדרכים (מרב״ד)","text":"ייצוג בהליכי המכון ובוועדות הערר."}'),
  ('service',4,'{"title":"עתירות מנהליות","text":"נגד החלטות משרד התחבורה וועדות הערר של משרד הבריאות."}'),
  ('contact',1,'{"phone":"052-4051558","email":"Israela@hailu-lawoffice.com","google":""}'),
  ('sections',1,'{"story":true,"faq":true,"situation":true,"service":true}')
) v(kind,sort,d);
insert into public.items (kind, sort, draft) values
  ('situation',1,'{"title":"קיבלתי זימון למרב״ד"}'),('situation',2,'{"title":"צברתי נקודות"}'),
  ('situation',3,'{"title":"הרישיון נפסל או לא חודש"}'),('situation',4,'{"title":"קיבלתי החלטה ואני רוצה לערער"}');
