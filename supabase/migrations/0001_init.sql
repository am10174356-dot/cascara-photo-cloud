-- Cascara Photo Cloud 初期スキーマ
-- 共有ワークスペース方式: 認証済みユーザーは全データにアクセス可
-- (将来マルチワークスペース化する場合は workspace_id を各表に追加)

-- ---------------------------------------------------------------------------
-- profiles: auth.users と 1:1
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- 新規ユーザー作成時に profiles 行を自動生成
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------------
-- origins: 産地
-- ---------------------------------------------------------------------------
create table if not exists origins (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- scenes: シーン(作業工程 work / 被写体 subject)+ 自動提案キーワード
-- ---------------------------------------------------------------------------
create table if not exists scenes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('work', 'subject')),
  keywords text[] not null default '{}',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- photos: 変換済み写真。仕分け階層は DB メタデータで保持(Storageはフラット)
-- ---------------------------------------------------------------------------
create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,
  thumb_path text,
  original_filename text not null,
  original_folder text,
  output_format text not null check (output_format in ('jpeg', 'png', 'webp')),
  file_size bigint not null,
  width int,
  height int,
  taken_at timestamptz,
  taken_at_from_file boolean not null default false,
  camera_label text,
  lens text,
  origin_id uuid references origins (id) on delete set null,
  scene_id uuid references scenes (id) on delete set null,
  content_hash text,
  exif jsonb not null default '{}',
  uploaded_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists photos_tree_idx on photos (origin_id, scene_id, taken_at);
create index if not exists photos_hash_idx on photos (content_hash);

-- ---------------------------------------------------------------------------
-- RLS: 認証済みユーザーは全データにアクセス可(共有ワークスペース)
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table origins  enable row level security;
alter table scenes   enable row level security;
alter table photos   enable row level security;

create policy "authenticated_all" on profiles for all to authenticated using (true) with check (true);
create policy "authenticated_all" on origins  for all to authenticated using (true) with check (true);
create policy "authenticated_all" on scenes   for all to authenticated using (true) with check (true);
create policy "authenticated_all" on photos   for all to authenticated using (true) with check (true);

-- ---------------------------------------------------------------------------
-- Storage バケット(private)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('thumbs', 'thumbs', false)
  on conflict (id) do nothing;

create policy "team_rw_objects" on storage.objects for all to authenticated
  using (bucket_id in ('photos', 'thumbs'))
  with check (bucket_id in ('photos', 'thumbs'));

-- ---------------------------------------------------------------------------
-- シードデータ(cascara_config.json + photo_sorter.py SCENE_KEYWORDS 由来)
-- ---------------------------------------------------------------------------
-- 産地はアプリの「設定」画面から登録してください(初期データなし)。

insert into scenes (name, kind, keywords, sort_order) values
  ('収穫',     'work',    array['収穫','harvest','picking'],                         0),
  ('集荷',     'work',    array['集荷','collect','receiving'],                       1),
  ('精製',     'work',    array['精製','washing','pulp','ferment','process','mill'], 2),
  ('乾燥',     'work',    array['乾燥','drying','dry'],                              3),
  ('選別',     'work',    array['選別','sorting','grading','handpick'],              4),
  ('出荷',     'work',    array['出荷','shipping','export','bagging'],               5),
  ('カスカラ', 'subject', array['カスカラ','cascara','husk'],                        6),
  ('コーヒー豆','subject', array['コーヒー豆','bean','parchment','greenbean'],        7),
  ('農園風景', 'subject', array['風景','農園','landscape','scenery'],                8),
  ('その他',   'subject', array[]::text[],                                           9)
  on conflict (name) do nothing;
