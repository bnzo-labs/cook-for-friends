import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_desserts_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_dessert_settings_delivery_days" AS ENUM('0', '1', '2', '3', '4', '5', '6');
  CREATE TYPE "public"."enum_dessert_settings_pickup_days" AS ENUM('0', '1', '2', '3', '4', '5', '6');
  CREATE TABLE "dessert_flavours" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "dessert_flavours_locales" (
  	"name" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  CREATE TABLE "desserts_variants" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"flavour_id" integer NOT NULL,
  	"price" numeric NOT NULL,
  	"active" boolean DEFAULT true
  );

  CREATE TABLE "desserts_variants_locales" (
  	"size" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );

  CREATE TABLE "desserts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"status" "enum_desserts_status" DEFAULT 'draft' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "desserts_locales" (
  	"title" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"description" varchar NOT NULL,
  	"allergens" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  CREATE TABLE "desserts_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );

  CREATE TABLE "dessert_settings_delivery_days" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_dessert_settings_delivery_days",
  	"id" serial PRIMARY KEY NOT NULL
  );

  CREATE TABLE "dessert_settings_delivery_windows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"start" varchar NOT NULL,
  	"end" varchar NOT NULL
  );

  CREATE TABLE "dessert_settings_delivery_windows_locales" (
  	"label" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );

  CREATE TABLE "dessert_settings_pickup_days" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_dessert_settings_pickup_days",
  	"id" serial PRIMARY KEY NOT NULL
  );

  CREATE TABLE "dessert_settings_pickup_windows" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"start" varchar NOT NULL,
  	"end" varchar NOT NULL
  );

  CREATE TABLE "dessert_settings_pickup_windows_locales" (
  	"label" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );

  CREATE TABLE "dessert_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"ordering_open" boolean DEFAULT false,
  	"show_hours" boolean DEFAULT false,
  	"delivery_fee" numeric DEFAULT 1000 NOT NULL,
  	"notice_hours" numeric DEFAULT 48 NOT NULL,
  	"orders_per_window" numeric DEFAULT 10,
  	"minimum_order" numeric DEFAULT 0 NOT NULL,
  	"horizon_days" numeric DEFAULT 30 NOT NULL,
  	"refund_notice_hours" numeric DEFAULT 48 NOT NULL,
  	"dessert_tax_category" varchar,
  	"delivery_tax_category" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );

  CREATE TABLE "dessert_settings_locales" (
  	"pickup_address" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  CREATE TABLE "dessert_settings_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );

  ALTER TABLE "dessert_flavours_locales" ADD CONSTRAINT "dessert_flavours_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_flavours"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "desserts_variants" ADD CONSTRAINT "desserts_variants_flavour_id_dessert_flavours_id_fk" FOREIGN KEY ("flavour_id") REFERENCES "public"."dessert_flavours"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "desserts_variants" ADD CONSTRAINT "desserts_variants_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."desserts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "desserts_variants_locales" ADD CONSTRAINT "desserts_variants_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."desserts_variants"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "desserts_locales" ADD CONSTRAINT "desserts_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."desserts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "desserts_rels" ADD CONSTRAINT "desserts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."desserts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "desserts_rels" ADD CONSTRAINT "desserts_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_delivery_days" ADD CONSTRAINT "dessert_settings_delivery_days_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_delivery_windows" ADD CONSTRAINT "dessert_settings_delivery_windows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_delivery_windows_locales" ADD CONSTRAINT "dessert_settings_delivery_windows_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_settings_delivery_windows"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_pickup_days" ADD CONSTRAINT "dessert_settings_pickup_days_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_pickup_windows" ADD CONSTRAINT "dessert_settings_pickup_windows_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_pickup_windows_locales" ADD CONSTRAINT "dessert_settings_pickup_windows_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_settings_pickup_windows"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_locales" ADD CONSTRAINT "dessert_settings_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_settings_texts" ADD CONSTRAINT "dessert_settings_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."dessert_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "dessert_flavours_updated_at_idx" ON "dessert_flavours" USING btree ("updated_at");
  CREATE INDEX "dessert_flavours_created_at_idx" ON "dessert_flavours" USING btree ("created_at");
  CREATE UNIQUE INDEX "dessert_flavours_locales_locale_parent_id_unique" ON "dessert_flavours_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "desserts_variants_order_idx" ON "desserts_variants" USING btree ("_order");
  CREATE INDEX "desserts_variants_parent_id_idx" ON "desserts_variants" USING btree ("_parent_id");
  CREATE INDEX "desserts_variants_flavour_idx" ON "desserts_variants" USING btree ("flavour_id");
  CREATE UNIQUE INDEX "desserts_variants_locales_locale_parent_id_unique" ON "desserts_variants_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "desserts_updated_at_idx" ON "desserts" USING btree ("updated_at");
  CREATE INDEX "desserts_created_at_idx" ON "desserts" USING btree ("created_at");
  CREATE UNIQUE INDEX "desserts_slug_idx" ON "desserts_locales" USING btree ("slug","_locale");
  CREATE UNIQUE INDEX "desserts_locales_locale_parent_id_unique" ON "desserts_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "desserts_rels_order_idx" ON "desserts_rels" USING btree ("order");
  CREATE INDEX "desserts_rels_parent_idx" ON "desserts_rels" USING btree ("parent_id");
  CREATE INDEX "desserts_rels_path_idx" ON "desserts_rels" USING btree ("path");
  CREATE INDEX "desserts_rels_media_id_idx" ON "desserts_rels" USING btree ("media_id");
  CREATE INDEX "dessert_settings_delivery_days_order_idx" ON "dessert_settings_delivery_days" USING btree ("order");
  CREATE INDEX "dessert_settings_delivery_days_parent_idx" ON "dessert_settings_delivery_days" USING btree ("parent_id");
  CREATE INDEX "dessert_settings_delivery_windows_order_idx" ON "dessert_settings_delivery_windows" USING btree ("_order");
  CREATE INDEX "dessert_settings_delivery_windows_parent_id_idx" ON "dessert_settings_delivery_windows" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "dessert_settings_delivery_windows_locales_locale_parent_id_u" ON "dessert_settings_delivery_windows_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "dessert_settings_pickup_days_order_idx" ON "dessert_settings_pickup_days" USING btree ("order");
  CREATE INDEX "dessert_settings_pickup_days_parent_idx" ON "dessert_settings_pickup_days" USING btree ("parent_id");
  CREATE INDEX "dessert_settings_pickup_windows_order_idx" ON "dessert_settings_pickup_windows" USING btree ("_order");
  CREATE INDEX "dessert_settings_pickup_windows_parent_id_idx" ON "dessert_settings_pickup_windows" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "dessert_settings_pickup_windows_locales_locale_parent_id_uni" ON "dessert_settings_pickup_windows_locales" USING btree ("_locale","_parent_id");
  CREATE UNIQUE INDEX "dessert_settings_locales_locale_parent_id_unique" ON "dessert_settings_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "dessert_settings_texts_order_parent" ON "dessert_settings_texts" USING btree ("order","parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "dessert_flavours" CASCADE;
  DROP TABLE "dessert_flavours_locales" CASCADE;
  DROP TABLE "desserts_variants" CASCADE;
  DROP TABLE "desserts_variants_locales" CASCADE;
  DROP TABLE "desserts" CASCADE;
  DROP TABLE "desserts_locales" CASCADE;
  DROP TABLE "desserts_rels" CASCADE;
  DROP TABLE "dessert_settings_delivery_days" CASCADE;
  DROP TABLE "dessert_settings_delivery_windows" CASCADE;
  DROP TABLE "dessert_settings_delivery_windows_locales" CASCADE;
  DROP TABLE "dessert_settings_pickup_days" CASCADE;
  DROP TABLE "dessert_settings_pickup_windows" CASCADE;
  DROP TABLE "dessert_settings_pickup_windows_locales" CASCADE;
  DROP TABLE "dessert_settings" CASCADE;
  DROP TABLE "dessert_settings_locales" CASCADE;
  DROP TABLE "dessert_settings_texts" CASCADE;
  DROP TYPE "public"."enum_desserts_status";
  DROP TYPE "public"."enum_dessert_settings_delivery_days";
  DROP TYPE "public"."enum_dessert_settings_pickup_days";`)
}
