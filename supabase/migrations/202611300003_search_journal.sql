create or replace function public.cookbook_search(p_household uuid,p_input jsonb default '{}')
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
    where r.household_id=p_household and (query='' or position(query in lower(v.title||' '||v.body||' '||array_to_string(v.tags,' ')||' '||v.sources::text))>0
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
  select coalesce(jsonb_agg(public.cookbook_note_json(n,ids,p_all_source_text) order by n.created_at desc,n.id),'[]') into notes
    from (select * from public.cooking_notes where recipe_id=recipe.id order by created_at desc,id offset skip limit 31) n;
  return jsonb_build_object('recipe',public.cookbook_version_json(snapshot,ids,p_all_source_text),'currentVersion',recipe.current_version,
    'notes',case when jsonb_array_length(notes)>30 then notes-30 else notes end,'nextNotesCursor',case when jsonb_array_length(notes)>30 then skip+30 else null end);
end;
$$;
