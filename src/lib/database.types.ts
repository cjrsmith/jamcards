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
      games: {
        Row: {
          id: string;
          challenge_id: string;
          owner_id: string;
          slug: string;
          title: string;
          game_url: string;
          source_url: string | null;
          completed_on: string;
          description: string;
          thumbnail_url: string | null;
          published_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          challenge_id: string;
          owner_id: string;
          slug: string;
          title: string;
          game_url: string;
          source_url?: string | null;
          completed_on: string;
          description: string;
          thumbnail_url?: string | null;
          published_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          challenge_id?: string;
          owner_id?: string;
          slug?: string;
          title?: string;
          game_url?: string;
          source_url?: string | null;
          completed_on?: string;
          description?: string;
          thumbnail_url?: string | null;
          published_at?: string;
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
      publish_game_submission: {
        Args: {
          p_challenge_id: string;
          p_title: string;
          p_game_url: string;
          p_source_url: string;
          p_completed_on: string;
          p_description: string;
          p_thumbnail_url: string;
        };
        Returns: Array<{ game_slug: string }>;
      };
      get_public_game: {
        Args: { p_slug: string };
        Returns: Array<{
          game_slug: string;
          game_title: string;
          game_url: string;
          source_url: string | null;
          completed_on: string;
          description: string;
          thumbnail_url: string | null;
          published_at: string;
          jam_slug: string;
          jam_title: string;
          mode_id: string;
          cards: Json;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
