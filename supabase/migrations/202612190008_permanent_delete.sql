begin;
alter table public.mail_actions drop constraint mail_actions_kind_check;
alter table public.mail_actions add constraint mail_actions_kind_check check(kind in (
  'send','reply','trash','restore','save_draft','update_draft','send_draft','permanent_delete'
));
alter table public.audit_log drop constraint audit_log_tool_name_check;
alter table public.audit_log add constraint audit_log_tool_name_check check(tool_name in (
  'search_emails','read_email','list_labels','list_drafts','read_draft',
  'prepare_email_action','get_email_action_status','execute_email_action','cancel_email_action',
  'send_email','reply_email','trash_email','restore_email','save_draft_email','update_draft_email','send_draft_email','permanent_delete_email'
));
commit;
