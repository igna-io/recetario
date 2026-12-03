create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.household_members (
  household_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 120), active boolean not null default true,
  primary key(household_id,user_id), unique(user_id)
);
create table public.oauth_clients (
  client_id text primary key, name text not null, audience text not null,
  redirect_uris text[] not null default '{}', active boolean not null default true
);
create table public.app_grants (
  household_id uuid not null, user_id uuid not null, client_id text not null references public.oauth_clients(client_id),
  can_read boolean not null default true, can_write boolean not null default false, revoked_at timestamptz,
  primary key(household_id,user_id,client_id),
  foreign key(household_id,user_id) references public.household_members(household_id,user_id) on delete cascade,
  check(not can_write or can_read)
);
create table public.recipes (
  id uuid primary key default gen_random_uuid(), household_id uuid not null,
  current_version integer not null check(current_version>0), updated_at timestamptz not null default now(),
  unique(id,household_id)
);
create table public.recipe_versions (
  recipe_id uuid not null, household_id uuid not null, version integer not null check(version>0),
  title text not null, body text not null, tags text[] not null default '{}', sources jsonb not null default '[]',
  author_id uuid not null, author_name text not null, created_at timestamptz not null default now(),
  primary key(recipe_id,version), foreign key(recipe_id,household_id) references public.recipes(id,household_id),
  check(jsonb_typeof(sources)='array'), check(length(title) between 1 and 200), check(length(body) between 1 and 60000)
);
create table public.cooking_notes (
  id uuid primary key default gen_random_uuid(), recipe_id uuid not null, household_id uuid not null,
  recipe_version integer not null, body text not null check(length(body) between 1 and 10000), cooked_on date,
  sources jsonb not null default '[]' check(jsonb_typeof(sources)='array'),
  author_id uuid not null, author_name text not null, created_at timestamptz not null default now(),
  foreign key(recipe_id,household_id) references public.recipes(id,household_id),
  foreign key(recipe_id,recipe_version) references public.recipe_versions(recipe_id,version)
);
create table public.write_receipts (
  household_id uuid not null, user_id uuid not null, idempotency_key text not null,
  operation text not null, fingerprint text not null, response jsonb not null,
  created_at timestamptz not null default now(), primary key(household_id,user_id,idempotency_key)
);
create index recipes_household_updated on public.recipes(household_id,updated_at desc,id);
create index notes_recipe_created on public.cooking_notes(recipe_id,created_at desc,id);

create function public.cookbook_can_access(p_household uuid,p_write boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null
    and exists(select 1 from public.household_members m where m.household_id=p_household and m.user_id=auth.uid() and m.active)
    and (nullif(auth.jwt()->>'client_id','') is null or exists(
      select 1 from public.oauth_clients c join public.app_grants g on g.client_id=c.client_id
      where c.client_id=auth.jwt()->>'client_id' and c.active and c.audience=auth.jwt()->>'aud'
        and g.household_id=p_household and g.user_id=auth.uid() and g.revoked_at is null
        and g.can_read and (not p_write or g.can_write)
    ));
$$;
create function public.actor_context(p_write boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.household_members;
begin
  select * into m from public.household_members where user_id=auth.uid() and active;
  if m.user_id is null or not public.cookbook_can_access(m.household_id,p_write) then raise insufficient_privilege; end if;
  return jsonb_build_object('userId',m.user_id,'householdId',m.household_id,'name',m.display_name,'clientId',nullif(auth.jwt()->>'client_id',''));
end;
$$;
create function public.set_app_grant(p_client text,p_can_read boolean,p_can_write boolean,p_revoke boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.household_members;
begin
  if auth.uid() is null or nullif(auth.jwt()->>'client_id','') is not null then raise insufficient_privilege; end if;
  select * into m from public.household_members where user_id=auth.uid() and active;
  if m.user_id is null or not exists(select 1 from public.oauth_clients where client_id=p_client and active) then raise insufficient_privilege; end if;
  if p_can_read is null or p_can_write is null or p_revoke is null or (p_can_write and not p_can_read) then raise exception 'Invalid permissions' using errcode='22023'; end if;
  insert into public.app_grants(household_id,user_id,client_id,can_read,can_write,revoked_at)
    values(m.household_id,m.user_id,p_client,p_can_read,p_can_write,case when p_revoke then now() else null end)
    on conflict(household_id,user_id,client_id) do update set can_read=excluded.can_read,can_write=excluded.can_write,revoked_at=excluded.revoked_at;
  return jsonb_build_object('clientId',p_client,'canRead',p_can_read,'canWrite',p_can_write,'revoked',p_revoke);
end;
$$;
create function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare claims jsonb:=event->'claims'; client text:=coalesce(event->>'client_id',event->'claims'->>'client_id'); audience text;
begin
  if client is not null then
    select c.audience into audience from public.oauth_clients c where c.client_id=client and c.active;
    if audience is not null then claims:=jsonb_set(jsonb_set(claims,'{aud}',to_jsonb(audience)),'{client_id}',to_jsonb(client)); end if;
  end if;
  return jsonb_set(event,'{claims}',claims);
end;
$$;

alter table public.household_members enable row level security;
alter table public.oauth_clients enable row level security;
alter table public.app_grants enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_versions enable row level security;
alter table public.cooking_notes enable row level security;
alter table public.write_receipts enable row level security;
create policy own_membership on public.household_members for select to authenticated using(user_id=auth.uid() and active);
create policy registered_clients on public.oauth_clients for select to authenticated using(active and nullif(auth.jwt()->>'client_id','') is null and exists(select 1 from public.household_members where user_id=auth.uid() and active));
create policy own_grants on public.app_grants for select to authenticated using(user_id=auth.uid() and nullif(auth.jwt()->>'client_id','') is null and public.cookbook_can_access(household_id));
create policy recipe_read on public.recipes for select to authenticated using(public.cookbook_can_access(household_id));
create policy version_read on public.recipe_versions for select to authenticated using(public.cookbook_can_access(household_id));
create policy note_read on public.cooking_notes for select to authenticated using(public.cookbook_can_access(household_id));
revoke all on public.household_members,public.oauth_clients,public.app_grants,public.recipes,public.recipe_versions,public.cooking_notes,public.write_receipts from anon,authenticated;
grant select on public.household_members,public.oauth_clients,public.app_grants,public.recipes,public.recipe_versions,public.cooking_notes to authenticated;

create function public.cookbook_check_sources(p_sources jsonb) returns void language plpgsql immutable set search_path='' as $$
declare s jsonb;
begin
  if p_sources is null or jsonb_typeof(p_sources)<>'array' or jsonb_array_length(p_sources)>20 then raise exception 'Provide at most 20 sources' using errcode='22023'; end if;
  for s in select value from jsonb_array_elements(p_sources) loop
    if jsonb_typeof(s)<>'object' or s-array['id','name','url','contribution','text']<>'{}'::jsonb
      or jsonb_typeof(s->'id') is distinct from 'string' or (s->>'id')!~'^[a-z][a-z0-9-]{0,63}$'
      or jsonb_typeof(s->'name') is distinct from 'string' or length(btrim(s->>'name')) not between 1 and 120
      or (s?'url' and (jsonb_typeof(s->'url') is distinct from 'string' or (s->>'url')!~*'^https?://[^[:space:]]+$' or length(s->>'url')>2000))
      or (s?'contribution' and (jsonb_typeof(s->'contribution') is distinct from 'string' or length(s->>'contribution')>1000))
      or (s?'text' and (jsonb_typeof(s->'text') is distinct from 'string' or length(s->>'text')>100000))
      then raise exception 'Invalid source fields' using errcode='22023'; end if;
  end loop;
  if (select count(*)<>count(distinct value->>'id') from jsonb_array_elements(p_sources)) then raise exception 'Source IDs must be unique' using errcode='22023'; end if;
end;
$$;
create function public.cookbook_check_citations(p_body text,p_sources jsonb) returns void language plpgsql immutable set search_path='' as $$
declare citation text[];
begin
  if p_body~'(^|\n)[ \t]{0,3}\[[^]]+\]:' then raise exception 'Source reference definitions are generated automatically' using errcode='22023'; end if;
  for citation in select regexp_matches(p_body,'\[[^]]+\]\[([^]]+)\]','g') loop
    if not exists(select 1 from jsonb_array_elements(p_sources) s where s->>'id'=citation[1]) then raise exception 'Citation source "%" is not included',citation[1] using errcode='22023'; end if;
  end loop;
end;
$$;
create function public.cookbook_sources_json(p_sources jsonb,p_ids jsonb default '[]',p_all boolean default false)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(case when p_all or coalesce(p_ids,'[]') ? (s.value->>'id') then s.value else s.value-'text' end order by s.ordinality),'[]')
  from jsonb_array_elements(p_sources) with ordinality s;
$$;
create function public.cookbook_version_json(v public.recipe_versions,p_ids jsonb default '[]',p_all boolean default false)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',v.recipe_id,'version',v.version,'title',v.title,'body',v.body,'tags',v.tags,
    'sources',public.cookbook_sources_json(v.sources,p_ids,p_all),'createdAt',v.created_at,'authorId',v.author_id,'authorName',v.author_name);
$$;
create function public.cookbook_note_json(n public.cooking_notes,p_ids jsonb default '[]',p_all boolean default false)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',n.id,'recipeId',n.recipe_id,'recipeVersion',n.recipe_version,'body',n.body,'cookedOn',n.cooked_on,
    'sources',public.cookbook_sources_json(n.sources,p_ids,p_all),'createdAt',n.created_at,'authorId',n.author_id,'authorName',n.author_name);
$$;
create function public.cookbook_save_recipe(p_household uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb; request_key text:=p_input->>'idempotencyKey'; fingerprint text; receipt public.write_receipts;
  recipe public.recipes; previous public.recipe_versions; target_id uuid; new_version integer; sources jsonb; answer jsonb; tags text[];
begin
  if not public.cookbook_can_access(p_household,true) then raise insufficient_privilege; end if;
  actor:=public.actor_context(true);
  if request_key is null or length(request_key) not between 8 and 200 then raise exception 'An idempotency key is required' using errcode='22023'; end if;
  if jsonb_typeof(p_input)<>'object' or p_input-array['recipeId','expectedVersion','idempotencyKey','title','body','tags','sources']<>'{}'::jsonb
    or jsonb_typeof(p_input->'title') is distinct from 'string' or length(btrim(p_input->>'title')) not between 1 and 200
    or jsonb_typeof(p_input->'body') is distinct from 'string' or length(p_input->>'body') not between 1 and 60000
    or jsonb_typeof(p_input->'tags') is distinct from 'array' or jsonb_array_length(p_input->'tags')>20
    or length(p_input::text)>1000000 then raise exception 'Invalid recipe fields' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(p_input->'tags') t where jsonb_typeof(t)<>'string' or length(btrim(t#>>'{}')) not between 1 and 40) then raise exception 'Invalid tags' using errcode='22023'; end if;
  select coalesce(array_agg(distinct lower(btrim(value))),'{}') into tags from jsonb_array_elements_text(p_input->'tags');
  sources:=p_input->'sources'; perform public.cookbook_check_sources(sources); perform public.cookbook_check_citations(p_input->>'body',sources);
  if (p_input?'recipeId')<>(p_input?'expectedVersion') then raise exception 'Edits require recipeId and expectedVersion' using errcode='22023'; end if;
  fingerprint:=encode(extensions.digest(p_input::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_household::text||auth.uid()::text||request_key,0));
  select * into receipt from public.write_receipts where household_id=p_household and user_id=auth.uid() and idempotency_key=request_key;
  if found then
    if receipt.operation<>'save_recipe' or receipt.fingerprint<>fingerprint then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return receipt.response;
  end if;
  if p_input?'recipeId' then
    target_id:=(p_input->>'recipeId')::uuid;
    select * into recipe from public.recipes where id=target_id and household_id=p_household for update;
    if not found then raise exception 'not_found' using errcode='P0002'; end if;
    if (p_input->>'expectedVersion')::integer is distinct from recipe.current_version then raise exception 'version_conflict' using errcode='40001'; end if;
    select * into previous from public.recipe_versions where recipe_id=recipe.id and version=recipe.current_version;
    select coalesce(jsonb_agg(case when not (s.value?'text') and old.value?'text' then s.value||jsonb_build_object('text',old.value->'text') else s.value end order by s.ordinality),'[]') into sources
      from jsonb_array_elements(sources) with ordinality s
      left join lateral (select value from jsonb_array_elements(previous.sources) where value->>'id'=s.value->>'id') old on true;
    new_version:=recipe.current_version+1;
    update public.recipes set current_version=new_version,updated_at=now() where id=target_id;
  else
    target_id:=gen_random_uuid(); new_version:=1;
    insert into public.recipes(id,household_id,current_version) values(target_id,p_household,new_version);
  end if;
  if length(sources::text)>1000000 then raise exception 'Keep source text under 1 MB' using errcode='22023'; end if;
  insert into public.recipe_versions(recipe_id,household_id,version,title,body,tags,sources,author_id,author_name)
    values(target_id,p_household,new_version,btrim(p_input->>'title'),p_input->>'body',tags,sources,auth.uid(),actor->>'name');
  answer:=jsonb_build_object('id',target_id,'version',new_version);
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'save_recipe',fingerprint,answer);
  return answer;
end;
$$;

create function public.cookbook_add_note(p_household uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb; request_key text:=p_input->>'idempotencyKey'; fingerprint text; receipt public.write_receipts;
  recipe public.recipes; snapshot public.recipe_versions; note public.cooking_notes; selected jsonb; sources jsonb; answer jsonb;
begin
  if not public.cookbook_can_access(p_household,true) then raise insufficient_privilege; end if;
  actor:=public.actor_context(true);
  if request_key is null or length(request_key) not between 8 and 200 then raise exception 'An idempotency key is required' using errcode='22023'; end if;
  if jsonb_typeof(p_input)<>'object' or p_input-array['recipeId','recipeVersion','body','cookedOn','sourceIds','idempotencyKey']<>'{}'::jsonb
    or jsonb_typeof(p_input->'body') is distinct from 'string' or length(btrim(p_input->>'body')) not between 1 and 10000
    then raise exception 'Invalid cooking note fields' using errcode='22023'; end if;
  fingerprint:=encode(extensions.digest(p_input::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_household::text||auth.uid()::text||request_key,0));
  select * into receipt from public.write_receipts where household_id=p_household and user_id=auth.uid() and idempotency_key=request_key;
  if found then
    if receipt.operation<>'add_note' or receipt.fingerprint<>fingerprint then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return receipt.response;
  end if;
  select * into recipe from public.recipes where id=(p_input->>'recipeId')::uuid and household_id=p_household for share;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  select * into snapshot from public.recipe_versions where recipe_id=recipe.id and version=coalesce((p_input->>'recipeVersion')::integer,recipe.current_version);
  if not found then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
  if p_input?'sourceIds' then selected:=p_input->'sourceIds';
  else select coalesce(jsonb_agg(distinct m[1]),'[]') into selected from regexp_matches(p_input->>'body','\[[^]]+\]\[([^]]+)\]','g') m; end if;
  if jsonb_typeof(selected) is distinct from 'array' or jsonb_array_length(selected)>20
    or exists(select 1 from jsonb_array_elements(selected) s where jsonb_typeof(s)<>'string' or not exists(select 1 from jsonb_array_elements(snapshot.sources) src where src->>'id'=s#>>'{}'))
    then raise exception 'Selected sources must belong to this recipe version' using errcode='22023'; end if;
  select coalesce(jsonb_agg(s.value order by s.ordinality),'[]') into sources from jsonb_array_elements(snapshot.sources) with ordinality s where selected?(s.value->>'id');
  perform public.cookbook_check_citations(p_input->>'body',sources);
  insert into public.cooking_notes(recipe_id,household_id,recipe_version,body,cooked_on,sources,author_id,author_name)
    values(recipe.id,p_household,snapshot.version,btrim(p_input->>'body'),(p_input->>'cookedOn')::date,sources,auth.uid(),actor->>'name') returning * into note;
  answer:=public.cookbook_note_json(note);
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'add_note',fingerprint,answer);
  return answer;
end;
$$;

create function public.cookbook_search(p_household uuid,p_input jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; skip integer:=coalesce((p_input->>'cursor')::integer,0); query text:=lower(btrim(coalesce(p_input->>'query',''))); tag text:=lower(btrim(coalesce(p_input->>'tag','')));
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or length(query)>200 or length(tag)>40 then raise exception 'Invalid search' using errcode='22023'; end if;
  select coalesce(jsonb_agg(item order by updated_at desc,id),'[]') into rows from (
    select r.id,r.updated_at,jsonb_build_object('id',r.id,'title',v.title,'tags',v.tags,'version',r.current_version,'updatedAt',r.updated_at,
      'sourceNames',(select coalesce(jsonb_agg(s->>'name'),'[]') from jsonb_array_elements(v.sources) s),
      'noteCount',(select count(*) from public.cooking_notes n where n.recipe_id=r.id)) item
    from public.recipes r join public.recipe_versions v on v.recipe_id=r.id and v.version=r.current_version
    where r.household_id=p_household and (query='' or position(query in lower(v.title||' '||v.body||' '||array_to_string(v.tags,' ')||' '||v.sources::text))>0)
      and (tag='' or tag=any(v.tags)) order by r.updated_at desc,r.id offset skip limit 31
  ) found;
  return jsonb_build_object('recipes',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
end;
$$;
create function public.cookbook_get_recipe(p_household uuid,p_input jsonb,p_all_source_text boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipe public.recipes; snapshot public.recipe_versions; notes jsonb; skip integer:=coalesce((p_input->>'notesCursor')::integer,0); ids jsonb:=coalesce(p_input->'sourceIds','[]');
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or jsonb_typeof(ids)<>'array' or jsonb_array_length(ids)>20 then raise exception 'Invalid recipe request' using errcode='22023'; end if;
  select * into recipe from public.recipes where id=(p_input->>'recipeId')::uuid and household_id=p_household;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  select * into snapshot from public.recipe_versions where recipe_id=recipe.id and version=coalesce((p_input->>'version')::integer,recipe.current_version);
  if not found then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
  if exists(select 1 from jsonb_array_elements_text(ids) id where not exists(select 1 from jsonb_array_elements(snapshot.sources) s where s->>'id'=id)) then raise exception 'Unknown source ID for this recipe version' using errcode='22023'; end if;
  select coalesce(jsonb_agg(public.cookbook_note_json(n,ids,p_all_source_text) order by n.created_at desc,n.id),'[]') into notes
    from (select * from public.cooking_notes where recipe_id=recipe.id order by created_at desc,id offset skip limit 31) n;
  return jsonb_build_object('recipe',public.cookbook_version_json(snapshot,ids,p_all_source_text),'currentVersion',recipe.current_version,
    'notes',case when jsonb_array_length(notes)>30 then notes-30 else notes end,'nextNotesCursor',case when jsonb_array_length(notes)>30 then skip+30 else null end);
end;
$$;
create function public.cookbook_history(p_household uuid,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; skip integer:=coalesce((p_input->>'cursor')::integer,0); target_id uuid:=(p_input->>'recipeId')::uuid;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 then raise exception 'Invalid history cursor' using errcode='22023'; end if;
  if not exists(select 1 from public.recipes where id=target_id and household_id=p_household) then raise exception 'not_found' using errcode='P0002'; end if;
  select coalesce(jsonb_agg(item order by version desc),'[]') into rows from (
    select v.version,jsonb_build_object('version',v.version,'title',v.title,'authorName',v.author_name,'createdAt',v.created_at,
      'sourceNames',(select coalesce(jsonb_agg(s->>'name'),'[]') from jsonb_array_elements(v.sources) s)) item
      from public.recipe_versions v where v.recipe_id=target_id order by v.version desc offset skip limit 31
  ) found;
  return jsonb_build_object('versions',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
end;
$$;
create function public.cookbook_export(p_household uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipes jsonb;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'currentVersion',r.current_version,
    'versions',(select jsonb_agg(public.cookbook_version_json(v,'[]',true) order by version) from public.recipe_versions v where v.recipe_id=r.id),
    'notes',(select coalesce(jsonb_agg(public.cookbook_note_json(n,'[]',true) order by created_at,id),'[]') from public.cooking_notes n where n.recipe_id=r.id)
  ) order by r.id),'[]') into recipes from public.recipes r where r.household_id=p_household;
  return jsonb_build_object('schemaVersion',1,'exportedAt',now(),'householdId',p_household,'recipes',recipes);
end;
$$;

revoke all on function public.cookbook_can_access(uuid,boolean),public.actor_context(boolean),public.set_app_grant(text,boolean,boolean,boolean),public.custom_access_token_hook(jsonb),
  public.cookbook_check_sources(jsonb),public.cookbook_check_citations(text,jsonb),public.cookbook_sources_json(jsonb,jsonb,boolean),
  public.cookbook_version_json(public.recipe_versions,jsonb,boolean),public.cookbook_note_json(public.cooking_notes,jsonb,boolean),
  public.cookbook_save_recipe(uuid,jsonb),public.cookbook_add_note(uuid,jsonb),public.cookbook_search(uuid,jsonb),public.cookbook_get_recipe(uuid,jsonb,boolean),
  public.cookbook_history(uuid,jsonb),public.cookbook_export(uuid) from public,anon,authenticated;
grant execute on function public.cookbook_can_access(uuid,boolean),public.actor_context(boolean),public.set_app_grant(text,boolean,boolean,boolean),
  public.cookbook_save_recipe(uuid,jsonb),public.cookbook_add_note(uuid,jsonb),public.cookbook_search(uuid,jsonb),public.cookbook_get_recipe(uuid,jsonb,boolean),
  public.cookbook_history(uuid,jsonb),public.cookbook_export(uuid) to authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
