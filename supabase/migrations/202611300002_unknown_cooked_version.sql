-- Unknown cooking history stays unknown. Sources still snapshot the current
-- recipe when no historical recipe version was supplied.
alter table public.cooking_notes alter column recipe_version drop not null;
create or replace function public.cookbook_add_note(p_household uuid,p_input jsonb)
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
    values(recipe.id,p_household,(p_input->>'recipeVersion')::integer,btrim(p_input->>'body'),(p_input->>'cookedOn')::date,sources,auth.uid(),actor->>'name') returning * into note;
  answer:=public.cookbook_note_json(note);
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'add_note',fingerprint,answer);
  return answer;
end;
$$;
