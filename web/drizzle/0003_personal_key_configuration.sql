-- Riot credentials now come exclusively from RIOT_API_KEY on the server.
-- Preserve all player data and remove obsolete encrypted credentials only.
DELETE FROM app_meta WHERE key = 'riot_key';
