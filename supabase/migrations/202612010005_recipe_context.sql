alter table public.recipe_versions
  add column description text not null default '' check(length(description)<=280),
  add column background text not null default '' check(length(background)<=10000);
create index notes_recipe_cooked on public.cooking_notes(recipe_id,cooked_on desc nulls last,created_at desc,id);

create or replace function public.cookbook_version_json(v public.recipe_versions,p_ids jsonb default '[]',p_all boolean default false)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',v.recipe_id,'version',v.version,'title',v.title,'description',v.description,'background',v.background,'body',v.body,'tags',v.tags,
    'sources',public.cookbook_sources_json(v.sources,p_ids,p_all),'createdAt',v.created_at,'authorId',v.author_id,'authorName',v.author_name);
$$;
create function public.cookbook_provenance_json(p_recipe uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('createdAt',first.created_at,'createdById',first.author_id,'createdByName',first.author_name,
    'updatedAt',latest.created_at,'updatedById',latest.author_id,'updatedByName',latest.author_name)
  from public.recipes r join public.recipe_versions first on first.recipe_id=r.id and first.version=1
    join public.recipe_versions latest on latest.recipe_id=r.id and latest.version=r.current_version
  where r.id=p_recipe;
$$;
revoke all on function public.cookbook_provenance_json(uuid) from public,anon,authenticated;

create or replace function public.cookbook_save_recipe(p_household uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb; request_key text:=p_input->>'idempotencyKey'; fingerprint text; receipt public.write_receipts;
  recipe public.recipes; previous public.recipe_versions; target_id uuid; new_version integer; sources jsonb; answer jsonb; tags text[];
  recipe_description text; recipe_background text;
begin
  if not public.cookbook_can_access(p_household,true) then raise insufficient_privilege; end if;
  actor:=public.actor_context(true);
  if request_key is null or length(request_key) not between 8 and 200 then raise exception 'An idempotency key is required' using errcode='22023'; end if;
  if jsonb_typeof(p_input)<>'object' or p_input-array['recipeId','expectedVersion','idempotencyKey','title','description','background','body','tags','sources']<>'{}'::jsonb
    or jsonb_typeof(p_input->'title') is distinct from 'string' or length(btrim(p_input->>'title')) not between 1 and 200
    or jsonb_typeof(p_input->'body') is distinct from 'string' or length(p_input->>'body') not between 1 and 60000
    or (p_input?'description' and (jsonb_typeof(p_input->'description') is distinct from 'string' or length(btrim(p_input->>'description'))>280))
    or (p_input?'background' and (jsonb_typeof(p_input->'background') is distinct from 'string' or length(p_input->>'background')>10000))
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
    recipe_description:=case when p_input?'description' then btrim(p_input->>'description') else previous.description end;
    recipe_background:=case when p_input?'background' then p_input->>'background' else previous.background end;
    new_version:=recipe.current_version+1;
    update public.recipes set current_version=new_version,updated_at=now() where id=target_id;
  else
    target_id:=gen_random_uuid(); new_version:=1;
    recipe_description:=coalesce(btrim(p_input->>'description'),''); recipe_background:=coalesce(p_input->>'background','');
    insert into public.recipes(id,household_id,current_version) values(target_id,p_household,new_version);
  end if;
  -- Validate the resolved background, including a value preserved by an older
  -- client. Removing a still-cited source must never leave broken references.
  perform public.cookbook_check_citations(recipe_background,sources);
  if length(sources::text)>1000000 then raise exception 'Keep source text under 1 MB' using errcode='22023'; end if;
  insert into public.recipe_versions(recipe_id,household_id,version,title,description,background,body,tags,sources,author_id,author_name)
    values(target_id,p_household,new_version,btrim(p_input->>'title'),recipe_description,recipe_background,p_input->>'body',tags,sources,auth.uid(),actor->>'name');
  answer:=jsonb_build_object('id',target_id,'version',new_version);
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'save_recipe',fingerprint,answer);
  return answer;
end;
$$;

create or replace function public.cookbook_search(p_household uuid,p_input jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; skip integer:=coalesce((p_input->>'cursor')::integer,0); query text:=lower(btrim(coalesce(p_input->>'query',''))); tag text:=lower(btrim(coalesce(p_input->>'tag','')));
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or length(query)>200 or length(tag)>40 then raise exception 'Invalid search' using errcode='22023'; end if;
  select coalesce(jsonb_agg(item order by updated_at desc,id),'[]') into rows from (
    select r.id,r.updated_at,jsonb_build_object('id',r.id,'title',v.title,'description',v.description,'tags',v.tags,'version',r.current_version,'updatedAt',r.updated_at,
      'provenance',public.cookbook_provenance_json(r.id),
      'sourceNames',(select coalesce(jsonb_agg(s->>'name'),'[]') from jsonb_array_elements(v.sources) s),
      'noteCount',(select count(*) from public.cooking_notes n where n.recipe_id=r.id)) item
    from public.recipes r join public.recipe_versions v on v.recipe_id=r.id and v.version=r.current_version
    where r.household_id=p_household and (query='' or position(query in lower(v.title||' '||v.description||' '||v.background||' '||v.body||' '||array_to_string(v.tags,' ')||' '||v.sources::text))>0
      or exists(select 1 from public.cooking_notes n where n.recipe_id=r.id and position(query in lower(n.body||' '||n.sources::text))>0))
      and (tag='' or tag=any(v.tags)) order by r.updated_at desc,r.id offset skip limit 31
  ) found;
  return jsonb_build_object('recipes',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
end;
$$;

create or replace function public.cookbook_get_recipe(p_household uuid,p_input jsonb,p_all_source_text boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipe public.recipes; snapshot public.recipe_versions; notes jsonb; skip integer:=coalesce((p_input->>'notesCursor')::integer,0); ids jsonb:=coalesce(p_input->'sourceIds','[]');
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or jsonb_typeof(ids)<>'array' or jsonb_array_length(ids)>20 then raise exception 'Invalid recipe request' using errcode='22023'; end if;
  select * into recipe from public.recipes where id=(p_input->>'recipeId')::uuid and household_id=p_household;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  select * into snapshot from public.recipe_versions where recipe_id=recipe.id and version=coalesce((p_input->>'version')::integer,recipe.current_version);
  if not found then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
  if exists(select 1 from jsonb_array_elements_text(ids) requested(source_id) where
    not exists(select 1 from jsonb_array_elements(snapshot.sources) s where s->>'id'=requested.source_id)
    and not exists(select 1 from public.cooking_notes n cross join lateral jsonb_array_elements(n.sources) s where n.recipe_id=recipe.id and s->>'id'=requested.source_id)
  ) then raise exception 'Unknown source ID for this recipe and its journal' using errcode='22023'; end if;
  select coalesce(jsonb_agg(public.cookbook_note_json(n,ids,p_all_source_text) order by n.cooked_on desc nulls last,n.created_at desc,n.id),'[]') into notes
    from (select * from public.cooking_notes where recipe_id=recipe.id order by cooked_on desc nulls last,created_at desc,id offset skip limit 31) n;
  return jsonb_build_object('recipe',public.cookbook_version_json(snapshot,ids,p_all_source_text),'currentVersion',recipe.current_version,
    'provenance',public.cookbook_provenance_json(recipe.id),
    'notes',case when jsonb_array_length(notes)>30 then notes-30 else notes end,'nextNotesCursor',case when jsonb_array_length(notes)>30 then skip+30 else null end);
end;
$$;

create function public.cookbook_get_note(p_household uuid,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare note public.cooking_notes;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  select * into note from public.cooking_notes where id=(p_input->>'noteId')::uuid
    and recipe_id=(p_input->>'recipeId')::uuid and household_id=p_household;
  if not found then raise exception 'note_not_found' using errcode='P0002'; end if;
  return public.cookbook_note_json(note,'[]',true);
end;
$$;
revoke all on function public.cookbook_get_note(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cookbook_get_note(uuid,jsonb) to authenticated;

create or replace function public.cookbook_export(p_household uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipes jsonb;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'currentVersion',r.current_version,'provenance',public.cookbook_provenance_json(r.id),
    'versions',(select jsonb_agg(public.cookbook_version_json(v,'[]',true) order by version) from public.recipe_versions v where v.recipe_id=r.id),
    'notes',(select coalesce(jsonb_agg(public.cookbook_note_json(n,'[]',true) order by cooked_on desc nulls last,created_at desc,id),'[]') from public.cooking_notes n where n.recipe_id=r.id)
  ) order by r.id),'[]') into recipes from public.recipes r where r.household_id=p_household;
  return jsonb_build_object('schemaVersion',1,'exportedAt',now(),'householdId',p_household,'recipes',recipes);
end;
$$;
