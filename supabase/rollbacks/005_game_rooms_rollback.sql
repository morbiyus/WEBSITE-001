-- =====================================================================
-- VAZEDGAME — ROLLBACK for 005_game_rooms
--
-- Removes online rooms (ALL ROOMS AND GAMES IN PROGRESS ARE DELETED), the
-- game server secret hash and the private schema, and hides the three
-- board games from the catalog (their rows stay, unpublished).
--
-- To undo only a bad app release, roll back the Vercel deployment and run
-- just the UPDATE at the end: the previous app ignores game_rooms, but it
-- has no pages for sahmat / nerd / domino.
-- Kept outside supabase/migrations so the GitHub integration never runs it.
-- =====================================================================
begin;
set local lock_timeout = '5s';

drop function if exists public.game_room_list(text);
drop function if exists public.game_room_save(text, uuid, integer, jsonb, text, jsonb);
drop function if exists public.game_room_get(text, uuid);
drop function if exists public.game_room_join(text, text);
drop function if exists public.game_room_create(text, text, text, jsonb);
drop function if exists private.room_json(public.game_rooms);
drop table if exists public.game_rooms;
drop function if exists private.require_game_secret(text);
drop table if exists private.app_secrets;
drop schema if exists private; -- fails (and rolls back) if something else lives there

update public.products set is_published = false where slug in ('sahmat', 'nerd', 'domino');

commit;
