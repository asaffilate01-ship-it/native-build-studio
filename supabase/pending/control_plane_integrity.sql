-- Candidate for a NEW forward-only migration. Do not edit already-applied migrations.
-- Materialise with scripts/prepare-control-plane-migration.sh and test against a disposable database.
-- Existing inconsistent tenant relationships deliberately fail migration; repair with audited data review.
alter table public.native_apps add constraint native_apps_id_org_unique unique (id, org_id);
alter table public.native_app_plans add constraint native_plans_id_org_unique unique (id, org_id);
alter table public.native_app_plans add constraint native_plans_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.plan_comments add constraint native_comments_plan_org_fk foreign key (plan_id, org_id) references public.native_app_plans(id, org_id) on delete cascade;
alter table public.readiness_checks add constraint native_readiness_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.store_listings add constraint native_listings_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.native_build_jobs add constraint native_builds_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.native_release_approvals add constraint native_approvals_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.app_connections add constraint native_connections_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;
alter table public.app_assets add constraint native_assets_app_org_fk foreign key (app_id, org_id) references public.native_apps(id, org_id) on delete cascade;

-- Database-enforced serialisation across platform selections, including ios/android/all.
-- If existing active jobs conflict, reconcile them; never silently cancel or delete jobs.
create unique index native_one_active_build_per_app on public.native_build_jobs(app_id)
where status in ('queued', 'running');
revoke insert, update, delete on public.native_build_jobs from public, anon, authenticated;
revoke insert, update, delete on public.native_release_approvals from public, anon, authenticated;
drop policy if exists "builds update" on public.native_build_jobs;
drop policy if exists "release approvals insert" on public.native_release_approvals;
drop policy if exists "release approvals update" on public.native_release_approvals;

create function public.create_native_build_request(
  p_app_id uuid, p_actor_id uuid, p_platform text, p_source_sha text,
  p_submit boolean, p_metadata boolean
) returns table(job_id uuid, created boolean, runner_url text)
language plpgsql security invoker set search_path = ''
as $$
declare
  app public.native_apps%rowtype;
  previous public.native_build_jobs%rowtype;
  new_id uuid;
begin
  if p_app_id is null or p_actor_id is null
    or p_platform is null or p_platform not in ('ios','android','all')
    or p_source_sha is null or p_source_sha !~ '^[0-9a-f]{40}$'
    or p_submit is null or p_metadata is null or (p_metadata and not p_submit)
  then raise exception 'Invalid build request' using errcode = '22023'; end if;

  select a.* into app from public.native_apps a where a.id = p_app_id for update;
  if not found or not app.active then
    raise exception 'Application unavailable or access denied' using errcode = '42501';
  end if;
  perform 1 from public.organisation_members m
    where m.org_id = app.org_id and m.user_id = p_actor_id
      and m.role in ('owner', 'release_owner') for share;
  if not found then raise exception 'Application unavailable or access denied' using errcode = '42501'; end if;

  select b.* into previous from public.native_build_jobs b
    where b.app_id = app.id and b.org_id = app.org_id and b.status in ('queued','running');
  if found then
    if previous.platform = p_platform and previous.source_sha = p_source_sha
      and previous.submit_to_internal = p_submit and previous.upload_metadata = p_metadata
    then return query select previous.id, false, previous.runner_url; return; end if;
    raise exception 'Application already has an active build' using errcode = '55000';
  end if;

  insert into public.native_build_jobs(app_id, org_id, source_sha, platform, destination,
    submit_to_internal, upload_metadata, status, requested_by)
  values(app.id, app.org_id, p_source_sha, p_platform, 'internal',
    p_submit, p_metadata, 'queued', p_actor_id)
  returning id into new_id;
  insert into public.audit_events(org_id, actor_id, action, target, detail)
    values(app.org_id, p_actor_id, 'build.request.created', app.slug,
      jsonb_build_object('job_id', new_id, 'platform', p_platform, 'source_sha', p_source_sha,
        'submit_to_internal', p_submit, 'upload_metadata', p_metadata));
  return query select new_id, true, null::text;
end;
$$;

revoke all on function public.create_native_build_request(uuid,uuid,text,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.create_native_build_request(uuid,uuid,text,text,boolean,boolean) to service_role;
