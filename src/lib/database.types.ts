export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      challenges: {
        Row: {
          id: string;
          slug: string;
          owner_id: string;
          title: string;
          mode_id: string;
          cards: Json;
          discarded_cards: Json;
          timer: Json | null;
          rerolls_remaining: number;
          version: number;
          status: "draft" | "current" | "finalised" | "archived";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          owner_id: string;
          title: string;
          mode_id: string;
          cards?: Json;
          discarded_cards?: Json;
          timer?: Json | null;
          rerolls_remaining?: number;
          version?: number;
          status?: "draft" | "current" | "finalised" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          owner_id?: string;
          title?: string;
          mode_id?: string;
          cards?: Json;
          discarded_cards?: Json;
          timer?: Json | null;
          rerolls_remaining?: number;
          version?: number;
          status?: "draft" | "current" | "finalised" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_public_jam: {
        Args: { p_slug: string };
        Returns: Array<{
          slug: string;
          title: string;
          mode_id: string;
          cards: Json;
          timer: Json | null;
          status: string;
          rerolls_remaining: number;
          version: number;
        }>;
      };
      get_featured_public_jam: {
        Args: { p_owner_id: string };
        Returns: Array<{
          slug: string;
          title: string;
          mode_id: string;
          cards: Json;
          timer: Json | null;
          status: string;
          rerolls_remaining: number;
          version: number;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
