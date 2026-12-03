begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select extensions.no_plan();
insert into auth.users(id,email) values
 ('11000000-0000-4000-8000-000000000001','dcr-first@example.invalid'),
 ('11000000-0000-4000-8000-000000000002','dcr-partner@example.invalid'),
 ('11000000-0000-4000-8000-000000000003','dcr-stranger@example.invalid');
insert into public.household_members(household_id,user_id,display_name) values
 ('31000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001','First cook'),
 ('31000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000002','Partner');
insert into public.cookbook_settings(singleton,mcp_audience) values(true,'https://cookbook.example/api/mcp')
  on conflict(singleton) do update set mcp_audience=excluded.mcp_audience;
insert into auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_name,client_type,token_endpoint_auth_method) values
 ('41000000-0000-4000-8000-000000000001','dynamic','https://client.example/callback,https://client.example/second?fixed=yes','authorization_code,refresh_token','Dynamic test client','public','none'),
 ('41000000-0000-4000-8000-000000000002','manual','https://client.example/callback','authorization_code,refresh_token','Provider name','public','none'),
 ('41000000-0000-4000-8000-000000000003','dynamic','https://client.example/callback','authorization_code,refresh_token','Deleted client','public','none'),
 ('41000000-0000-4000-8000-000000000004','dynamic','https://client.example/callback','authorization_code,refresh_token','Wrong existing audience','public','none');
insert into public.oauth_clients(client_id,name,audience,redirect_uris) values
 ('41000000-0000-4000-8000-000000000002','Friendly manual name','https://cookbook.example/api/mcp',array['https://client.example/callback']),
 ('41000000-0000-4000-8000-000000000004','Other book','https://other.example/api/mcp',array['https://client.example/callback']);
insert into auth.oauth_authorizations(id,authorization_id,client_id,user_id,redirect_uri,scope,resource,code_challenge,code_challenge_method,created_at,expires_at) select
 gen_random_uuid(),name,'41000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001',
 'https://client.example/callback','openid','https://cookbook.example/api/mcp',repeat('a',43),'s256',now(),now()+interval '3 minutes'
 from unnest(array['dcr-pending','dcr-no-resource','dcr-unbound','dcr-expired','dcr-approved','dcr-other-user','dcr-wrong-resource','dcr-wrong-callback','dcr-plain-pkce','dcr-no-pkce','dcr-manual','dcr-deleted','dcr-other-book']) name;
update auth.oauth_authorizations set resource=null where authorization_id='dcr-no-resource';
update auth.oauth_authorizations set user_id=null where authorization_id='dcr-unbound';
update auth.oauth_authorizations set created_at=now()-interval '10 minutes',expires_at=now()-interval '1 minute' where authorization_id='dcr-expired';
update auth.oauth_authorizations set status='approved' where authorization_id='dcr-approved';
update auth.oauth_authorizations set user_id='11000000-0000-4000-8000-000000000002' where authorization_id='dcr-other-user';
update auth.oauth_authorizations set resource='https://attacker.example/api/mcp' where authorization_id='dcr-wrong-resource';
update auth.oauth_authorizations set redirect_uri='https://client.example/callback?next=attacker' where authorization_id='dcr-wrong-callback';
update auth.oauth_authorizations set code_challenge_method='plain' where authorization_id='dcr-plain-pkce';
update auth.oauth_authorizations set code_challenge=null where authorization_id='dcr-no-pkce';
update auth.oauth_authorizations set client_id='41000000-0000-4000-8000-000000000002' where authorization_id='dcr-manual';
update auth.oauth_authorizations set client_id='41000000-0000-4000-8000-000000000003' where authorization_id='dcr-deleted';
update auth.oauth_authorizations set client_id='41000000-0000-4000-8000-000000000004' where authorization_id='dcr-other-book';
update auth.oauth_clients set deleted_at=now() where id='41000000-0000-4000-8000-000000000003';

select extensions.ok(not has_function_privilege('anon','public.resolve_oauth_authorization(text,boolean)','EXECUTE'),'anonymous callers cannot resolve or register clients');
select extensions.ok(not has_table_privilege('authenticated','public.cookbook_settings','SELECT'),'canonical resource settings are private');
select extensions.ok(not has_table_privilege('authenticated','public.cookbook_settings','UPDATE'),'browser cannot change canonical audience');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000003","role":"authenticated","aud":"authenticated"}',true);
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-pending',true)$$,'42501',null,'uninvited browser user cannot register client');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select extensions.is(public.resolve_oauth_authorization('dcr-pending')->>'client_id','41000000-0000-4000-8000-000000000001','resolver uses client from authoritative pending request');
select extensions.is(public.resolve_oauth_authorization('dcr-pending')->>'name','Dynamic test client','client name comes from provider metadata');
select extensions.is(public.resolve_oauth_authorization('dcr-pending')->>'audience','https://cookbook.example/api/mcp','audience comes from private canonical configuration');
select extensions.is(public.resolve_oauth_authorization('dcr-pending')->>'redirect_uri','https://client.example/callback','resolver returns exact request callback');
select extensions.is(jsonb_array_length(public.resolve_oauth_authorization('dcr-pending')->'redirect_uris'),2,'provider callback encoding is decoded exactly');
select extensions.is((select count(*)::integer from public.oauth_clients where client_id='41000000-0000-4000-8000-000000000001'),0,'read-only resolver never creates public registry entries');
select extensions.is((select count(*)::integer from public.app_grants where user_id='11000000-0000-4000-8000-000000000001'),0,'reading authorization never creates grants');
select extensions.ok(not (public.resolve_oauth_authorization('dcr-pending')?'client_secret_hash'),'resolver does not expose provider secrets');
select extensions.lives_ok($$select public.resolve_oauth_authorization('dcr-no-resource')$$,'legacy clients may omit resource while fixed audience remains authoritative');
select extensions.lives_ok($$select public.resolve_oauth_authorization('dcr-unbound')$$,'provider requests not yet bound to a user can be inspected by invited browser member');
select extensions.throws_ok($$select public.resolve_oauth_authorization('does-not-exist',true)$$,'42501',null,'unknown authorization cannot be registered');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-expired',true)$$,'42501',null,'expired request cannot register');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-approved',true)$$,'42501',null,'consumed or approved request cannot register');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-other-user',true)$$,'42501',null,'request bound to another spouse is rejected');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-wrong-resource',true)$$,'42501',null,'wrong explicit resource cannot register');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-wrong-callback',true)$$,'42501',null,'callback must match provider registered URI exactly');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-plain-pkce',true)$$,'42501',null,'plain PKCE is rejected');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-no-pkce',true)$$,'42501',null,'missing PKCE challenge is rejected');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-deleted',true)$$,'42501',null,'deleted provider client cannot register');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-other-book',true)$$,'42501',null,'existing client cannot be rebound to a different cookbook');
select extensions.is(public.resolve_oauth_authorization('dcr-manual',true)->>'name','Friendly manual name','manual friendly client name remains unchanged');
select extensions.is(public.resolve_oauth_authorization('dcr-manual')->>'client_id','41000000-0000-4000-8000-000000000002','same callback on two clients cannot confuse request identity');
select extensions.lives_ok($$select public.resolve_oauth_authorization('dcr-pending',true)$$,'explicit approval can import authoritative client metadata');
select extensions.is((select count(*)::integer from public.oauth_clients where client_id='41000000-0000-4000-8000-000000000001'),1,'client imported once');
select extensions.is((select count(*)::integer from public.app_grants where user_id='11000000-0000-4000-8000-000000000001'),0,'importing metadata does not create app access');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated","aud":"https://cookbook.example/api/mcp","client_id":"41000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(not public.cookbook_can_access('31000000-0000-4000-8000-000000000001'),'registration alone cannot read cookbook');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-pending',true)$$,'42501',null,'agent token cannot register or refresh client metadata');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select public.set_app_grant('41000000-0000-4000-8000-000000000001',true,true);
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated","aud":"https://cookbook.example/api/mcp","client_id":"41000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(public.cookbook_can_access('31000000-0000-4000-8000-000000000001',true),'separate explicit grant allows agent access');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000002","role":"authenticated","aud":"https://cookbook.example/api/mcp","client_id":"41000000-0000-4000-8000-000000000001"}',true);
select extensions.ok(not public.cookbook_can_access('31000000-0000-4000-8000-000000000001'),'client registration does not grant other spouse access automatically');
select set_config('request.jwt.claims','{"sub":"11000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}',true);
select public.set_app_grant('41000000-0000-4000-8000-000000000001',false,false,true);
select public.resolve_oauth_authorization('dcr-pending',true);
select extensions.ok((select revoked_at is not null from public.app_grants where client_id='41000000-0000-4000-8000-000000000001' and user_id='11000000-0000-4000-8000-000000000001'),'metadata refresh never restores revoked grant');
reset role;
select extensions.is(public.custom_access_token_hook('{"client_id":"41000000-0000-4000-8000-000000000001","claims":{"aud":"authenticated"}}')#>>'{claims,aud}','https://cookbook.example/api/mcp','registered dynamic client gets correct audience at token issue');
update public.oauth_clients set active=false where client_id='41000000-0000-4000-8000-000000000001';
set local role authenticated;
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-pending')$$,'42501',null,'administratively disabled client cannot be used');
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-pending',true)$$,'42501',null,'automatic registration cannot revive disabled client');
reset role;
select extensions.ok((select not active from public.oauth_clients where client_id='41000000-0000-4000-8000-000000000001'),'disabled flag is preserved');
delete from public.cookbook_settings;
set local role authenticated;
select extensions.throws_ok($$select public.resolve_oauth_authorization('dcr-manual')$$,'22023',null,'fresh install without canonical settings fails closed');
reset role;
select * from extensions.finish();
rollback;
