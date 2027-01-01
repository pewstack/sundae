ALTER TABLE "song_revision" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Use the same whitespace as String.trim() in chartMetadata, independent of database locale.
WITH whitespace AS (
  SELECT U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF' AS chars
)
UPDATE song_revision SET tags = ARRAY(
  SELECT DISTINCT tag
  FROM regexp_split_to_table(fields->>'chart', E'[\r\n]+') line
  CROSS JOIN LATERAL regexp_matches(line, format(
    '^[%1$s]*\{[%1$s]*(?:meta[:%1$s]+)?(?:tags|keywords)[:%1$s]+(.*)\}[%1$s]*$',
    whitespace.chars
  ), 'i') directive
  CROSS JOIN LATERAL unnest(string_to_array(directive[1], ',')) label
  CROSS JOIN LATERAL (SELECT btrim(label, whitespace.chars) AS tag) trimmed
  WHERE tag <> ''
) FROM whitespace WHERE fields->>'chart' ~* '(tags|keywords)';
