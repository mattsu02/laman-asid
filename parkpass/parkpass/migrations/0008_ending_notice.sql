alter table applications
  add column if not exists ending_notice_sent boolean not null default false;
