-- Ṣarf (registry 0.3): a vocab entry keeps its facts in one map, the same `attr/…` → value pairs a
-- word carries. The verb form moves from three columns into it as a bāb id (patterns.yaml), keyed
-- by the vowel pair: simple_pattern n followed the old patterns.json order (1 نصر, 2 ضرب, 3 فتح,
-- 4 سمع, 5 كرم, 6 حسب); complex_form n is Form n.
ALTER TABLE "vocab_isms" ADD COLUMN "facts" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "vocab_particles" ADD COLUMN "facts" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "vocab_verbs" ADD COLUMN "facts" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "vocab_verbs" SET "facts" = "facts" || jsonb_build_object('attr/verb_form', CASE WHEN "form_kind" = 'complex' THEN 'bab/form_' || "complex_form" ELSE CASE "simple_pattern" WHEN 1 THEN 'bab/a_u' WHEN 2 THEN 'bab/a_i' WHEN 3 THEN 'bab/a_a' WHEN 4 THEN 'bab/i_a' WHEN 5 THEN 'bab/u_u' WHEN 6 THEN 'bab/i_i' END END) WHERE ("form_kind" = 'simple' AND "simple_pattern" BETWEEN 1 AND 6) OR ("form_kind" = 'complex' AND "complex_form" BETWEEN 2 AND 10);--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP CONSTRAINT "vocab_verbs_form_kind_check";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP CONSTRAINT "vocab_verbs_simple_pattern_range";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP CONSTRAINT "vocab_verbs_complex_form_range";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP CONSTRAINT "vocab_verbs_form_consistency";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP COLUMN "form_kind";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP COLUMN "simple_pattern";--> statement-breakpoint
ALTER TABLE "vocab_verbs" DROP COLUMN "complex_form";
