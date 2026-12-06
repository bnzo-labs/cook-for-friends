import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_products_category" AS ENUM('cake', 'dessert');
  ALTER TABLE "products" ADD COLUMN "category" "enum_products_category" DEFAULT 'dessert' NOT NULL;
  ALTER TABLE "products" ADD COLUMN "price_from" numeric;
  ALTER TABLE "products" ADD COLUMN "technique_course_id" integer;
  ALTER TABLE "products" ADD COLUMN "sort_order" numeric DEFAULT 0;
  ALTER TABLE "products_locales" ADD COLUMN "tagline" varchar;
  ALTER TABLE "products" ADD CONSTRAINT "products_technique_course_id_courses_id_fk" FOREIGN KEY ("technique_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "products_category_idx" ON "products" USING btree ("category");
  CREATE INDEX "products_technique_course_idx" ON "products" USING btree ("technique_course_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" DROP CONSTRAINT "products_technique_course_id_courses_id_fk";
  
  DROP INDEX "products_category_idx";
  DROP INDEX "products_technique_course_idx";
  ALTER TABLE "products" DROP COLUMN "category";
  ALTER TABLE "products" DROP COLUMN "price_from";
  ALTER TABLE "products" DROP COLUMN "technique_course_id";
  ALTER TABLE "products" DROP COLUMN "sort_order";
  ALTER TABLE "products_locales" DROP COLUMN "tagline";
  DROP TYPE "public"."enum_products_category";`)
}
