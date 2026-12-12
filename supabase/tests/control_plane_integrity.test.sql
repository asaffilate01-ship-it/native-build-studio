begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
select ok(not has_table_privilege('authenticated','public.native_build_jobs','INSERT'), 'browser cannot insert build jobs');
select ok(not has_table_privilege('authenticated','public.native_build_jobs','UPDATE'), 'browser cannot forge build status');
select ok(not has_table_privilege('authenticated','public.native_release_approvals','UPDATE'), 'browser cannot forge approval status');
select ok(not has_function_privilege('anon','public.create_native_build_request(uuid,uuid,text,text,boolean,boolean)','EXECUTE'), 'anonymous cannot invoke build RPC');
select ok(not has_function_privilege('authenticated','public.create_native_build_request(uuid,uuid,text,text,boolean,boolean)','EXECUTE'), 'browser cannot invoke privileged build RPC');
select ok(has_function_privilege('service_role','public.create_native_build_request(uuid,uuid,text,text,boolean,boolean)','EXECUTE'), 'service can invoke scoped build RPC');

insert into auth.users(id,email) values
  ('11111111-1111-4111-8111-111111111111','native-test-owner@example.invalid'),
  ('22222222-2222-4222-8222-222222222222','native-test-other@example.invalid');
insert into public.organisations(id,name,slug,created_by) values
  ('33333333-3333-4333-8333-333333333333','Native test A','native-test-a','11111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444','Native test B','native-test-b','22222222-2222-4222-8222-222222222222');
insert into public.organisation_members(org_id,user_id,role) values
  ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','owner'),
  ('44444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222','owner');
insert into public.native_apps(id,org_id,slug,suite,display_name,source_repo,engine,runner,ios_bundle_id,android_package)
values ('55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333','native-test-app','test','Native test','example/test','capacitor','github-macos','uk.example.native.test','uk.example.native.test');

select throws_ok($q$select * from public.create_native_build_request('55555555-5555-4555-8555-555555555555','22222222-2222-4222-8222-222222222222','ios',repeat('a',40),false,false)$q$, '42501', 'Application unavailable or access denied', 'cross-tenant request denied');
select is((select created from public.create_native_build_request('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','ios',repeat('a',40),false,false)),true,'authorised job created');
select is((select created from public.create_native_build_request('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','ios',repeat('a',40),false,false)),false,'duplicate active request reused');
select throws_ok($q$select * from public.create_native_build_request('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','all',repeat('a',40),false,false)$q$, '55000', 'Application already has an active build', 'overlapping platform build denied');
select is((select count(*) from public.audit_events where action='build.request.created' and org_id='33333333-3333-4333-8333-333333333333'),1::bigint,'request and audit created once');
select throws_ok($q$insert into public.readiness_checks(app_id,org_id,check_key,label) values('55555555-5555-4555-8555-555555555555','44444444-4444-4444-8444-444444444444','foreign','Foreign')$q$,'23503',null,'tenant mismatch fails composite foreign key');
select * from finish();
rollback;
