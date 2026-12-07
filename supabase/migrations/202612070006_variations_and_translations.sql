-- Variations retain ordinary recipe IDs and immutable cooking revisions. Groups
-- are created only when a recipe is first forked; existing records stay intact.
create extension if not exists unaccent with schema extensions;
alter table public.recipe_versions add column original_language text
  check(original_language in ('en','es','pt-BR'));
create table public.recipe_families (
  id uuid primary key default gen_random_uuid(), household_id uuid not null,
  default_recipe_id uuid not null, created_at timestamptz not null default now(),
  created_by uuid not null, unique(id,household_id),
  foreign key(default_recipe_id,household_id) references public.recipes(id,household_id) on delete cascade
);
alter table public.recipes
  add column family_id uuid,
  add column variation_name text check(length(btrim(variation_name)) between 1 and 120),
  add column derived_from_recipe_id uuid,
  add column derived_from_version integer,
  add constraint recipe_family_household foreign key(family_id,household_id)
    references public.recipe_families(id,household_id) on delete set null (family_id),
  add constraint recipe_ancestry_version foreign key(derived_from_recipe_id,derived_from_version)
    references public.recipe_versions(recipe_id,version) on delete set null,
  add constraint recipe_ancestry_household foreign key(derived_from_recipe_id,household_id)
    references public.recipes(id,household_id),
  add constraint recipe_ancestry_pair check((derived_from_recipe_id is null)=(derived_from_version is null)),
  add constraint recipe_variation_label check(family_id is null or variation_name is not null);
create unique index family_variation_names on public.recipes(family_id,lower(btrim(variation_name))) where family_id is not null;
create index recipes_family on public.recipes(family_id);
create table public.recipe_translations (
  recipe_id uuid not null, household_id uuid not null, recipe_version integer not null,
  locale text not null check(locale in ('en','es','pt-BR')),
  translation_revision integer not null check(translation_revision>0),
  variation_name text check(length(variation_name) between 1 and 120),
  title text not null check(length(btrim(title)) between 1 and 200),
  description text not null check(length(description)<=280),
  background text not null check(length(background)<=10000),
  body text not null check(length(body) between 1 and 60000),
  author_id uuid not null, author_name text not null, created_at timestamptz not null default now(),
  primary key(recipe_id,recipe_version,locale,translation_revision),
  foreign key(recipe_id,household_id) references public.recipes(id,household_id),
  foreign key(recipe_id,recipe_version) references public.recipe_versions(recipe_id,version)
);
alter table public.recipe_families enable row level security;
alter table public.recipe_translations enable row level security;
create policy family_read on public.recipe_families for select to authenticated using(public.cookbook_can_access(household_id));
create policy translation_read on public.recipe_translations for select to authenticated using(public.cookbook_can_access(household_id));
revoke all on public.recipe_families,public.recipe_translations from public,anon,authenticated;
grant select on public.recipe_families,public.recipe_translations to authenticated;
grant all on public.recipe_families,public.recipe_translations to service_role;

create function public.cookbook_fold(p_text text) returns text
language sql stable set search_path='' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary,coalesce(p_text,'')));
$$;
create function public.cookbook_fork_note_plain(p_text text,p_origin uuid) returns text
language sql immutable set search_path='' as $$
  select regexp_replace(p_text,'(\]\([[:space:]]*<?)(#note-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:-source-[a-z][a-z0-9-]*)?)(?=>|[[:space:]]|\))',
    '\1/recipes/'||p_origin::text||'\2','g');
$$;
-- Code spans use matching backtick-run lengths; unmatched delimiters remain
-- ordinary text. This helper receives only text outside fenced code blocks.
create function public.cookbook_fork_note_inline(p_text text,p_origin uuid) returns text
language plpgsql immutable set search_path='' as $$
declare remaining text:=p_text; answer text:=''; opening integer; marker text; closing integer; candidate integer; run text; slash_count integer; index_before integer; paragraph_end integer;
begin
  while length(remaining)>0 loop
    opening:=strpos(remaining,'`');
    if opening=0 then return answer||public.cookbook_fork_note_plain(remaining,p_origin); end if;
    marker:=substring(substring(remaining from opening) from '^`+');
    slash_count:=0; index_before:=opening-1;
    while index_before>0 and substring(remaining from index_before for 1)=E'\\' loop slash_count:=slash_count+1; index_before:=index_before-1; end loop;
    if slash_count%2=1 then
      answer:=answer||public.cookbook_fork_note_plain(substring(remaining for opening),p_origin);
      remaining:=substring(remaining from opening+1); continue;
    end if;
    closing:=opening+length(marker);
    paragraph_end:=regexp_instr(remaining,E'\n[ \t\r]*\n',opening);
    loop
      candidate:=strpos(substring(remaining from closing),'`');
      if candidate=0 then closing:=0; exit; end if;
      closing:=closing+candidate-1;
      if paragraph_end>0 and closing>=paragraph_end then closing:=0; exit; end if;
      run:=substring(substring(remaining from closing) from '^`+');
      exit when length(run)=length(marker);
      closing:=closing+length(run);
    end loop;
    if closing=0 then
      answer:=answer||public.cookbook_fork_note_plain(substring(remaining for opening+length(marker)-1),p_origin);
      remaining:=substring(remaining from opening+length(marker));
    else
      answer:=answer||public.cookbook_fork_note_plain(substring(remaining for opening-1),p_origin)
        ||substring(remaining from opening for closing+length(marker)-opening);
      remaining:=substring(remaining from closing+length(marker));
    end if;
  end loop;
  return answer;
end;
$$;
create function public.cookbook_fork_note_links(p_text text,p_origin uuid) returns text
language plpgsql immutable set search_path='' as $$
declare lines text[]:=string_to_array(p_text,E'\n'); line text; piece text; marker text[]; fence text; answer text:=''; prose text:=''; i integer;
begin
  if p_text is null or strpos(p_text,'#note-')=0 then return p_text; end if;
  for i in 1..cardinality(lines) loop
    line:=lines[i]; piece:=line||case when i<cardinality(lines) then E'\n' else '' end;
    marker:=regexp_match(line,'^(?:[ ]{0,3}>[ \t]?)*[ ]{0,3}(`{3,}|~{3,})(.*)$');
    if fence is not null then
      answer:=answer||piece;
      if marker is not null and left(marker[1],1)=left(fence,1) and length(marker[1])>=length(fence) and marker[2]~'^[[:space:]]*$' then fence:=null; end if;
    elsif marker is not null and (left(marker[1],1)='~' or strpos(marker[2],'`')=0) then
      answer:=answer||public.cookbook_fork_note_inline(prose,p_origin)||piece;
      prose:=''; fence:=marker[1];
    else prose:=prose||piece; end if;
  end loop;
  return answer||public.cookbook_fork_note_inline(prose,p_origin);
end;
$$;
create function public.cookbook_family_json(p_family uuid,p_locale text default null) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',f.id,'defaultRecipeId',f.default_recipe_id,'variations',
    (select jsonb_agg(jsonb_build_object('id',r.id,'name',r.variation_name,'currentVersion',r.current_version,'translatedName',
      (select t.variation_name from public.recipe_translations t where t.recipe_id=r.id and t.recipe_version=r.current_version and t.locale=p_locale order by t.translation_revision desc limit 1))
      order by r.id<>f.default_recipe_id,lower(r.variation_name),r.id)
     from public.recipes r where r.family_id=f.id and r.household_id=f.household_id))
  from public.recipe_families f where f.id=p_family;
$$;
create or replace function public.cookbook_version_json(v public.recipe_versions,p_ids jsonb default '[]',p_all boolean default false)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',v.recipe_id,'version',v.version,'title',v.title,'description',v.description,'background',v.background,'body',v.body,'tags',v.tags,
    'sources',public.cookbook_sources_json(v.sources,p_ids,p_all),'createdAt',v.created_at,'authorId',v.author_id,'authorName',v.author_name,'originalLanguage',v.original_language);
$$;
create function public.cookbook_translation_json(t public.recipe_translations) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('recipeId',t.recipe_id,'recipeVersion',t.recipe_version,'locale',t.locale,'translationRevision',t.translation_revision,
    'title',t.title,'description',t.description,'background',t.background,'body',t.body,'variationName',t.variation_name,'createdAt',t.created_at,'authorId',t.author_id,'authorName',t.author_name);
$$;

-- Internal write helper. The public wrapper owns scope, locks and the single
-- idempotency receipt for the whole transaction; no caller can invoke this helper.
create function public.cookbook_apply_recipe(p_household uuid,p_input jsonb,p_fork public.recipe_versions default null)
returns jsonb language plpgsql set search_path='' as $$
declare actor jsonb:=public.actor_context(true); recipe public.recipes; previous public.recipe_versions:=p_fork;
  target_id uuid; new_version integer; sources jsonb; tags text[]; description text; background text; original_language text; recipe_body text;
begin
  if jsonb_typeof(p_input) is distinct from 'object' or p_input-array['recipeId','expectedVersion','title','description','background','body','tags','sources','originalLanguage','variationName']<>'{}'::jsonb
    or jsonb_typeof(p_input->'title') is distinct from 'string' or length(btrim(p_input->>'title')) not between 1 and 200
    or jsonb_typeof(p_input->'body') is distinct from 'string' or length(p_input->>'body') not between 1 and 60000
    or (p_input?'description' and (jsonb_typeof(p_input->'description') is distinct from 'string' or length(btrim(p_input->>'description'))>280))
    or (p_input?'background' and (jsonb_typeof(p_input->'background') is distinct from 'string' or length(p_input->>'background')>10000))
    or (p_input?'originalLanguage' and (jsonb_typeof(p_input->'originalLanguage') is distinct from 'string' or p_input->>'originalLanguage' not in ('en','es','pt-BR')))
    or (p_input?'variationName' and (jsonb_typeof(p_input->'variationName') is distinct from 'string' or length(btrim(p_input->>'variationName')) not between 1 and 120))
    or jsonb_typeof(p_input->'tags') is distinct from 'array' or jsonb_array_length(p_input->'tags')>20
    then raise exception 'Invalid recipe fields' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(p_input->'tags') t where jsonb_typeof(t)<>'string' or length(btrim(t#>>'{}')) not between 1 and 40) then raise exception 'Invalid tags' using errcode='22023'; end if;
  select coalesce(array_agg(distinct lower(btrim(value))),'{}') into tags from jsonb_array_elements_text(p_input->'tags');
  sources:=p_input->'sources'; perform public.cookbook_check_sources(sources);
  if (p_input?'recipeId')<>(p_input?'expectedVersion') then raise exception 'Edits require recipeId and expectedVersion' using errcode='22023'; end if;
  if p_input?'recipeId' then
    target_id:=(p_input->>'recipeId')::uuid;
    select * into recipe from public.recipes where id=target_id and household_id=p_household for update;
    if not found then raise exception 'not_found' using errcode='P0002'; end if;
    if jsonb_typeof(p_input->'expectedVersion') is distinct from 'number' or (p_input->>'expectedVersion')::integer is distinct from recipe.current_version then raise exception 'version_conflict' using errcode='40001'; end if;
    select * into previous from public.recipe_versions where recipe_id=recipe.id and version=recipe.current_version;
    if p_input?'variationName' then
      if recipe.family_id is null then raise exception 'Only grouped recipes have variation names' using errcode='22023'; end if;
      if exists(select 1 from public.recipes where family_id=recipe.family_id and id<>recipe.id and lower(variation_name)=lower(btrim(p_input->>'variationName'))) then raise exception 'variation_conflict' using errcode='23505'; end if;
    end if;
    new_version:=recipe.current_version+1;
  else target_id:=gen_random_uuid(); new_version:=1; end if;
  if previous.recipe_id is not null then
    select coalesce(jsonb_agg(case when not (s.value?'text') and old.value?'text' then s.value||jsonb_build_object('text',old.value->'text') else s.value end order by s.ordinality),'[]') into sources
      from jsonb_array_elements(sources) with ordinality s
      left join lateral (select value from jsonb_array_elements(previous.sources) where value->>'id'=s.value->>'id') old on true;
  end if;
  description:=case when p_input?'description' then btrim(p_input->>'description') else coalesce(previous.description,'') end;
  background:=case when p_input?'background' then p_input->>'background' else coalesce(previous.background,'') end;
  original_language:=case when p_input?'originalLanguage' then p_input->>'originalLanguage' else previous.original_language end;
  recipe_body:=p_input->>'body';
  if p_fork.recipe_id is not null then
    recipe_body:=public.cookbook_fork_note_links(recipe_body,p_fork.recipe_id);
    background:=public.cookbook_fork_note_links(background,p_fork.recipe_id);
  end if;
  if length(recipe_body)>60000 or length(background)>10000 or length(sources::text)>1000000 then raise exception 'Recipe content is too large' using errcode='22023'; end if;
  perform public.cookbook_check_citations(recipe_body,sources); perform public.cookbook_check_citations(background,sources);
  if recipe.id is null then
    insert into public.recipes(id,household_id,current_version) values(target_id,p_household,new_version);
  else
    update public.recipes set current_version=new_version,updated_at=now(),variation_name=case when p_input?'variationName' then btrim(p_input->>'variationName') else variation_name end where id=target_id;
  end if;
  insert into public.recipe_versions(recipe_id,household_id,version,title,description,background,body,tags,sources,original_language,author_id,author_name)
    values(target_id,p_household,new_version,btrim(p_input->>'title'),description,background,recipe_body,tags,sources,original_language,auth.uid(),actor->>'name');
  return jsonb_build_object('id',target_id,'version',new_version);
end;
$$;

create or replace function public.cookbook_save_recipe(p_household uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare request_key text:=p_input->>'idempotencyKey'; fingerprint text; receipt public.write_receipts; recipe public.recipes;
  source_recipe public.recipes; baseline public.recipe_versions; family uuid; answer jsonb; updates jsonb:='[]'; item jsonb;
  submitted uuid[]; confirmed uuid[]; extras jsonb:=coalesce(p_input->'additionalUpdates','[]'); content jsonb;
begin
  if not public.cookbook_can_access(p_household,true) then raise insufficient_privilege; end if;
  if jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'idempotencyKey') is distinct from 'string'
    or length(request_key) not between 8 and 200 or length(p_input::text)>1000000 then raise exception 'Invalid recipe request' using errcode='22023'; end if;
  fingerprint:=encode(extensions.digest(p_input::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_household::text||auth.uid()::text||request_key,0));
  select * into receipt from public.write_receipts where household_id=p_household and user_id=auth.uid() and idempotency_key=request_key;
  -- Replay before new grouping/scope rules so earlier successful retries survive.
  if found then
    if receipt.operation<>'save_recipe' or receipt.fingerprint<>fingerprint then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return receipt.response;
  end if;
  if p_input-array['recipeId','expectedVersion','idempotencyKey','title','description','background','body','tags','sources','originalLanguage','variationName','variationOf','confirmedScope','additionalUpdates']<>'{}'::jsonb
    or jsonb_typeof(extras) is distinct from 'array' or jsonb_array_length(extras)>19
    then raise exception 'Invalid recipe fields' using errcode='22023'; end if;
  -- A small household serializes recipe-group changes, avoiding races during the
  -- first fork and ordering multi-recipe edits before any row is changed.
  perform pg_advisory_xact_lock(hashtextextended('cookbook_recipe_write:'||p_household::text,0));
  content:=p_input-array['idempotencyKey','variationOf','confirmedScope','additionalUpdates'];
  if p_input?'recipeId' then
    if p_input?'variationOf' then raise exception 'Edits cannot create variations' using errcode='22023'; end if;
    select * into recipe from public.recipes where id=(p_input->>'recipeId')::uuid and household_id=p_household for update;
    if not found then raise exception 'not_found' using errcode='P0002'; end if;
    if recipe.family_id is not null and not (p_input?'confirmedScope') then raise exception 'scope_required' using errcode='40001'; end if;
    if recipe.family_id is null and jsonb_array_length(extras)>0 then raise exception 'scope_mismatch' using errcode='22023'; end if;
    if exists(select 1 from jsonb_array_elements(extras) e where jsonb_typeof(e) is distinct from 'object' or not(e?'recipeId') or not(e?'expectedVersion')) then raise exception 'Invalid additional updates' using errcode='22023'; end if;
    select array_agg(id order by id) into submitted from (
      select recipe.id id union all select (e->>'recipeId')::uuid from jsonb_array_elements(extras) e
    ) ids;
    if cardinality(submitted)<>(select count(distinct id) from unnest(submitted) id) then raise exception 'scope_mismatch' using errcode='22023'; end if;
    if p_input?'confirmedScope' then
      if jsonb_typeof(p_input->'confirmedScope') is distinct from 'object' or (p_input->'confirmedScope')-'recipeIds'<>'{}'::jsonb
        or jsonb_typeof(p_input#>'{confirmedScope,recipeIds}') is distinct from 'array' or jsonb_array_length(p_input#>'{confirmedScope,recipeIds}') not between 1 and 20
        then raise exception 'scope_mismatch' using errcode='22023'; end if;
      select array_agg(value::uuid order by value::uuid) into confirmed from jsonb_array_elements_text(p_input#>'{confirmedScope,recipeIds}');
      if confirmed is distinct from submitted then raise exception 'scope_mismatch' using errcode='22023'; end if;
    elsif jsonb_array_length(extras)>0 then raise exception 'scope_required' using errcode='40001'; end if;
    if exists(select 1 from unnest(submitted) target where not exists(select 1 from public.recipes r where r.id=target and r.household_id=p_household and r.family_id is not distinct from recipe.family_id)) then raise exception 'scope_mismatch' using errcode='22023'; end if;
    perform 1 from public.recipes where id=any(submitted) order by id for update;
    answer:=public.cookbook_apply_recipe(p_household,content);
    updates:=jsonb_build_array(answer);
    for item in select value from jsonb_array_elements(extras) loop
      updates:=updates||jsonb_build_array(public.cookbook_apply_recipe(p_household,item));
    end loop;
    if jsonb_array_length(extras)>0 then answer:=answer||jsonb_build_object('updates',updates); end if;
  else
    if p_input?'expectedVersion' or p_input?'confirmedScope' or p_input?'additionalUpdates' then raise exception 'New recipes do not accept edit scope' using errcode='22023'; end if;
    if (p_input?'variationOf')<>(p_input?'variationName') then raise exception 'New variations require a name and source revision' using errcode='22023'; end if;
    if p_input?'variationOf' then
      if jsonb_typeof(p_input->'variationOf') is distinct from 'object' or (p_input->'variationOf')-array['recipeId','version']<>'{}'::jsonb
        or jsonb_typeof(p_input#>'{variationOf,recipeId}') is distinct from 'string' or jsonb_typeof(p_input#>'{variationOf,version}') is distinct from 'number'
        then raise exception 'Invalid variation source' using errcode='22023'; end if;
      select * into source_recipe from public.recipes where id=(p_input#>>'{variationOf,recipeId}')::uuid and household_id=p_household for update;
      if not found then raise exception 'not_found' using errcode='P0002'; end if;
      select * into baseline from public.recipe_versions where recipe_id=source_recipe.id and version=(p_input#>>'{variationOf,version}')::integer;
      if not found then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
      family:=source_recipe.family_id;
      if family is null then
        insert into public.recipe_families(household_id,default_recipe_id,created_by) values(p_household,source_recipe.id,auth.uid()) returning id into family;
        update public.recipes set family_id=family,variation_name='Original' where id=source_recipe.id;
      end if;
      if exists(select 1 from public.recipes where family_id=family and lower(variation_name)=lower(btrim(p_input->>'variationName'))) then raise exception 'variation_conflict' using errcode='23505'; end if;
      answer:=public.cookbook_apply_recipe(p_household,content,baseline);
      update public.recipes set family_id=family,variation_name=btrim(p_input->>'variationName'),derived_from_recipe_id=baseline.recipe_id,derived_from_version=baseline.version where id=(answer->>'id')::uuid;
    else answer:=public.cookbook_apply_recipe(p_household,content); end if;
  end if;
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'save_recipe',fingerprint,answer);
  return answer;
end;
$$;

create function public.cookbook_save_translation(p_household uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb; request_key text:=p_input->>'idempotencyKey'; fingerprint text; receipt public.write_receipts;
  snapshot public.recipe_versions; target uuid; latest integer; answer jsonb; original_refs text[]; translated_refs text[]; translated_name text;
begin
  if not public.cookbook_can_access(p_household,true) then raise insufficient_privilege; end if;
  actor:=public.actor_context(true);
  if jsonb_typeof(p_input) is distinct from 'object' or p_input-array['recipeId','recipeVersion','locale','expectedTranslationRevision','title','description','background','body','variationName','idempotencyKey']<>'{}'::jsonb
    or jsonb_typeof(p_input->'idempotencyKey') is distinct from 'string' or length(request_key) not between 8 and 200
    or jsonb_typeof(p_input->'locale') is distinct from 'string' or p_input->>'locale' not in ('en','es','pt-BR')
    or jsonb_typeof(p_input->'recipeVersion') is distinct from 'number' or (p_input->>'recipeVersion')::integer<1
    or jsonb_typeof(p_input->'expectedTranslationRevision') is distinct from 'number' or (p_input->>'expectedTranslationRevision')::integer<0
    or jsonb_typeof(p_input->'title') is distinct from 'string' or length(btrim(p_input->>'title')) not between 1 and 200
    or jsonb_typeof(p_input->'description') is distinct from 'string' or length(btrim(p_input->>'description'))>280
    or jsonb_typeof(p_input->'background') is distinct from 'string' or length(p_input->>'background')>10000
    or jsonb_typeof(p_input->'body') is distinct from 'string' or length(p_input->>'body') not between 1 and 60000
    or (p_input?'variationName' and (jsonb_typeof(p_input->'variationName') is distinct from 'string' or length(btrim(p_input->>'variationName'))>120))
    or length(p_input::text)>1000000 then raise exception 'Invalid translation fields' using errcode='22023'; end if;
  fingerprint:=encode(extensions.digest(p_input::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_household::text||auth.uid()::text||request_key,0));
  select * into receipt from public.write_receipts where household_id=p_household and user_id=auth.uid() and idempotency_key=request_key;
  if found then
    if receipt.operation<>'save_translation' or receipt.fingerprint<>fingerprint then raise exception 'idempotency_conflict' using errcode='23505'; end if;
    return receipt.response;
  end if;
  target:=(p_input->>'recipeId')::uuid;
  perform 1 from public.recipes where id=target and household_id=p_household for share;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  select * into snapshot from public.recipe_versions where recipe_id=target and version=(p_input->>'recipeVersion')::integer;
  if not found then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
  if snapshot.original_language=p_input->>'locale' then raise exception 'Translate into a different language than the original' using errcode='22023'; end if;
  perform public.cookbook_check_citations(p_input->>'body',snapshot.sources); perform public.cookbook_check_citations(p_input->>'background',snapshot.sources);
  select coalesce(array_agg(distinct m[1] order by m[1]),'{}') into original_refs from regexp_matches(snapshot.body||E'\n'||snapshot.background,'\[[^]]+\]\[([^]]+)\]','g') m;
  select coalesce(array_agg(distinct m[1] order by m[1]),'{}') into translated_refs from regexp_matches((p_input->>'body')||E'\n'||(p_input->>'background'),'\[[^]]+\]\[([^]]+)\]','g') m;
  if original_refs<>translated_refs then raise exception 'Translations must preserve source reference IDs' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('translation:'||target::text||':'||snapshot.version::text||':'||(p_input->>'locale'),0));
  select coalesce(max(translation_revision),0) into latest from public.recipe_translations where recipe_id=target and recipe_version=snapshot.version and locale=p_input->>'locale';
  if latest<>(p_input->>'expectedTranslationRevision')::integer then raise exception 'translation_conflict' using errcode='40001'; end if;
  if p_input?'variationName' then translated_name:=nullif(btrim(p_input->>'variationName'),'');
  else select variation_name into translated_name from public.recipe_translations where recipe_id=target and recipe_version=snapshot.version and locale=p_input->>'locale' and translation_revision=latest; end if;
  insert into public.recipe_translations(recipe_id,household_id,recipe_version,locale,translation_revision,variation_name,title,description,background,body,author_id,author_name)
    values(target,p_household,snapshot.version,p_input->>'locale',latest+1,translated_name,btrim(p_input->>'title'),btrim(p_input->>'description'),p_input->>'background',p_input->>'body',auth.uid(),actor->>'name');
  answer:=jsonb_build_object('recipeId',target,'recipeVersion',snapshot.version,'locale',p_input->>'locale','translationRevision',latest+1);
  insert into public.write_receipts(household_id,user_id,idempotency_key,operation,fingerprint,response) values(p_household,auth.uid(),request_key,'save_translation',fingerprint,answer);
  return answer;
end;
$$;

revoke all on function public.cookbook_fold(text),public.cookbook_fork_note_plain(text,uuid),public.cookbook_fork_note_inline(text,uuid),public.cookbook_fork_note_links(text,uuid),public.cookbook_family_json(uuid,text),
  public.cookbook_translation_json(public.recipe_translations),public.cookbook_apply_recipe(uuid,jsonb,public.recipe_versions),
  public.cookbook_save_translation(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.cookbook_save_translation(uuid,jsonb) to authenticated;

create function public.cookbook_translation_state(p_recipe uuid,p_version integer,p_locale text default null,p_revision integer default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare original text; translated public.recipe_translations; heads jsonb; status text;
begin
  if (p_locale is not null and p_locale not in ('en','es','pt-BR')) or (p_revision is not null and (p_revision<1 or p_locale is null)) then raise exception 'Invalid translation request' using errcode='22023'; end if;
  select original_language into original from public.recipe_versions where recipe_id=p_recipe and version=p_version;
  select coalesce(jsonb_agg(jsonb_build_object('locale',locale,'recipeVersion',recipe_version,'translationRevision',translation_revision) order by locale),'[]') into heads
    from (select distinct on(locale) locale,recipe_version,translation_revision from public.recipe_translations where recipe_id=p_recipe and recipe_version=p_version order by locale,translation_revision desc) t;
  if p_locale is null or p_locale=original then
    if p_revision is not null then raise exception 'A translation revision requires a translated language' using errcode='22023'; end if;
    status:='original';
  else
    select * into translated from public.recipe_translations where recipe_id=p_recipe and recipe_version=p_version and locale=p_locale
      and (p_revision is null or translation_revision=p_revision) order by translation_revision desc limit 1;
    if found then status:='available';
    elsif p_revision is not null then raise exception 'Translation revision not_found' using errcode='P0002';
    elsif exists(select 1 from public.recipe_translations where recipe_id=p_recipe and recipe_version<p_version and locale=p_locale) then status:='stale';
    else status:='missing'; end if;
  end if;
  return jsonb_build_object('translation',case when translated.recipe_id is not null then public.cookbook_translation_json(translated) else null end,
    'translationStatus',status,'availableTranslations',heads);
end;
$$;

create or replace function public.cookbook_get_recipe(p_household uuid,p_input jsonb,p_all_source_text boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipe public.recipes; snapshot public.recipe_versions; notes jsonb; skip integer:=coalesce((p_input->>'notesCursor')::integer,0); ids jsonb:=coalesce(p_input->'sourceIds','[]');
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>20 then raise exception 'Invalid recipe request' using errcode='22023'; end if;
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
    'provenance',public.cookbook_provenance_json(recipe.id),'family',public.cookbook_family_json(recipe.family_id,p_input->>'locale'),'variationName',recipe.variation_name,
    'derivedFrom',case when recipe.derived_from_recipe_id is null then null else jsonb_build_object('recipeId',recipe.derived_from_recipe_id,'version',recipe.derived_from_version) end,
    'notes',case when jsonb_array_length(notes)>30 then notes-30 else notes end,'nextNotesCursor',case when jsonb_array_length(notes)>30 then skip+30 else null end)
    ||public.cookbook_translation_state(recipe.id,snapshot.version,p_input->>'locale',(p_input->>'translationRevision')::integer);
end;
$$;

create function public.cookbook_summary_json(p_recipe uuid,p_locale text default null) returns jsonb
language plpgsql stable set search_path='' as $$
declare recipe public.recipes; snapshot public.recipe_versions; presentation jsonb; translated jsonb;
begin
  select * into recipe from public.recipes where id=p_recipe;
  select * into snapshot from public.recipe_versions where recipe_id=recipe.id and version=recipe.current_version;
  presentation:=public.cookbook_translation_state(recipe.id,snapshot.version,p_locale);
  translated:=presentation->'translation';
  return jsonb_build_object('id',recipe.id,'title',snapshot.title,'description',snapshot.description,'tags',snapshot.tags,'version',recipe.current_version,'updatedAt',recipe.updated_at,
    'provenance',public.cookbook_provenance_json(recipe.id),'family',public.cookbook_family_json(recipe.family_id,p_locale),'variationName',recipe.variation_name,
    'translationStatus',presentation->'translationStatus','translation',case when jsonb_typeof(translated)='object' then jsonb_build_object('locale',translated->'locale','recipeVersion',translated->'recipeVersion','translationRevision',translated->'translationRevision','title',translated->'title','description',translated->'description','variationName',translated->'variationName') else null end,
    'sourceNames',(select coalesce(jsonb_agg(s->>'name'),'[]') from jsonb_array_elements(snapshot.sources) s),
    'noteCount',(select count(*) from public.cooking_notes n where n.recipe_id=recipe.id));
end;
$$;

create or replace function public.cookbook_search(p_household uuid,p_input jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; skip integer:=coalesce((p_input->>'cursor')::integer,0); query text:=public.cookbook_fold(btrim(coalesce(p_input->>'query','')));
  tag text:=public.cookbook_fold(btrim(coalesce(p_input->>'tag',''))); grouped boolean:=coalesce((p_input->>'groupByDish')::boolean,false); requested_locale text:=p_input->>'locale';
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 or length(query)>200 or length(tag)>40 or (requested_locale is not null and requested_locale not in ('en','es','pt-BR'))
    or (p_input?'groupByDish' and jsonb_typeof(p_input->'groupByDish') is distinct from 'boolean') then raise exception 'Invalid search' using errcode='22023'; end if;
  with matches as (
    select r.id,r.family_id,r.variation_name,r.current_version,r.updated_at,
      (select t.variation_name from public.recipe_translations t where t.recipe_id=r.id and t.recipe_version=r.current_version and t.locale=requested_locale order by t.translation_revision desc limit 1) translated_name,
      case when grouped then coalesce(f.default_recipe_id,r.id) else r.id end representative
    from public.recipes r join public.recipe_versions v on v.recipe_id=r.id and v.version=r.current_version
      left join public.recipe_families f on f.id=r.family_id and f.household_id=r.household_id
    where r.household_id=p_household
      and (tag='' or exists(select 1 from unnest(v.tags) t where public.cookbook_fold(t)=tag))
      and (query='' or position(query in public.cookbook_fold(v.title||' '||v.description||' '||v.background||' '||v.body||' '||array_to_string(v.tags,' ')||' '||v.sources::text||' '||coalesce(r.variation_name,'')))>0
        or exists(select 1 from public.cooking_notes n where n.recipe_id=r.id and position(query in public.cookbook_fold(n.body||' '||n.sources::text))>0)
        or exists(select 1 from (
          select distinct on(t.locale) t.title,t.description,t.background,t.body,t.variation_name from public.recipe_translations t
          where t.recipe_id=r.id and t.recipe_version=r.current_version order by t.locale,t.translation_revision desc
        ) latest where position(query in public.cookbook_fold(latest.title||' '||latest.description||' '||latest.background||' '||latest.body||' '||coalesce(latest.variation_name,'')))>0))
  ), grouped_matches as (
    select representative id,max(updated_at) updated_at,
      jsonb_agg(jsonb_build_object('id',id,'name',coalesce(variation_name,'Original'),'currentVersion',current_version,'translatedName',translated_name) order by id) matching
    from matches group by representative
  ), page as (
    select * from grouped_matches order by updated_at desc,id offset skip limit 31
  ) select coalesce(jsonb_agg(public.cookbook_summary_json(id,requested_locale)||jsonb_build_object('matchingVariations',matching) order by updated_at desc,id),'[]') into rows from page;
  return jsonb_build_object('recipes',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
end;
$$;

create or replace function public.cookbook_history(p_household uuid,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; skip integer:=coalesce((p_input->>'cursor')::integer,0); target_id uuid:=(p_input->>'recipeId')::uuid;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  if skip<0 or skip>1000000 then raise exception 'Invalid history cursor' using errcode='22023'; end if;
  if not exists(select 1 from public.recipes where id=target_id and household_id=p_household) then raise exception 'not_found' using errcode='P0002'; end if;
  if p_input?'translationFor' then
    if jsonb_typeof(p_input->'translationFor') is distinct from 'object' or (p_input->'translationFor')-array['version','locale']<>'{}'::jsonb
      or jsonb_typeof(p_input#>'{translationFor,version}') is distinct from 'number' or (p_input#>>'{translationFor,version}')::integer<1
      or jsonb_typeof(p_input#>'{translationFor,locale}') is distinct from 'string' or p_input#>>'{translationFor,locale}' not in ('en','es','pt-BR')
      then raise exception 'Invalid translation history request' using errcode='22023'; end if;
    if not exists(select 1 from public.recipe_versions where recipe_id=target_id and version=(p_input#>>'{translationFor,version}')::integer) then raise exception 'Recipe version not_found' using errcode='P0002'; end if;
    select coalesce(jsonb_agg(public.cookbook_translation_json(t) order by translation_revision desc),'[]') into rows from (
      select * from public.recipe_translations where recipe_id=target_id and recipe_version=(p_input#>>'{translationFor,version}')::integer
        and locale=p_input#>>'{translationFor,locale}' order by translation_revision desc offset skip limit 31
    ) t;
    return jsonb_build_object('versions','[]'::jsonb,'translations',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
  end if;
  select coalesce(jsonb_agg(item order by version desc),'[]') into rows from (
    select v.version,jsonb_build_object('version',v.version,'title',v.title,'authorName',v.author_name,'createdAt',v.created_at,
      'sourceNames',(select coalesce(jsonb_agg(s->>'name'),'[]') from jsonb_array_elements(v.sources) s)) item
      from public.recipe_versions v where v.recipe_id=target_id order by version desc offset skip limit 31
  ) found;
  return jsonb_build_object('versions',case when jsonb_array_length(rows)>30 then rows-30 else rows end,'nextCursor',case when jsonb_array_length(rows)>30 then skip+30 else null end);
end;
$$;

create or replace function public.cookbook_export(p_household uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare recipes jsonb; families jsonb;
begin
  if not public.cookbook_can_access(p_household) then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'currentVersion',r.current_version,'provenance',public.cookbook_provenance_json(r.id),
    'familyId',r.family_id,'variationName',r.variation_name,
    'derivedFrom',case when r.derived_from_recipe_id is null then null else jsonb_build_object('recipeId',r.derived_from_recipe_id,'version',r.derived_from_version) end,
    'versions',(select jsonb_agg(public.cookbook_version_json(v,'[]',true) order by version) from public.recipe_versions v where v.recipe_id=r.id),
    'notes',(select coalesce(jsonb_agg(public.cookbook_note_json(n,'[]',true) order by cooked_on desc nulls last,created_at desc,id),'[]') from public.cooking_notes n where n.recipe_id=r.id),
    'translations',(select coalesce(jsonb_agg(public.cookbook_translation_json(t) order by recipe_version,locale,translation_revision),'[]') from public.recipe_translations t where t.recipe_id=r.id)
  ) order by r.id),'[]') into recipes from public.recipes r where r.household_id=p_household;
  select coalesce(jsonb_agg(public.cookbook_family_json(f.id)||jsonb_build_object('createdAt',f.created_at,'createdById',f.created_by) order by f.id),'[]') into families
    from public.recipe_families f where household_id=p_household;
  return jsonb_build_object('schemaVersion',2,'exportedAt',now(),'householdId',p_household,'families',families,'recipes',recipes);
end;
$$;

revoke all on function public.cookbook_translation_state(uuid,integer,text,integer),public.cookbook_summary_json(uuid,text) from public,anon,authenticated;
