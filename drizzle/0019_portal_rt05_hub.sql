CREATE TABLE "portal_announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" text NOT NULL,
	"category" varchar(32) DEFAULT 'umum' NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"event_date" varchar(40),
	"created_by_account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_announcements_title_not_blank" CHECK (length(trim("portal_announcements"."title")) > 0),
	CONSTRAINT "portal_announcements_body_not_blank" CHECK (length(trim("portal_announcements"."body")) > 0),
	CONSTRAINT "portal_announcements_category_valid" CHECK ("portal_announcements"."category" in ('umum', 'ronda', 'kerja_bakti', 'darurat', 'keuangan'))
);
--> statement-breakpoint
CREATE TABLE "portal_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"role_label" varchar(120) NOT NULL,
	"category" varchar(32) DEFAULT 'pengurus' NOT NULL,
	"phone" varchar(40) NOT NULL,
	"whatsapp" varchar(40),
	"notes" varchar(240),
	"is_public" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_contacts_name_not_blank" CHECK (length(trim("portal_contacts"."name")) > 0),
	CONSTRAINT "portal_contacts_role_not_blank" CHECK (length(trim("portal_contacts"."role_label")) > 0),
	CONSTRAINT "portal_contacts_phone_not_blank" CHECK (length(trim("portal_contacts"."phone")) > 0),
	CONSTRAINT "portal_contacts_category_valid" CHECK ("portal_contacts"."category" in ('pengurus', 'keamanan', 'darurat', 'layanan'))
);
--> statement-breakpoint
CREATE TABLE "portal_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" varchar(280) NOT NULL,
	"url" text NOT NULL,
	"folder_name" varchar(60),
	"category" varchar(32) DEFAULT 'layanan' NOT NULL,
	"icon_key" varchar(32) DEFAULT 'globe' NOT NULL,
	"open_mode" varchar(16) DEFAULT 'new_tab' NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_links_title_not_blank" CHECK (length(trim("portal_links"."title")) > 0),
	CONSTRAINT "portal_links_description_not_blank" CHECK (length(trim("portal_links"."description")) > 0),
	CONSTRAINT "portal_links_url_not_blank" CHECK (length(trim("portal_links"."url")) > 0),
	CONSTRAINT "portal_links_category_valid" CHECK ("portal_links"."category" in ('layanan', 'laporan', 'keamanan', 'komunitas')),
	CONSTRAINT "portal_links_open_mode_valid" CHECK ("portal_links"."open_mode" in ('new_tab', 'embed'))
);
--> statement-breakpoint
CREATE TABLE "portal_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"portal_title" varchar(120) DEFAULT 'Portal RT.05' NOT NULL,
	"portal_subtitle" varchar(240) DEFAULT 'Cek iuran bulanan, pantau CCTV, dan informasi seputar RT' NOT NULL,
	"running_text" varchar(300),
	"running_text_enabled" boolean DEFAULT true NOT NULL,
	"cctv_url" text,
	"cctv_label" varchar(120) DEFAULT 'Portal CCTV RT.05' NOT NULL,
	"cctv_note" varchar(500),
	"cctv_embed_enabled" boolean DEFAULT true NOT NULL,
	"cctv_cameras" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by_account_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_settings_title_not_blank" CHECK (length(trim("portal_settings"."portal_title")) > 0),
	CONSTRAINT "portal_settings_subtitle_not_blank" CHECK (length(trim("portal_settings"."portal_subtitle")) > 0),
	CONSTRAINT "portal_settings_cctv_label_not_blank" CHECK (length(trim("portal_settings"."cctv_label")) > 0)
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"app_account_id" uuid NOT NULL,
	"household_id" uuid,
	"role" varchar(32) NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" varchar(240),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_not_blank" CHECK (length(trim("push_subscriptions"."endpoint")) > 0),
	CONSTRAINT "push_subscriptions_p256dh_not_blank" CHECK (length(trim("push_subscriptions"."p256dh")) > 0),
	CONSTRAINT "push_subscriptions_auth_not_blank" CHECK (length(trim("push_subscriptions"."auth")) > 0)
);
--> statement-breakpoint
CREATE TABLE "umkm_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" varchar(400),
	"price" integer NOT NULL,
	"unit_label" varchar(40),
	"image_data_url" text,
	"is_available" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "umkm_products_name_not_blank" CHECK (length(trim("umkm_products"."name")) > 0),
	CONSTRAINT "umkm_products_price_non_negative" CHECK ("umkm_products"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "umkm_shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rt_unit_id" uuid NOT NULL,
	"household_id" uuid NOT NULL,
	"owner_account_id" uuid,
	"slug" varchar(100) NOT NULL,
	"name" varchar(100) NOT NULL,
	"category" varchar(32) DEFAULT 'makanan' NOT NULL,
	"description" varchar(500) NOT NULL,
	"whatsapp" varchar(40) NOT NULL,
	"open_hours" varchar(120),
	"house_label" varchar(40) NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"is_hidden_by_chairman" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "umkm_shops_name_not_blank" CHECK (length(trim("umkm_shops"."name")) > 0),
	CONSTRAINT "umkm_shops_slug_not_blank" CHECK (length(trim("umkm_shops"."slug")) > 0),
	CONSTRAINT "umkm_shops_desc_not_blank" CHECK (length(trim("umkm_shops"."description")) > 0),
	CONSTRAINT "umkm_shops_wa_not_blank" CHECK (length(trim("umkm_shops"."whatsapp")) > 0),
	CONSTRAINT "umkm_shops_house_label_not_blank" CHECK (length(trim("umkm_shops"."house_label")) > 0),
	CONSTRAINT "umkm_shops_category_valid" CHECK ("umkm_shops"."category" in ('makanan', 'sembako', 'jasa', 'kerajinan', 'lainnya'))
);
--> statement-breakpoint
ALTER TABLE "portal_announcements" ADD CONSTRAINT "portal_announcements_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_announcements" ADD CONSTRAINT "portal_announcements_created_by_account_id_app_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "public"."app_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_contacts" ADD CONSTRAINT "portal_contacts_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_links" ADD CONSTRAINT "portal_links_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_settings" ADD CONSTRAINT "portal_settings_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_settings" ADD CONSTRAINT "portal_settings_updated_by_account_id_app_accounts_id_fk" FOREIGN KEY ("updated_by_account_id") REFERENCES "public"."app_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_app_account_id_app_accounts_id_fk" FOREIGN KEY ("app_account_id") REFERENCES "public"."app_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umkm_products" ADD CONSTRAINT "umkm_products_shop_id_umkm_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."umkm_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umkm_products" ADD CONSTRAINT "umkm_products_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umkm_shops" ADD CONSTRAINT "umkm_shops_rt_unit_id_rt_units_id_fk" FOREIGN KEY ("rt_unit_id") REFERENCES "public"."rt_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umkm_shops" ADD CONSTRAINT "umkm_shops_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "umkm_shops" ADD CONSTRAINT "umkm_shops_owner_account_id_app_accounts_id_fk" FOREIGN KEY ("owner_account_id") REFERENCES "public"."app_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portal_announcements_rt_order_idx" ON "portal_announcements" USING btree ("rt_unit_id","is_pinned","created_at");--> statement-breakpoint
CREATE INDEX "portal_contacts_rt_order_idx" ON "portal_contacts" USING btree ("rt_unit_id","sort_order","name");--> statement-breakpoint
CREATE INDEX "portal_links_rt_order_idx" ON "portal_links" USING btree ("rt_unit_id","sort_order","title");--> statement-breakpoint
CREATE UNIQUE INDEX "portal_settings_rt_uq" ON "portal_settings" USING btree ("rt_unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_uq" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_account_idx" ON "push_subscriptions" USING btree ("app_account_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_rt_role_idx" ON "push_subscriptions" USING btree ("rt_unit_id","role");--> statement-breakpoint
CREATE INDEX "umkm_products_shop_order_idx" ON "umkm_products" USING btree ("shop_id","sort_order","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "umkm_shops_rt_household_uq" ON "umkm_shops" USING btree ("rt_unit_id","household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "umkm_shops_rt_slug_uq" ON "umkm_shops" USING btree ("rt_unit_id","slug");--> statement-breakpoint
CREATE INDEX "umkm_shops_rt_visible_idx" ON "umkm_shops" USING btree ("rt_unit_id","is_hidden_by_chairman","is_open");