-- Clients may register with Supabase automatically. Registration alone never
-- grants access to this household: a browser member must still approve a grant.
create table public.cookbook_settings (
  singleton boolean primary key default true check(singleton),
  mcp_audience text not null check(mcp_audience ~ '^(https://[^/?#@[:space:]]+|http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?)/api/mcp$')
);
alter table public.cookbook_settings enable row level security;
revoke all on public.cookbook_settings from public,anon,authenticated;
grant all on public.cookbook_settings to service_role;
-- Existing installs already have their canonical audience in the manual registry.
-- New installs provision this explicitly; no caller can choose an audience.
insert into public.cookbook_settings(singleton,mcp_audience)
  select true,min(audience) from public.oauth_clients having count(distinct audience)=1;

create function public.resolve_oauth_authorization(p_authorization_id text,p_register boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare request auth.oauth_authorizations; provider auth.oauth_clients; registered public.oauth_clients;
  canonical_audience text; callbacks text[]; client_name text;
begin
  if auth.uid() is null or nullif(auth.jwt()->>'client_id','') is not null
    or not exists(select 1 from public.household_members where user_id=auth.uid() and active)
    then raise insufficient_privilege; end if;
  if p_authorization_id is null or length(p_authorization_id) not between 1 and 500 or p_register is null
    then raise exception 'Invalid authorization request' using errcode='22023'; end if;
  select mcp_audience into canonical_audience from public.cookbook_settings where singleton;
  if canonical_audience is null then raise exception 'Canonical MCP audience is not configured' using errcode='22023'; end if;
  select * into request from auth.oauth_authorizations where authorization_id=p_authorization_id;
  if not found or request.status<>'pending' or request.expires_at<=now()
    or (request.user_id is not null and request.user_id<>auth.uid())
    or (request.resource is not null and request.resource<>canonical_audience)
    or request.code_challenge_method is distinct from 's256'::auth.code_challenge_method
    or nullif(request.code_challenge,'') is null then raise insufficient_privilege; end if;
  select * into provider from auth.oauth_clients where id=request.client_id and deleted_at is null;
  if not found then raise insufficient_privilege; end if;
  -- Supabase GoTrue stores redirect URI lists as comma-separated strings.
  -- Match the provider's own GetRedirectURIs representation without normalization.
  callbacks:=string_to_array(provider.redirect_uris,',');
  if cardinality(callbacks)=0 or not (request.redirect_uri=any(callbacks)) then raise insufficient_privilege; end if;
  select * into registered from public.oauth_clients where client_id=provider.id::text;
  if found and (not registered.active or registered.audience<>canonical_audience) then raise insufficient_privilege; end if;
  client_name:=coalesce(registered.name,nullif(btrim(provider.client_name),''),'Your agent');
  if p_register then
    insert into public.oauth_clients(client_id,name,audience,redirect_uris,active)
      values(provider.id::text,client_name,canonical_audience,callbacks,true)
      on conflict(client_id) do update set redirect_uris=excluded.redirect_uris
        where public.oauth_clients.active and public.oauth_clients.audience=excluded.audience
      returning * into registered;
    if not found then raise insufficient_privilege; end if;
    client_name:=registered.name;
  end if;
  return jsonb_build_object('client_id',provider.id::text,'name',client_name,'audience',canonical_audience,
    'redirect_uri',request.redirect_uri,'redirect_uris',callbacks,'active',true);
end;
$$;
revoke all on function public.resolve_oauth_authorization(text,boolean) from public,anon,authenticated;
grant execute on function public.resolve_oauth_authorization(text,boolean) to authenticated;
