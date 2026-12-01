-- The AI comparison of a set of paid matches (docs/18, section 7; backend/app/api/compare.py)
-- is kept like a report's chapters: once, with the order of one of the matches. Its id is
-- "compare." and a hash of the set, so the row holds no birth details and no names.

alter table sidera.report_chapters
  drop constraint report_chapters_chapter_id_check;

alter table sidera.report_chapters
  add constraint report_chapters_chapter_id_check
  check (chapter_id ~ '^(chart|match)\.[a-z]+$' or chapter_id ~ '^compare\.[0-9a-f]{24}$');
