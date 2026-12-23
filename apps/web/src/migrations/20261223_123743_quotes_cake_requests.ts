import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_cake_requests_locale" AS ENUM('fr', 'en');
  CREATE TYPE "public"."enum_cake_requests_status" AS ENUM('new', 'quoted', 'won', 'lost');
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'cake-request-notify';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'cake-request-notify';
  CREATE TABLE "cake_request_photos" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"prefix" varchar DEFAULT 'cake-request-photos',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  CREATE TABLE "cake_requests" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"event_type" varchar NOT NULL,
  	"event_type_other" varchar,
  	"event_date" varchar NOT NULL,
  	"guests" numeric NOT NULL,
  	"idea" varchar NOT NULL,
  	"locale" "enum_cake_requests_locale" NOT NULL,
  	"status" "enum_cake_requests_status" DEFAULT 'new' NOT NULL,
  	"internal_notes" varchar,
  	"owner_sent" boolean,
  	"customer_sent" boolean,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cake_requests_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"cake_request_photos_id" integer
  );
  
  CREATE TABLE "cake_form_settings_event_types" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL
  );
  
  CREATE TABLE "cake_form_settings_event_types_locales" (
  	"label" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "cake_form_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"enabled" boolean DEFAULT false,
  	"notify_email" varchar,
  	"min_notice_days" numeric DEFAULT 7 NOT NULL,
  	"max_photos" numeric DEFAULT 3 NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "cake_form_settings_locales" (
  	"intro" varchar,
  	"confirmation_text" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "cake_requests_rels" ADD CONSTRAINT "cake_requests_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."cake_requests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cake_requests_rels" ADD CONSTRAINT "cake_requests_rels_cake_request_photos_fk" FOREIGN KEY ("cake_request_photos_id") REFERENCES "public"."cake_request_photos"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cake_form_settings_event_types" ADD CONSTRAINT "cake_form_settings_event_types_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cake_form_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cake_form_settings_event_types_locales" ADD CONSTRAINT "cake_form_settings_event_types_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cake_form_settings_event_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cake_form_settings_locales" ADD CONSTRAINT "cake_form_settings_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."cake_form_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "cake_request_photos_updated_at_idx" ON "cake_request_photos" USING btree ("updated_at");
  CREATE INDEX "cake_request_photos_created_at_idx" ON "cake_request_photos" USING btree ("created_at");
  CREATE UNIQUE INDEX "cake_request_photos_filename_idx" ON "cake_request_photos" USING btree ("filename");
  CREATE INDEX "cake_requests_updated_at_idx" ON "cake_requests" USING btree ("updated_at");
  CREATE INDEX "cake_requests_created_at_idx" ON "cake_requests" USING btree ("created_at");
  CREATE INDEX "cake_requests_rels_order_idx" ON "cake_requests_rels" USING btree ("order");
  CREATE INDEX "cake_requests_rels_parent_idx" ON "cake_requests_rels" USING btree ("parent_id");
  CREATE INDEX "cake_requests_rels_path_idx" ON "cake_requests_rels" USING btree ("path");
  CREATE INDEX "cake_requests_rels_cake_request_photos_id_idx" ON "cake_requests_rels" USING btree ("cake_request_photos_id");
  CREATE INDEX "cake_form_settings_event_types_order_idx" ON "cake_form_settings_event_types" USING btree ("_order");
  CREATE INDEX "cake_form_settings_event_types_parent_id_idx" ON "cake_form_settings_event_types" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "cake_form_settings_event_types_locales_locale_parent_id_uniq" ON "cake_form_settings_event_types_locales" USING btree ("_locale","_parent_id");
  CREATE UNIQUE INDEX "cake_form_settings_locales_locale_parent_id_unique" ON "cake_form_settings_locales" USING btree ("_locale","_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cake_request_photos" CASCADE;
  DROP TABLE "cake_requests" CASCADE;
  DROP TABLE "cake_requests_rels" CASCADE;
  DROP TABLE "cake_form_settings_event_types" CASCADE;
  DROP TABLE "cake_form_settings_event_types_locales" CASCADE;
  DROP TABLE "cake_form_settings" CASCADE;
  DROP TABLE "cake_form_settings_locales" CASCADE;
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'send-email', 'stripe-sync-course', 'stripe-sync-discount', 'session-cancel');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'send-email', 'stripe-sync-course', 'stripe-sync-discount', 'session-cancel');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP TYPE "public"."enum_cake_requests_locale";
  DROP TYPE "public"."enum_cake_requests_status";`)
}
