import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_dessert_orders_status" AS ENUM('pending', 'paid', 'ready', 'completed', 'cancelled', 'refunded', 'expired');
  CREATE TYPE "public"."enum_dessert_orders_locale" AS ENUM('fr', 'en');
  CREATE TYPE "public"."enum_dessert_orders_method" AS ENUM('pickup', 'delivery');
  CREATE TABLE "dessert_orders_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"dessert_id" numeric NOT NULL,
  	"variant_id" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"flavour" varchar NOT NULL,
  	"size" varchar,
  	"unit_price" numeric NOT NULL,
  	"quantity" numeric NOT NULL
  );

  CREATE TABLE "dessert_orders_refunds" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"stripe_refund_id" varchar NOT NULL,
  	"amount" numeric NOT NULL,
  	"reason" varchar,
  	"date" timestamp(3) with time zone NOT NULL
  );

  CREATE TABLE "dessert_orders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" varchar,
  	"status" "enum_dessert_orders_status" NOT NULL,
  	"cart_token" varchar NOT NULL,
  	"reserved_until" timestamp(3) with time zone NOT NULL,
  	"name" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"locale" "enum_dessert_orders_locale" NOT NULL,
  	"method" "enum_dessert_orders_method" NOT NULL,
  	"date" varchar NOT NULL,
  	"window_key" varchar NOT NULL,
  	"window_label" varchar NOT NULL,
  	"window_start" varchar NOT NULL,
  	"window_end" varchar NOT NULL,
  	"pickup_address" varchar,
  	"address" varchar,
  	"postal_code" varchar,
  	"delivery_fee" numeric NOT NULL,
    "tax_gst" numeric NOT NULL,
    "tax_qst" numeric NOT NULL,
  	"total" numeric NOT NULL,
  	"stripe_checkout_session_id" varchar,
  	"stripe_payment_intent_id" varchar,
  	"stripe_invoice_id" varchar,
  	"invoice_pdf_url" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "dessert_orders_id" integer;
  ALTER TABLE "dessert_settings" ADD COLUMN "notify_email" varchar;
  ALTER TABLE "dessert_orders_lines" ADD CONSTRAINT "dessert_orders_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "dessert_orders_refunds" ADD CONSTRAINT "dessert_orders_refunds_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."dessert_orders"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "dessert_orders_lines_order_idx" ON "dessert_orders_lines" USING btree ("_order");
  CREATE INDEX "dessert_orders_lines_parent_id_idx" ON "dessert_orders_lines" USING btree ("_parent_id");
  CREATE INDEX "dessert_orders_refunds_order_idx" ON "dessert_orders_refunds" USING btree ("_order");
  CREATE INDEX "dessert_orders_refunds_parent_id_idx" ON "dessert_orders_refunds" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "dessert_orders_number_idx" ON "dessert_orders" USING btree ("number");
  CREATE INDEX "dessert_orders_status_idx" ON "dessert_orders" USING btree ("status");
  CREATE INDEX "dessert_orders_cart_token_idx" ON "dessert_orders" USING btree ("cart_token");
  CREATE INDEX "dessert_orders_date_idx" ON "dessert_orders" USING btree ("date");
  CREATE UNIQUE INDEX "dessert_orders_stripe_checkout_session_id_idx" ON "dessert_orders" USING btree ("stripe_checkout_session_id");
  CREATE UNIQUE INDEX "dessert_orders_stripe_payment_intent_id_idx" ON "dessert_orders" USING btree ("stripe_payment_intent_id");
  CREATE UNIQUE INDEX "dessert_orders_stripe_invoice_id_idx" ON "dessert_orders" USING btree ("stripe_invoice_id");
  CREATE INDEX "dessert_orders_updated_at_idx" ON "dessert_orders" USING btree ("updated_at");
  CREATE INDEX "dessert_orders_created_at_idx" ON "dessert_orders" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_dessert_orders_fk" FOREIGN KEY ("dessert_orders_id") REFERENCES "public"."dessert_orders"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_dessert_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("dessert_orders_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "dessert_orders_lines" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "dessert_orders_refunds" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "dessert_orders" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "dessert_orders_lines" CASCADE;
  DROP TABLE "dessert_orders_refunds" CASCADE;
  DROP TABLE "dessert_orders" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_dessert_orders_fk";

  DROP INDEX "payload_locked_documents_rels_dessert_orders_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "dessert_orders_id";
  ALTER TABLE "dessert_settings" DROP COLUMN "notify_email";
  DROP TYPE "public"."enum_dessert_orders_status";
  DROP TYPE "public"."enum_dessert_orders_locale";
  DROP TYPE "public"."enum_dessert_orders_method";`)
}
