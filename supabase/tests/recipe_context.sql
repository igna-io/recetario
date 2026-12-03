begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
insert into auth.users(id,email) values
 ('12000000-0000-4000-8000-000000000001','context-first@example.invalid'),
 ('12000000-0000-4000-8000-000000000002','context-partner@example.invalid'),
 ('12000000-0000-4000-8000-000000000003','context-stranger@example.invalid');
insert into public.household_members(household_id,user_id,display_name) values
 ('32000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000001','Original cook'),
 ('32000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000002','Partner cook');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select set_config('context.recipe_id',public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',
 '{"title":"Family bread","description":"Crisp edges and a soft middle.","background":"A Solstice tradition from [Grandma][grandma].","body":"Mix and bake.","tags":["bread"],"sources":[{"id":"grandma","name":"Grandma","text":"Preserved family recipe"}],"idempotencyKey":"context-recipe-first"}')->>'id',true);
select extensions.is((select description from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid),'Crisp edges and a soft middle.','description is saved on version');
select extensions.is((select background from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid),'A Solstice tradition from [Grandma][grandma].','background keeps Markdown and source citations');
select extensions.is(public.cookbook_search('32000000-0000-4000-8000-000000000001','{"query":"Crisp edges"}')#>>'{recipes,0,description}','Crisp edges and a soft middle.','description is searchable and included in compact results');
select extensions.is(jsonb_array_length(public.cookbook_search('32000000-0000-4000-8000-000000000001','{"query":"Solstice"}')->'recipes'),1,'background is searchable');
select extensions.ok(not (public.cookbook_search('32000000-0000-4000-8000-000000000001','{}')#>'{recipes,0}'?'background'),'compact results do not include long background');
select extensions.throws_ok($$select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001','{"title":"Invalid","body":"Bake","background":"[Missing][lost]","tags":[],"sources":[],"idempotencyKey":"bad-background-cite"}')$$,'22023',null,'database validates background citations');
select extensions.throws_ok($$select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('title','Invalid','body','Bake','description',repeat('x',281),'tags','[]'::jsonb,'sources','[]'::jsonb,'idempotencyKey','too-long-description'))$$,'22023',null,'database bounds description');
select extensions.throws_ok($$select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('title','Invalid','body','Bake','background',repeat('x',10001),'tags','[]'::jsonb,'sources','[]'::jsonb,'idempotencyKey','too-long-background'))$$,'22023',null,'database bounds background');
select extensions.throws_ok($$select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001','{"title":"Invalid","body":"Bake","description":null,"tags":[],"sources":[],"idempotencyKey":"null-description"}')$$,'22023',null,'explicit null is not treated as an omitted description');
reset role;
update public.recipe_versions set created_at='2026-11-01T12:00:00Z' where recipe_id=current_setting('context.recipe_id')::uuid and version=1;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated"}',true);
select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'expectedVersion',1,
 'title','Family bread','body','Mix and bake gently.','tags','["bread"]'::jsonb,'sources','[{"id":"grandma","name":"Grandma"}]'::jsonb,'idempotencyKey','context-legacy-edit'));
select extensions.is((select description from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=2),'Crisp edges and a soft middle.','older client omission preserves description on edit');
select extensions.is((select background from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=2),'A Solstice tradition from [Grandma][grandma].','older client omission preserves background on edit');
select extensions.is((select sources->0->>'text' from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=2),'Preserved family recipe','source excerpts still survive metadata-only edits');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,createdByName}','Original cook','recipe keeps its original creator');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,updatedByName}','Partner cook','latest recipe editor reflects partner revision');
select extensions.is((public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,createdAt}')::timestamptz,'2026-11-01T12:00:00Z'::timestamptz,'original creation time derives from version one');
select extensions.is(public.cookbook_search('32000000-0000-4000-8000-000000000001','{}')#>'{recipes,0,provenance}',public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))->'provenance','summary and detail share the same provenance');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'version',1))#>>'{recipe,authorName}','Original cook','historical version keeps its own author');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'version',1))#>>'{provenance,updatedByName}','Partner cook','recipe provenance stays current even when viewing a historical snapshot');
select extensions.throws_ok($$select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'expectedVersion',2,'title','Family bread','body','Bake','tags','[]'::jsonb,'sources','[]'::jsonb,'idempotencyKey','remove-background-source'))$$,'22023',null,'legacy edit cannot remove a source still cited by preserved background');
select extensions.is((select current_version from public.recipes where id=current_setting('context.recipe_id')::uuid),2,'failed background validation rolls back whole recipe edit');
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select set_config('context.last_edit',public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,updatedAt}',true);
select set_config('context.old_note',public.cookbook_add_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'body','Older cook using [Grandma][grandma].','cookedOn','2026-11-29','recipeVersion',1,'idempotencyKey','context-old-note'))->>'id',true);
select set_config('context.new_note',public.cookbook_add_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'body','More recent cook.','cookedOn','2026-12-01','idempotencyKey','context-new-note'))->>'id',true);
select set_config('context.undated_note',public.cookbook_add_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'body','A future idea.','idempotencyKey','context-undated-note'))->>'id',true);
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,updatedAt}',current_setting('context.last_edit'),'journal additions do not change latest recipe edit timestamp');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{provenance,updatedByName}','Partner cook','journal author does not replace latest recipe editor');
select extensions.is(public.cookbook_export('32000000-0000-4000-8000-000000000001')#>>'{recipes,0,versions,0,description}','Crisp edges and a soft middle.','export includes versioned descriptions');
select extensions.is(public.cookbook_export('32000000-0000-4000-8000-000000000001')#>>'{recipes,0,versions,1,background}','A Solstice tradition from [Grandma][grandma].','export includes versioned background');
select extensions.is(public.cookbook_export('32000000-0000-4000-8000-000000000001')#>>'{recipes,0,provenance,createdByName}','Original cook','export includes recipe provenance');
reset role;
update public.cooking_notes set created_at='2026-11-30T12:00:00Z' where id=current_setting('context.new_note')::uuid;
update public.cooking_notes set created_at='2026-12-01T12:00:00Z' where id=current_setting('context.old_note')::uuid;
update public.cooking_notes set created_at='2026-12-02T12:00:00Z' where id=current_setting('context.undated_note')::uuid;
set local role authenticated;
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{notes,0,id}',current_setting('context.new_note'),'notes prioritize cooking date over entry creation time');
select extensions.is(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))#>>'{notes,2,id}',current_setting('context.undated_note'),'undated notes follow dated cooking records');
select extensions.is(public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'noteId',current_setting('context.old_note')))#>>'{sources,0,text}','Preserved family recipe','single note fetch includes full saved source snapshot');
select public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'expectedVersion',2,'title','Family bread','description','','background','','body','Bake gently.','tags','["bread"]'::jsonb,'sources','[]'::jsonb,'idempotencyKey','context-clear-fields'));
select extensions.is((select description from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=3),'','explicit empty description clears it');
select extensions.is((select background from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=3),'','explicit empty background clears it');
select extensions.is((select description from public.recipe_versions where recipe_id=current_setting('context.recipe_id')::uuid and version=1),'Crisp edges and a soft middle.','clearing current fields never rewrites history');
select extensions.is(public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'noteId',current_setting('context.old_note')))#>>'{sources,0,text}','Preserved family recipe','single note still resolves sources removed from current recipe');
select set_config('context.other_recipe',public.cookbook_save_recipe('32000000-0000-4000-8000-000000000001','{"title":"Other recipe","body":"Cook","tags":[],"sources":[],"idempotencyKey":"context-legacy-create"}')->>'id',true);
select extensions.is((select description from public.recipe_versions where recipe_id=current_setting('context.other_recipe')::uuid),'','legacy recipe creation defaults description to empty');
select extensions.is((select background from public.recipe_versions where recipe_id=current_setting('context.other_recipe')::uuid),'','legacy recipe creation defaults background to empty');
select extensions.throws_ok($$select public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.other_recipe'),'noteId',current_setting('context.old_note')))$$,'P0002',null,'note lookup checks its parent recipe');
select extensions.throws_ok($$select public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'noteId','ffffffff-ffff-4fff-8fff-ffffffffffff'))$$,'P0002',null,'missing note returns not found');
do $$begin
  for i in 1..31 loop
    perform public.cookbook_add_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'body','December cook '||i,'cookedOn','2026-12-01','idempotencyKey','context-note-page-'||i));
  end loop;
end$$;
select extensions.is(jsonb_array_length(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))->'notes'),30,'ordered journal still returns bounded first page');
select extensions.is(jsonb_array_length(public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'notesCursor',30))->'notes'),4,'ordered journal second page contains remaining records');
select extensions.is((select count(distinct n->>'id')::integer from jsonb_array_elements(
  (public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))->'notes')||
  (public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'notesCursor',30))->'notes')) n),34,'stable journal pagination produces no duplicate IDs');
select extensions.is(public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'noteId',current_setting('context.old_note')))->>'id',current_setting('context.old_note'),'deep-linked note is readable beyond initial journal page');
select set_config('request.jwt.claims','{"sub":"12000000-0000-4000-8000-000000000003","role":"authenticated","aud":"authenticated"}',true);
select extensions.throws_ok($$select public.cookbook_get_note('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id'),'noteId',current_setting('context.old_note')))$$,'42501',null,'single note fetch denies outsiders');
select extensions.throws_ok($$select public.cookbook_get_recipe('32000000-0000-4000-8000-000000000001',jsonb_build_object('recipeId',current_setting('context.recipe_id')))$$,'42501',null,'new provenance fields remain household protected');
reset role;
select extensions.ok(not has_function_privilege('authenticated','public.cookbook_provenance_json(uuid)','EXECUTE'),'internal provenance helper is not exposed as an RPC');
select extensions.ok(not has_function_privilege('anon','public.cookbook_get_note(uuid,jsonb)','EXECUTE'),'anonymous callers cannot fetch notes');
select * from extensions.finish();
rollback;
