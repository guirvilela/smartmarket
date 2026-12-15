export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      household_invites: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          household_id: string;
          used_at: string | null;
          used_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          household_id: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          household_id?: string;
          used_at?: string | null;
          used_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'household_invites_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      household_members: {
        Row: {
          household_id: string;
          joined_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          joined_at?: string;
          role: string;
          user_id: string;
        };
        Update: {
          household_id?: string;
          joined_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'household_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      households: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoice_fingerprints: {
        Row: {
          fingerprint: string;
          first_imported_at: string;
        };
        ComputedFields: never;
        Insert: {
          fingerprint: string;
          first_imported_at?: string;
        };
        Update: {
          fingerprint?: string;
          first_imported_at?: string;
        };
        Relationships: [];
      };
      invoice_items: {
        Row: {
          description: string;
          gtin: string | null;
          id: string;
          invoice_id: string;
          line_number: number;
          match_confidence: number | null;
          match_method: string | null;
          product_id: string | null;
          quantity: number;
          store_code: string | null;
          total_amount: number;
          unit: string;
          unit_price: number;
          unit_price_source: string;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          gtin?: string | null;
          id?: string;
          invoice_id: string;
          line_number: number;
          match_confidence?: number | null;
          match_method?: string | null;
          product_id?: string | null;
          quantity: number;
          store_code?: string | null;
          total_amount: number;
          unit: string;
          unit_price: number;
          unit_price_source: string;
        };
        Update: {
          description?: string;
          gtin?: string | null;
          id?: string;
          invoice_id?: string;
          line_number?: number;
          match_confidence?: number | null;
          match_method?: string | null;
          product_id?: string | null;
          quantity?: number;
          store_code?: string | null;
          total_amount?: number;
          unit?: string;
          unit_price?: number;
          unit_price_source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_items_invoice_id_fkey';
            columns: ['invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_items_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      invoices: {
        Row: {
          access_key: string;
          created_at: string;
          discount_amount: number;
          document_path: string | null;
          environment: string;
          household_id: string;
          id: string;
          imported_by: string | null;
          issued_at: string;
          issued_at_source: string;
          items_count: number;
          items_total: number;
          other_amount: number;
          source: string;
          store_id: string;
          total_amount: number;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          access_key: string;
          created_at?: string;
          discount_amount?: number;
          document_path?: string | null;
          environment?: string;
          household_id: string;
          id?: string;
          imported_by?: string | null;
          issued_at: string;
          issued_at_source: string;
          items_count: number;
          items_total: number;
          other_amount?: number;
          source: string;
          store_id: string;
          total_amount: number;
          visibility?: string;
        };
        Update: {
          access_key?: string;
          created_at?: string;
          discount_amount?: number;
          document_path?: string | null;
          environment?: string;
          household_id?: string;
          id?: string;
          imported_by?: string | null;
          issued_at?: string;
          issued_at_source?: string;
          items_count?: number;
          items_total?: number;
          other_amount?: number;
          source?: string;
          store_id?: string;
          total_amount?: number;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invoices_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_imported_by_fkey';
            columns: ['imported_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_store_id_fkey';
            columns: ['store_id'];
            isOneToOne: false;
            referencedRelation: 'stores';
            referencedColumns: ['id'];
          },
        ];
      };
      price_records: {
        Row: {
          base_unit: string;
          base_unit_price: number;
          created_at: string;
          id: string;
          observed_at: string;
          product_id: string;
          store_id: string;
          unit: string;
          unit_price: number;
          unit_price_source: string;
        };
        ComputedFields: never;
        Insert: {
          base_unit: string;
          base_unit_price: number;
          created_at?: string;
          id?: string;
          observed_at: string;
          product_id: string;
          store_id: string;
          unit: string;
          unit_price: number;
          unit_price_source: string;
        };
        Update: {
          base_unit?: string;
          base_unit_price?: number;
          created_at?: string;
          id?: string;
          observed_at?: string;
          product_id?: string;
          store_id?: string;
          unit?: string;
          unit_price?: number;
          unit_price_source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'price_records_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_records_store_id_fkey';
            columns: ['store_id'];
            isOneToOne: false;
            referencedRelation: 'stores';
            referencedColumns: ['id'];
          },
        ];
      };
      product_aliases: {
        Row: {
          created_at: string;
          created_by: string | null;
          normalized_alias: string;
          product_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          normalized_alias: string;
          product_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          normalized_alias?: string;
          product_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'product_aliases_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      products: {
        Row: {
          base_quantity: number | null;
          base_unit: string | null;
          created_at: string;
          created_by: string | null;
          gtin: string | null;
          id: string;
          image_path: string | null;
          image_updated_at: string | null;
          image_updated_by: string | null;
          name: string;
          normalized_name: string;
          package_quantity: number | null;
          package_unit: string | null;
          updated_at: string;
          variant: string | null;
        };
        ComputedFields: never;
        Insert: {
          base_quantity?: number | null;
          base_unit?: string | null;
          created_at?: string;
          created_by?: string | null;
          gtin?: string | null;
          id?: string;
          image_path?: string | null;
          image_updated_at?: string | null;
          image_updated_by?: string | null;
          name: string;
          normalized_name: string;
          package_quantity?: number | null;
          package_unit?: string | null;
          updated_at?: string;
          variant?: string | null;
        };
        Update: {
          base_quantity?: number | null;
          base_unit?: string | null;
          created_at?: string;
          created_by?: string | null;
          gtin?: string | null;
          id?: string;
          image_path?: string | null;
          image_updated_at?: string | null;
          image_updated_by?: string | null;
          name?: string;
          normalized_name?: string;
          package_quantity?: number | null;
          package_unit?: string | null;
          updated_at?: string;
          variant?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          role: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          role?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shopping_list_items: {
        Row: {
          checked: boolean;
          created_at: string;
          description: string;
          id: string;
          list_id: string;
          position: number;
          product_id: string | null;
          quantity: number;
          unit: string | null;
        };
        ComputedFields: never;
        Insert: {
          checked?: boolean;
          created_at?: string;
          description: string;
          id?: string;
          list_id: string;
          position?: number;
          product_id?: string | null;
          quantity?: number;
          unit?: string | null;
        };
        Update: {
          checked?: boolean;
          created_at?: string;
          description?: string;
          id?: string;
          list_id?: string;
          position?: number;
          product_id?: string | null;
          quantity?: number;
          unit?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_list_items_list_id_fkey';
            columns: ['list_id'];
            isOneToOne: false;
            referencedRelation: 'shopping_lists';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shopping_list_items_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      shopping_lists: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          name: string;
          updated_at: string;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id: string;
          id?: string;
          name: string;
          updated_at?: string;
          visibility?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          name?: string;
          updated_at?: string;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shopping_lists_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      store_product_codes: {
        Row: {
          code: string;
          last_description: string | null;
          product_id: string;
          store_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          last_description?: string | null;
          product_id: string;
          store_id: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          last_description?: string | null;
          product_id?: string;
          store_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'store_product_codes_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'store_product_codes_store_id_fkey';
            columns: ['store_id'];
            isOneToOne: false;
            referencedRelation: 'stores';
            referencedColumns: ['id'];
          },
        ];
      };
      stores: {
        Row: {
          category: string | null;
          city: string | null;
          cnae_code: string | null;
          cnae_description: string | null;
          cnpj: string;
          created_at: string;
          display_name: string | null;
          enriched_at: string | null;
          id: string;
          legal_name: string;
          neighborhood: string | null;
          number: string | null;
          postal_code: string | null;
          source: string;
          street: string | null;
          trade_name: string | null;
          uf: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          city?: string | null;
          cnae_code?: string | null;
          cnae_description?: string | null;
          cnpj: string;
          created_at?: string;
          display_name?: string | null;
          enriched_at?: string | null;
          id?: string;
          legal_name: string;
          neighborhood?: string | null;
          number?: string | null;
          postal_code?: string | null;
          source: string;
          street?: string | null;
          trade_name?: string | null;
          uf?: string | null;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          city?: string | null;
          cnae_code?: string | null;
          cnae_description?: string | null;
          cnpj?: string;
          created_at?: string;
          display_name?: string | null;
          enriched_at?: string | null;
          id?: string;
          legal_name?: string;
          neighborhood?: string | null;
          number?: string | null;
          postal_code?: string | null;
          source?: string;
          street?: string | null;
          trade_name?: string | null;
          uf?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      product_latest_store_prices: {
        Row: {
          base_unit: string | null;
          base_unit_price: number | null;
          observed_at: string | null;
          product_id: string | null;
          product_image_path: string | null;
          product_name: string | null;
          product_package_quantity: number | null;
          product_package_unit: string | null;
          store_category: string | null;
          store_city: string | null;
          store_id: string | null;
          store_name: string | null;
          store_uf: string | null;
          unit: string | null;
          unit_price: number | null;
          unit_price_source: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'price_records_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_records_store_id_fkey';
            columns: ['store_id'];
            isOneToOne: false;
            referencedRelation: 'stores';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      compare_shopping_list: {
        Args: { p_days?: number; p_list_id: string };
        Returns: {
          covered_items: number;
          estimated_total: number;
          missing_items: number;
          store_id: string;
          store_name: string;
          total_items: number;
        }[];
      };
      create_household_invite: {
        Args: { p_household_id: string };
        Returns: {
          code: string;
          expires_at: string;
        }[];
      };
      enrich_store: {
        Args: { p_cnpj: string; p_data: Json };
        Returns: undefined;
      };
      household_stores: {
        Args: { p_household_id: string };
        Returns: {
          last_purchase_at: string;
          priced_products: number;
          purchases: number;
          store_category: string;
          store_city: string;
          store_id: string;
          store_name: string;
          store_neighborhood: string;
          store_number: string;
          store_street: string;
          store_uf: string;
        }[];
      };
      household_summary: { Args: { p_household_id: string }; Returns: Json };
      import_invoice: { Args: { p: Json }; Returns: Json };
      join_household: { Args: { p_code: string }; Returns: string };
      leave_household: { Args: { p_household_id: string }; Returns: string };
      product_stats: {
        Args: { p_days?: number; p_product_id: string };
        Returns: Json;
      };
      rename_household: {
        Args: { p_household_id: string; p_name: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'households';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rename_store: {
        Args: { p_display_name: string; p_store_id: string };
        Returns: {
          category: string | null;
          city: string | null;
          cnae_code: string | null;
          cnae_description: string | null;
          cnpj: string;
          created_at: string;
          display_name: string | null;
          enriched_at: string | null;
          id: string;
          legal_name: string;
          neighborhood: string | null;
          number: string | null;
          postal_code: string | null;
          source: string;
          street: string | null;
          trade_name: string | null;
          uf: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'stores';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_product_image: {
        Args: { p_path: string; p_product_id: string };
        Returns: {
          base_quantity: number | null;
          base_unit: string | null;
          created_at: string;
          created_by: string | null;
          gtin: string | null;
          id: string;
          image_path: string | null;
          image_updated_at: string | null;
          image_updated_by: string | null;
          name: string;
          normalized_name: string;
          package_quantity: number | null;
          package_unit: string | null;
          updated_at: string;
          variant: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'products';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      suggest_list_products: {
        Args: { p_limit?: number; p_list_id: string };
        Returns: {
          in_other_lists: number;
          last_seen_at: string;
          product_id: string;
          product_name: string;
          purchases: number;
          unit: string;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
