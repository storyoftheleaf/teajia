-- Clear the imported Mood and Experience on the 12 public teas that carried them
-- (Adrian, 2026-12-07: "delete all the imported mood experience on 12 teas because
-- nothing is actually in there"). Every one came with the first inventory sheet as
-- catalogue copy, not his tasting; the tea page stopped showing them in PR 887.
-- Rows changed: these 12 products and their tea_profiles rows; nothing else.
-- Before/after rows: /mnt/project-files/tea-page-notes/mood-experience-delete.md
UPDATE products SET mood = NULL, experience = NULL
WHERE id IN ('2e8d5029-03f7-4410-8481-8f2bb256ab86', '04729b3d-cf32-4bf8-b9a1-8695e247e403', '78bdc812-b5da-47fb-88a9-b8d9cb69ad3a', 'dfde3e28-c848-4116-ba2b-ea55590b0f1e', '3e29dc84-eb0d-4f18-bd71-702b18000b2a', 'c93e6e5a-cd4a-40a4-97e9-15fba5f6e251', 'b05e2498-389d-4663-ba1f-46a0eb4c1b11', '2a818fa4-8a3c-4dd2-baa3-f04795b0fc18', 'b742891e-c6b5-46b7-877b-e7b68391b51d', '30efe43d-7748-452c-9fb7-c04452a09cf3', '7871ff39-1980-4edc-b5cb-edebf5a62232', '2d489d83-99ce-4a0d-ad45-ddb4bf0430e5');
UPDATE tea_profiles SET mood = NULL, experience = NULL
WHERE id IN ('prof_2e8d5029-03f7-4410-8481-8f2bb256ab86', 'prof_04729b3d-cf32-4bf8-b9a1-8695e247e403', 'prof_78bdc812-b5da-47fb-88a9-b8d9cb69ad3a', 'prof_dfde3e28-c848-4116-ba2b-ea55590b0f1e', 'prof_3e29dc84-eb0d-4f18-bd71-702b18000b2a', 'prof_c93e6e5a-cd4a-40a4-97e9-15fba5f6e251', 'prof_b05e2498-389d-4663-ba1f-46a0eb4c1b11', 'prof_2a818fa4-8a3c-4dd2-baa3-f04795b0fc18', 'prof_b742891e-c6b5-46b7-877b-e7b68391b51d', 'prof_30efe43d-7748-452c-9fb7-c04452a09cf3', 'prof_7871ff39-1980-4edc-b5cb-edebf5a62232', 'prof_2d489d83-99ce-4a0d-ad45-ddb4bf0430e5');
