CREATE TABLE stores (
	id uuid PRIMARY KEY,
	cnpj varchar(14) NOT NULL UNIQUE,
	legal_name varchar(200) NOT NULL,
	trade_name varchar(200),
	state char(2),
	city varchar(120),
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT stores_cnpj_format CHECK (cnpj ~ '^[0-9]{14}$')
);

CREATE TABLE products (
	id uuid PRIMARY KEY,
	canonical_name varchar(300) NOT NULL,
	brand varchar(160),
	variant varchar(80) NOT NULL,
	net_quantity numeric(16, 6),
	net_unit varchar(8),
	package_count integer NOT NULL DEFAULT 1,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT products_net_quantity_positive CHECK (net_quantity IS NULL OR net_quantity > 0),
	CONSTRAINT products_net_unit_valid CHECK (net_unit IS NULL OR net_unit IN ('KG', 'L', 'UN')),
	CONSTRAINT products_net_quantity_unit_pair CHECK ((net_quantity IS NULL) = (net_unit IS NULL)),
	CONSTRAINT products_package_count_positive CHECK (package_count > 0)
);

CREATE INDEX products_canonical_name_trgm_idx ON products USING gin (canonical_name gin_trgm_ops);

CREATE TABLE product_identifiers (
	id uuid PRIMARY KEY,
	product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
	store_id uuid REFERENCES stores (id) ON DELETE RESTRICT,
	identifier_type varchar(16) NOT NULL,
	identifier_value varchar(255) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT product_identifiers_type_valid CHECK (identifier_type IN ('GTIN', 'STORE_CODE', 'ALIAS')),
	CONSTRAINT product_identifiers_value_nonempty CHECK (btrim(identifier_value) <> ''),
	CONSTRAINT product_identifiers_store_code_scoped CHECK (identifier_type <> 'STORE_CODE' OR store_id IS NOT NULL),
	CONSTRAINT product_identifiers_gtin_global CHECK (identifier_type <> 'GTIN' OR store_id IS NULL)
);

CREATE UNIQUE INDEX product_identifiers_gtin_uq ON product_identifiers (identifier_value)
	WHERE identifier_type = 'GTIN';
CREATE UNIQUE INDEX product_identifiers_store_code_uq ON product_identifiers (store_id, identifier_value)
	WHERE identifier_type = 'STORE_CODE';
CREATE INDEX product_identifiers_lookup_idx ON product_identifiers (identifier_type, identifier_value);

-- This ownerless registry preserves global deduplication after personal history is deleted.
CREATE TABLE nfce_import_registry (
	id uuid PRIMARY KEY,
	access_key_fingerprint bytea NOT NULL UNIQUE,
	first_imported_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT nfce_import_registry_fingerprint_length CHECK (octet_length(access_key_fingerprint) = 32)
);

CREATE TABLE invoices (
	id uuid PRIMARY KEY,
	import_registry_id uuid NOT NULL UNIQUE REFERENCES nfce_import_registry (id) ON DELETE RESTRICT,
	owner_uid varchar(128) NOT NULL,
	store_id uuid REFERENCES stores (id) ON DELETE SET NULL,
	purchased_at timestamptz,
	total_amount numeric(14, 2) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT invoices_total_nonnegative CHECK (total_amount >= 0)
);

CREATE INDEX invoices_owner_purchased_idx ON invoices (owner_uid, purchased_at DESC);

CREATE TABLE invoice_items (
	id uuid PRIMARY KEY,
	invoice_id uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
	item_number integer NOT NULL,
	product_id uuid REFERENCES products (id) ON DELETE SET NULL,
	store_product_code varchar(100),
	gtin varchar(14),
	description varchar(500) NOT NULL,
	quantity numeric(16, 6) NOT NULL,
	unit varchar(16) NOT NULL,
	total_amount numeric(14, 2) NOT NULL,
	CONSTRAINT invoice_items_number_positive CHECK (item_number > 0),
	CONSTRAINT invoice_items_quantity_positive CHECK (quantity > 0),
	CONSTRAINT invoice_items_total_nonnegative CHECK (total_amount >= 0),
	CONSTRAINT invoice_items_per_invoice_uq UNIQUE (invoice_id, item_number)
);

CREATE TABLE fiscal_documents (
	invoice_id uuid PRIMARY KEY REFERENCES invoices (id) ON DELETE CASCADE,
	document_format varchar(8) NOT NULL,
	ciphertext bytea NOT NULL,
	nonce bytea NOT NULL,
	encryption_key_version varchar(100) NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	CONSTRAINT fiscal_documents_format_valid CHECK (document_format IN ('XML', 'HTML')),
	CONSTRAINT fiscal_documents_ciphertext_nonempty CHECK (octet_length(ciphertext) > 0),
	CONSTRAINT fiscal_documents_nonce_length CHECK (octet_length(nonce) = 12)
);

-- Deliberately references the global registry, not invoices, so account deletion preserves shared prices.
CREATE TABLE product_price_observations (
	id uuid PRIMARY KEY,
	import_registry_id uuid NOT NULL REFERENCES nfce_import_registry (id) ON DELETE RESTRICT,
	item_number integer NOT NULL,
	product_id uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
	store_id uuid REFERENCES stores (id) ON DELETE SET NULL,
	observed_at timestamptz NOT NULL,
	quantity numeric(16, 6) NOT NULL,
	unit varchar(16) NOT NULL,
	total_amount numeric(14, 2) NOT NULL,
	unit_price numeric(18, 6) GENERATED ALWAYS AS (total_amount / quantity) STORED,
	unit_price_kind varchar(16) NOT NULL DEFAULT 'DERIVED',
	normalized_quantity numeric(16, 6),
	normalized_unit varchar(8),
	normalized_unit_price numeric(18, 6) GENERATED ALWAYS AS (total_amount / normalized_quantity) STORED,
	CONSTRAINT product_price_observations_item_positive CHECK (item_number > 0),
	CONSTRAINT product_price_observations_quantity_positive CHECK (quantity > 0),
	CONSTRAINT product_price_observations_total_nonnegative CHECK (total_amount >= 0),
	CONSTRAINT product_price_observations_unit_price_derived CHECK (unit_price_kind = 'DERIVED'),
	CONSTRAINT product_price_observations_normalized_quantity_positive CHECK (normalized_quantity IS NULL OR normalized_quantity > 0),
	CONSTRAINT product_price_observations_normalized_unit_valid CHECK (normalized_unit IS NULL OR normalized_unit IN ('KG', 'L', 'UN')),
	CONSTRAINT product_price_observations_normalized_pair CHECK ((normalized_quantity IS NULL) = (normalized_unit IS NULL)),
	CONSTRAINT product_price_observations_source_item_uq UNIQUE (import_registry_id, item_number)
);

CREATE INDEX product_price_observations_product_time_idx
	ON product_price_observations (product_id, observed_at DESC);
CREATE INDEX product_price_observations_store_product_time_idx
	ON product_price_observations (store_id, product_id, observed_at DESC);