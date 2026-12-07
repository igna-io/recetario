begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
select extensions.is(public.cookbook_fork_note_links(
 $md$Keep `[literal](#note-67000000-0000-4000-8000-000000000001)`; open [batch](#note-67000000-0000-4000-8000-000000000001 "Successful batch").$md$,
 '47000000-0000-4000-8000-000000000099'),
 $md$Keep `[literal](#note-67000000-0000-4000-8000-000000000001)`; open [batch](/recipes/47000000-0000-4000-8000-000000000099#note-67000000-0000-4000-8000-000000000001 "Successful batch").$md$,
 'fork links preserve inline code and the title of a real link');
select extensions.is(public.cookbook_fork_note_links(
 $md$``A ` tick and [literal](#note-67000000-0000-4000-8000-000000000001)`` then [source](#note-67000000-0000-4000-8000-000000000001-source-family 'Saved source').$md$,
 '47000000-0000-4000-8000-000000000099'),
 $md$``A ` tick and [literal](#note-67000000-0000-4000-8000-000000000001)`` then [source](/recipes/47000000-0000-4000-8000-000000000099#note-67000000-0000-4000-8000-000000000001-source-family 'Saved source').$md$,
 'matching multi-backtick spans stay literal while source anchors and single-quoted titles survive');
select extensions.is(public.cookbook_fork_note_links(
 $md$```markdown
[literal](#note-67000000-0000-4000-8000-000000000001)
```
~~~markdown
[another literal](#note-67000000-0000-4000-8000-000000000001-source-family)
~~~~
[real](#note-67000000-0000-4000-8000-000000000001)
$md$,'47000000-0000-4000-8000-000000000099'),
 $md$```markdown
[literal](#note-67000000-0000-4000-8000-000000000001)
```
~~~markdown
[another literal](#note-67000000-0000-4000-8000-000000000001-source-family)
~~~~
[real](/recipes/47000000-0000-4000-8000-000000000099#note-67000000-0000-4000-8000-000000000001)
$md$,'both fence types preserve exact code content and trailing newlines');
select extensions.is(public.cookbook_fork_note_links(
 $md$> ~~~markdown
> [literal](#note-67000000-0000-4000-8000-000000000001)
> ~~~
[real](<#note-67000000-0000-4000-8000-000000000001> "Batch")$md$,
 '47000000-0000-4000-8000-000000000099'),
 $md$> ~~~markdown
> [literal](#note-67000000-0000-4000-8000-000000000001)
> ~~~
[real](</recipes/47000000-0000-4000-8000-000000000099#note-67000000-0000-4000-8000-000000000001> "Batch")$md$,
 'quoted fences remain literal and angle-wrapped real destinations are retained');
select extensions.is(public.cookbook_fork_note_links(
 $md$An unmatched ` and [real](#note-67000000-0000-4000-8000-000000000001).$md$,'47000000-0000-4000-8000-000000000099'),
 $md$An unmatched ` and [real](/recipes/47000000-0000-4000-8000-000000000099#note-67000000-0000-4000-8000-000000000001).$md$,
 'unmatched inline delimiters do not suppress real links');
select extensions.is(public.cookbook_fork_note_links(
 $md$~~~
[literal](#note-67000000-0000-4000-8000-000000000001)$md$,'47000000-0000-4000-8000-000000000099'),
 $md$~~~
[literal](#note-67000000-0000-4000-8000-000000000001)$md$,
 'an unclosed fenced block remains code through end of input');
insert into auth.users(id,email) values
 ('17000000-0000-4000-8000-000000000001','variation-cook@example.test'),
 ('17000000-0000-4000-8000-000000000002','other-cook@example.test');
insert into public.household_members(household_id,user_id,display_name) values
 ('37000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000001','Fictional cook'),
 ('37000000-0000-4000-8000-000000000002','17000000-0000-4000-8000-000000000002','Other cook');
create function pg_temp.recipe_input(p_key text,p_extra jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('title','Fictional bread','body','Use [the method][family].','tags',jsonb_build_array('bread'),'sources',jsonb_build_array(jsonb_build_object('id','family','name','Fictional notebook')),'idempotencyKey',p_key)||p_extra;
$$;
create function pg_temp.translation_input(p_id text,p_version integer,p_expected integer,p_key text,p_extra jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('recipeId',p_id,'recipeVersion',p_version,'locale','es','expectedTranslationRevision',p_expected,'title','Pan de mazapán','description','Una receta ficticia.','background','','body','Usar [el método][family].','idempotencyKey',p_key)||p_extra;
$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"17000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select set_config('v.base_input',pg_temp.recipe_input('variation-base-create',jsonb_build_object('sources','[{"id":"family","name":"Fictional notebook","text":"Original exact wording: 200 g flour."}]'::jsonb))::text,true);
select set_config('v.base',public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.base_input')::jsonb)->>'id',true);
select extensions.is((select original_language from public.recipe_versions where recipe_id=current_setting('v.base')::uuid),null,'legacy recipe language remains unknown');
select extensions.is((select count(*)::integer from public.recipe_families),0,'solo creation does not create a family');
select set_config('v.note',public.cookbook_add_note('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.base'),'recipeVersion',1,'body','A crème-colored crust with [the method][family].','idempotencyKey','variation-base-note'))->>'id',true);
select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('variation-base-second',jsonb_build_object('recipeId',current_setting('v.base'),'expectedVersion',1,'originalLanguage','en',
 'body','Use [the method][family]. See [batch](#note-'||current_setting('v.note')||') and [excerpt](#note-'||current_setting('v.note')||'-source-family).',
 'background','Compare [this batch](#note-'||current_setting('v.note')||').')));
select set_config('v.historical_body',(select body from public.recipe_versions where recipe_id=current_setting('v.base')::uuid and version=2),true);
select set_config('v.historical_background',(select background from public.recipe_versions where recipe_id=current_setting('v.base')::uuid and version=2),true);
select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('variation-base-third',jsonb_build_object('recipeId',current_setting('v.base'),'expectedVersion',2,'sources','[{"id":"family","name":"Fictional notebook","text":"Later wording: 250 g flour."}]'::jsonb)));
select set_config('v.fork_input',pg_temp.recipe_input('variation-create-pan',jsonb_build_object('variationOf',jsonb_build_object('recipeId',current_setting('v.base'),'version',2),'variationName','Pan','body',current_setting('v.historical_body'),'background',current_setting('v.historical_background')))::text,true);
select set_config('v.pan',public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.fork_input')::jsonb)->>'id',true);
select extensions.is((select count(*)::integer from public.recipe_families),1,'first variation creates one family');
select extensions.is((select default_recipe_id::text from public.recipe_families),current_setting('v.base'),'original recipe remains the default');
select extensions.is((select current_version from public.recipes where id=current_setting('v.base')::uuid),3,'forking does not advance original revision');
select extensions.is((select current_version from public.recipes where id=current_setting('v.pan')::uuid),1,'variation starts its own revision stream');
select extensions.is((select derived_from_version from public.recipes where id=current_setting('v.pan')::uuid),2,'ancestry records exact historical revision');
select extensions.is((select sources->0->>'text' from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid),'Original exact wording: 200 g flour.','fork omission inherits historical source text, not current text');
select extensions.is((select original_language from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid),'en','fork inherits known source language');
select extensions.is((select count(*)::integer from public.cooking_notes where recipe_id=current_setting('v.pan')::uuid),0,'forking never duplicates cooking notes');
select extensions.ok((select body from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid) like ('%](/recipes/'||current_setting('v.base')||'#note-'||current_setting('v.note')||')%'),'forked note reference points to original recipe');
select extensions.ok((select body from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid) like ('%#note-'||current_setting('v.note')||'-source-family)%'),'note-source suffix is retained');
select extensions.ok((select background from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid) like ('%](/recipes/'||current_setting('v.base')||'#note-%'),'background note links are also preserved');
select extensions.is((select body from public.recipe_versions where recipe_id=current_setting('v.base')::uuid and version=2),current_setting('v.historical_body'),'forking never rewrites source revision');
select extensions.is(public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.fork_input')::jsonb)->>'id',current_setting('v.pan'),'fork retry replays one variation');
select extensions.is(public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.base_input')::jsonb)->>'version','1','old solo receipt replays after recipe becomes grouped');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('missing-group-scope',jsonb_build_object('recipeId',current_setting('v.base'),'expectedVersion',3)))$$,'40001','scope_required','grouped edits require explicit scope');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('invalid-group-scope',jsonb_build_object('recipeId',current_setting('v.base'),'expectedVersion',3,'confirmedScope',jsonb_build_object('recipeIds',jsonb_build_array(current_setting('v.base'),current_setting('v.pan'))))))$$,'22023','scope_mismatch','scope cannot claim a recipe without its submitted update');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.fork_input')::jsonb||jsonb_build_object('idempotencyKey','duplicate-variation-name','variationName','pAn'))$$,'23505','variation_conflict','variation labels are unique ignoring case');
select set_config('v.batch',pg_temp.recipe_input('atomic-multiple-edit',jsonb_build_object('recipeId',current_setting('v.base'),'expectedVersion',3,'confirmedScope',jsonb_build_object('recipeIds',jsonb_build_array(current_setting('v.pan'),current_setting('v.base'))),
 'additionalUpdates',jsonb_build_array(pg_temp.recipe_input('unused',jsonb_build_object('recipeId',current_setting('v.pan'),'expectedVersion',999))-'idempotencyKey')))::text,true);
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.batch')::jsonb)$$,'40001','version_conflict','a stale second target rejects the entire atomic edit');
select extensions.is((select current_version from public.recipes where id=current_setting('v.base')::uuid),3,'first target rolled back after second target conflict');
select extensions.is((select current_version from public.recipes where id=current_setting('v.pan')::uuid),1,'second target remains unchanged');
select set_config('v.batch',jsonb_set(current_setting('v.batch')::jsonb,'{additionalUpdates,0,expectedVersion}','1')::text,true);
select set_config('v.batch_answer',public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.batch')::jsonb)::text,true);
select extensions.is(jsonb_array_length(current_setting('v.batch_answer')::jsonb->'updates'),2,'successful batch returns every changed ID and revision');
select extensions.is((select current_version from public.recipes where id=current_setting('v.base')::uuid),4,'batch advances original revision once');
select extensions.is((select current_version from public.recipes where id=current_setting('v.pan')::uuid),2,'batch independently advances variation once');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('duplicate-variation-rename',jsonb_build_object('recipeId',current_setting('v.pan'),'expectedVersion',2,'variationName','ORIGINAL','confirmedScope',jsonb_build_object('recipeIds',jsonb_build_array(current_setting('v.pan'))))))$$,'23505','variation_conflict','renaming cannot take another variation label');
select extensions.is(public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.batch')::jsonb),current_setting('v.batch_answer')::jsonb,'batch retry replays one atomic receipt');
select extensions.is((select original_language from public.recipe_versions where recipe_id=current_setting('v.pan')::uuid and version=2),'en','legacy omission preserves original language on edit');
select set_config('v.pan_note',public.cookbook_add_note('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'body','Try [the method][family].','idempotencyKey','variation-unknown-note'))->>'id',true);
select extensions.is((select recipe_version from public.cooking_notes where id=current_setting('v.pan_note')::uuid),null,'unknown cooked revision remains unknown within variation');
select extensions.is((select sources->0->>'text' from public.cooking_notes where id=current_setting('v.pan_note')::uuid),'Original exact wording: 200 g flour.','variation note preserves its own source snapshot');
select extensions.throws_ok($$select public.cookbook_get_note('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'noteId',current_setting('v.note')))$$,'P0002','note_not_found','note lookup never silently crosses variations');

select extensions.ok(not has_table_privilege('authenticated','public.recipe_translations','INSERT'),'translations cannot bypass guarded RPC');
select extensions.ok(not has_table_privilege('authenticated','public.recipe_families','UPDATE'),'family identity cannot be changed directly');
select extensions.ok(not has_function_privilege('authenticated','public.cookbook_apply_recipe(uuid,jsonb,public.recipe_versions)','EXECUTE'),'internal writer is not callable');
select set_config('v.translation',pg_temp.translation_input(current_setting('v.pan'),2,0,'first-spanish-translation',jsonb_build_object('variationName','Sartén'))::text,true);
select extensions.is(public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',current_setting('v.translation')::jsonb)->>'translationRevision','1','first translation begins a separate revision stream');
select extensions.is((select current_version from public.recipes where id=current_setting('v.pan')::uuid),2,'translation does not increment cooking revision');
select extensions.is(public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',current_setting('v.translation')::jsonb)->>'translationRevision','1','translation retry is idempotent');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,0,'stale-translation-write'))$$,'40001','translation_conflict','stale translation editor cannot overwrite a correction');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,1,'missing-translation-cite',jsonb_build_object('body','No reference.')))$$,'22023',null,'translation cannot drop source reference IDs');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,1,'forged-translation-sources',jsonb_build_object('sources','[]'::jsonb)))$$,'22023',null,'translation cannot replace original sources');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,1,'unsupported-translation',jsonb_build_object('locale','pt')))$$,'22023',null,'locale distinguishes Brazilian Portuguese explicitly');
select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,1,'spanish-correction',jsonb_build_object('title','Pan de limón')));
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))#>>'{translation,variationName}','Sartén','omitted translated name survives correction');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))#>>'{family,variations,1,translatedName}','Sartén','variation selector has a translated label without renaming canonical variation');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))#>>'{recipe,title}','Fictional bread','localized read preserves canonical recipe object');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))#>>'{translation,title}','Pan de limón','localized representation returns newest translation');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es','translationRevision',1))#>>'{translation,title}','Pan de mazapán','earlier translation correction remains readable');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','en'))->>'translationStatus','original','original language selects canonical text');
select extensions.throws_ok($$select public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','en','translationRevision',1))$$,'22023',null,'explicit translation revision cannot be ignored for original language');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','pt-BR'))->>'translationStatus','missing','missing translation is explicit');
select extensions.is(jsonb_array_length(public.cookbook_history('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'translationFor',jsonb_build_object('version',2,'locale','es')))->'translations'),2,'translation history is separate and complete');
select extensions.is(jsonb_array_length(public.cookbook_history('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan')))->'versions'),2,'cooking history excludes translation corrections');
select extensions.is(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"limon","groupByDish":true,"locale":"es"}')#>>'{recipes,0,id}',current_setting('v.base'),'accent-insensitive translated match returns one family default');
select extensions.is(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"limon","groupByDish":true,"locale":"es"}')#>>'{recipes,0,matchingVariations,0,id}',current_setting('v.pan'),'grouped match identifies the matching variation');
select extensions.is(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"limon","groupByDish":true,"locale":"es"}')#>>'{recipes,0,matchingVariations,0,translatedName}','Sartén','matching variation includes its translated label');
select extensions.is(jsonb_array_length(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"mazapan"}')->'recipes'),0,'search does not resurrect superseded translation text');
select extensions.is(jsonb_array_length(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"creme"}')->'recipes'),1,'accent-insensitive search includes cooking notes');
select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,2,'clear-translated-name',jsonb_build_object('variationName','')));
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))#>>'{translation,variationName}',null,'empty translated variation name clears override');
select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),2,0,'portuguese-translation',jsonb_build_object('locale','pt-BR','title','Pão de açafrão')));
select extensions.is(jsonb_array_length(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan')))->'availableTranslations'),2,'locale heads are independent');
select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',pg_temp.recipe_input('pan-new-cooking-revision',jsonb_build_object('recipeId',current_setting('v.pan'),'expectedVersion',2,'confirmedScope',jsonb_build_object('recipeIds',jsonb_build_array(current_setting('v.pan'))))));
select extensions.is((select current_version from public.recipes where id=current_setting('v.base')::uuid),4,'editing one variation does not synchronize the original');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))->>'translationStatus','stale','cooking edit invalidates older translated representation');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'locale','es'))->'translation','null'::jsonb,'stale translation falls back instead of showing old instructions');
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'version',2,'locale','es'))->>'translationStatus','available','historical cooking revision retains its translations');
select extensions.is(jsonb_array_length(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"query":"acafrao"}')->'recipes'),0,'search excludes stale translations');
select extensions.is(public.cookbook_export('37000000-0000-4000-8000-000000000001')->>'schemaVersion','2','export format includes new representations');
select extensions.is(jsonb_array_length(public.cookbook_export('37000000-0000-4000-8000-000000000001')->'families'),1,'export includes family metadata');
select extensions.is((select sum(jsonb_array_length(r->'translations'))::integer from jsonb_array_elements(public.cookbook_export('37000000-0000-4000-8000-000000000001')->'recipes') r),4,'export retains every translation correction');
select extensions.is((select r#>>'{versions,0,sources,0,text}' from jsonb_array_elements(public.cookbook_export('37000000-0000-4000-8000-000000000001')->'recipes') r where r->>'id'=current_setting('v.base')),'Original exact wording: 200 g flour.','export preserves original raw source text');

select set_config('request.jwt.claims','{"sub":"17000000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);
select extensions.is((select count(*)::integer from public.recipe_families),0,'family RLS hides other households');
select extensions.is((select count(*)::integer from public.recipe_translations),0,'translation RLS hides other households');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000002',current_setting('v.fork_input')::jsonb||jsonb_build_object('idempotencyKey','foreign-fork-attempt'))$$,'P0002','not_found','foreign recipe cannot become a variation source');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000002',pg_temp.translation_input(current_setting('v.pan'),2,0,'foreign-translation-attempt'))$$,'P0002','not_found','foreign source revision cannot be translated');
select extensions.is(jsonb_array_length(public.cookbook_export('37000000-0000-4000-8000-000000000002')->'recipes'),0,'export is household scoped');

reset role;
insert into public.oauth_clients(client_id,name,audience) values('variation-reader','Fictional reader','https://recipes.example/api/mcp');
insert into public.app_grants(household_id,user_id,client_id,can_read,can_write) values('37000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000001','variation-reader',true,false);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"17000000-0000-4000-8000-000000000001","role":"authenticated","aud":"https://recipes.example/api/mcp","client_id":"variation-reader"}',true);
select extensions.is(public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'version',2,'locale','es'))->>'translationStatus','available','read-only MCP grant may read exact-version translations');
select extensions.throws_ok($$select public.cookbook_save_translation('37000000-0000-4000-8000-000000000001',pg_temp.translation_input(current_setting('v.pan'),3,0,'readonly-translation-write'))$$,'42501',null,'read-only MCP grant cannot save translations');
select extensions.throws_ok($$select public.cookbook_save_recipe('37000000-0000-4000-8000-000000000001',current_setting('v.fork_input')::jsonb||jsonb_build_object('idempotencyKey','readonly-variation-create','variationName','Reader attempt'))$$,'42501',null,'read-only MCP grant cannot create variations');
reset role;
update public.app_grants set revoked_at=now() where client_id='variation-reader';
set local role authenticated;
select extensions.throws_ok($$select public.cookbook_get_recipe('37000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('v.pan'),'version',2,'locale','es'))$$,'42501',null,'revoked token immediately loses translation and family access');

-- Thirty-one dishes with two variations each: group before applying the page limit.
reset role;
insert into public.recipes(id,household_id,current_version)
select ('47000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'37000000-0000-4000-8000-000000000001',1 from generate_series(1,62) n;
insert into public.recipe_versions(recipe_id,household_id,version,title,body,tags,author_id,author_name)
select ('47000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'37000000-0000-4000-8000-000000000001',1,'Page fixture','Cook',array['page-fixture'],'17000000-0000-4000-8000-000000000001','Fictional cook' from generate_series(1,62) n;
insert into public.recipe_families(id,household_id,default_recipe_id,created_by)
select ('57000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'37000000-0000-4000-8000-000000000001',('47000000-0000-4000-8000-'||lpad((n*2-1)::text,12,'0'))::uuid,'17000000-0000-4000-8000-000000000001' from generate_series(1,31) n;
update public.recipes r set family_id=('57000000-0000-4000-8000-'||lpad(((n+1)/2)::text,12,'0'))::uuid,variation_name=case when n%2=1 then 'Original' else 'Alternative' end
from generate_series(1,62) n where r.id=('47000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"17000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select set_config('v.first_page',public.cookbook_search('37000000-0000-4000-8000-000000000001','{"tag":"page-fixture","groupByDish":true}')::text,true);
select set_config('v.second_page',public.cookbook_search('37000000-0000-4000-8000-000000000001','{"tag":"page-fixture","groupByDish":true,"cursor":30}')::text,true);
select extensions.is(jsonb_array_length(current_setting('v.first_page')::jsonb->'recipes'),30,'grouped first page contains thirty complete dishes');
select extensions.is(current_setting('v.first_page')::jsonb->>'nextCursor','30','grouped cursor counts dishes, not variations');
select extensions.is(jsonb_array_length(current_setting('v.second_page')::jsonb->'recipes'),1,'grouped second page contains remaining dish');
select extensions.is(current_setting('v.second_page')::jsonb->>'nextCursor',null,'grouped final page has no cursor');
select extensions.ok(not exists(select 1 from jsonb_array_elements(current_setting('v.first_page')::jsonb->'recipes') a cross join jsonb_array_elements(current_setting('v.second_page')::jsonb->'recipes') b where a->>'id'=b->>'id'),'grouped pages do not repeat a family');
select extensions.is(jsonb_array_length(current_setting('v.first_page')::jsonb#>'{recipes,0,matchingVariations}'),2,'grouped rows preserve matching variation identities');
select extensions.is(jsonb_array_length(public.cookbook_search('37000000-0000-4000-8000-000000000001','{"tag":"page-fixture","cursor":60}')->'recipes'),2,'legacy ungrouped pagination still counts individual recipe IDs');
select * from extensions.finish();
rollback;
