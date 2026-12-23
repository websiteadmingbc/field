-- New enum values cannot be used until this migration commits.
alter type public.conversation_kind add value if not exists 'group';
