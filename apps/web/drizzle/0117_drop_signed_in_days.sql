-- Profile no longer shows Days signed in, so the app stops recording
-- signed-in visits and drops the dates it recorded.
DROP TABLE "signed_in_days" CASCADE;