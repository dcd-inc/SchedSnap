begin;

alter table schedsnap_creator.submissions drop constraint if exists submissions_status_check;

update schedsnap_creator.submissions
set status = case status
  when 'published' then 'approved'
  when 'in_review' then 'pending'
  when 'needs_changes' then 'rejected'
  when 'declined' then 'rejected'
  else status
end
where status in ('published', 'in_review', 'needs_changes', 'declined');

alter table schedsnap_creator.submissions
  alter column status set default 'pending',
  add constraint submissions_status_check
    check (status in ('approved', 'pending', 'publishing', 'rejected', 'deleted'));

drop index if exists schedsnap_creator.creator_submissions_review_queue;
create index if not exists creator_submissions_review_queue
  on schedsnap_creator.submissions (updated_at asc, id asc)
  where status in ('pending', 'publishing');

commit;
