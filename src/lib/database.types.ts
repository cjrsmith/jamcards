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
      account_profiles: {
        Row: { owner_id: string; avatar_path: string | null; avatar_updated_at: string | null; created_at: string; updated_at: string };
        Insert: { owner_id: string; avatar_path?: string | null; avatar_updated_at?: string | null; created_at?: string; updated_at?: string };
        Update: { owner_id?: string; avatar_path?: string | null; avatar_updated_at?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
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
          submissions_close_at_deadline: boolean;
          submission_policy_configured: boolean;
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
          submissions_close_at_deadline?: boolean;
          submission_policy_configured?: boolean;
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
          submissions_close_at_deadline?: boolean;
          submission_policy_configured?: boolean;
          status?: "draft" | "current" | "finalised" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attempt_games: {
        Row: { id: string; attempt_id: string; owner_id: string; slug: string; title: string; game_url: string; source_url: string | null; completed_on: string; description: string; thumbnail_url: string | null; submitted_at: string; published_at: string | null; unpublished_at: string | null; moderation_status: "visible" | "blocked"; content_version: number; updated_at: string };
        Insert: { id?: string; attempt_id: string; owner_id: string; slug: string; title: string; game_url: string; source_url?: string | null; completed_on: string; description: string; thumbnail_url?: string | null; submitted_at?: string; published_at?: string | null; unpublished_at?: string | null; moderation_status?: "visible" | "blocked"; content_version?: number; updated_at?: string };
        Update: { title?: string; game_url?: string; source_url?: string | null; completed_on?: string; description?: string; published_at?: string | null; unpublished_at?: string | null; moderation_status?: "visible" | "blocked"; content_version?: number; updated_at?: string };
        Relationships: [];
      };
      creator_handles: {
        Row: { handle: string; owner_id: string | null; claimed_at: string };
        Insert: { handle: string; owner_id?: string | null; claimed_at?: string };
        Update: { handle?: string; owner_id?: string | null; claimed_at?: string };
        Relationships: [];
      };
      creator_profiles: {
        Row: {
          owner_id: string;
          handle: string;
          display_name: string;
          bio: string | null;
          published_at: string | null;
          unpublished_at: string | null;
          moderation_status: "visible" | "blocked";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          owner_id: string;
          handle: string;
          display_name: string;
          bio?: string | null;
          published_at?: string | null;
          unpublished_at?: string | null;
          moderation_status?: "visible" | "blocked";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          owner_id?: string;
          handle?: string;
          display_name?: string;
          bio?: string | null;
          published_at?: string | null;
          unpublished_at?: string | null;
          moderation_status?: "visible" | "blocked";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      jam_attempts: {
        Row: { id: string; challenge_id: string; participant_id: string; status: "joined" | "left"; joined_at: string; left_at: string | null };
        Insert: { id?: string; challenge_id: string; participant_id: string; status?: "joined" | "left"; joined_at?: string; left_at?: string | null };
        Update: { status?: "joined" | "left"; left_at?: string | null };
        Relationships: [];
      };
      jamverse_publications: {
        Row: {
          challenge_id: string;
          owner_id: string;
          listed_at: string;
          unlisted_at: string | null;
          include_game: boolean;
          moderation_status: "visible" | "blocked";
        };
        Insert: {
          challenge_id: string;
          owner_id: string;
          listed_at?: string;
          unlisted_at?: string | null;
          include_game?: boolean;
          moderation_status?: "visible" | "blocked";
        };
        Update: {
          challenge_id?: string;
          owner_id?: string;
          listed_at?: string;
          unlisted_at?: string | null;
          include_game?: boolean;
          moderation_status?: "visible" | "blocked";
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
          content_version: number;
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
          content_version?: number;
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
          content_version?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_my_account_profile: { Args: Record<string, never>; Returns: Json };
      is_my_inactive_account_avatar_path: { Args: { p_name: string }; Returns: boolean };
      set_my_account_avatar: { Args: { p_avatar_path: string | null }; Returns: Json };
      submit_host_game: { Args: { p_challenge_id: string; p_title: string; p_game_url: string; p_source_url: string; p_completed_on: string; p_description: string; p_thumbnail_url: string; p_local_today?: string }; Returns: Json };
      get_public_jam_submissions: { Args: { p_slug: string; p_limit: number; p_offset: number }; Returns: Json };
      create_attempt_game: { Args: { p_jam_slug: string; p_title: string; p_game_url: string; p_source_url: string; p_completed_on: string; p_description: string; p_thumbnail_url: string; p_local_today?: string }; Returns: Json };
      set_attempt_game_publication: { Args: { p_jam_slug: string; p_published: boolean }; Returns: Json };
      get_my_attempt_game_context: { Args: { p_jam_slug: string }; Returns: Json };
      get_my_game_edit_context: { Args: { p_game_slug: string }; Returns: Json };
      update_owned_game: { Args: { p_game_slug: string; p_expected_content_version: number; p_title: string; p_game_url: string; p_source_url: string; p_completed_on: string; p_description: string; p_thumbnail_url: string; p_local_today?: string }; Returns: Json };
      get_public_game_page: { Args: { p_slug: string }; Returns: Json };
      get_public_creator_attempt_games: { Args: { p_handle: string; p_limit: number; p_offset: number }; Returns: Json };
      get_jam_participation_context: { Args: { p_slug: string }; Returns: Json };
      join_jam: { Args: { p_slug: string }; Returns: Json };
      leave_jam: { Args: { p_slug: string }; Returns: Json };
      get_my_jam_attempts: { Args: { p_limit: number; p_offset: number }; Returns: Json };
      get_my_creator_profile: { Args: Record<string, never>; Returns: Json };
      save_creator_profile: {
        Args: { p_handle: string; p_display_name: string; p_bio: string };
        Returns: Json;
      };
      set_creator_profile_publication: {
        Args: { p_published: boolean };
        Returns: Json;
      };
      get_public_creator_page: {
        Args: {
          p_handle: string;
          p_jam_limit: number;
          p_jam_offset: number;
          p_game_limit: number;
          p_game_offset: number;
        };
        Returns: Json;
      };
      finalise_current_jam: {
        Args: {
          p_challenge_id: string;
          p_expected_version: number;
          p_timer: Json | null;
          p_publish_to_jamverse: boolean;
          p_submissions_close_at_deadline: boolean;
        };
        Returns: Array<{
          id: string;
          slug: string;
          title: string;
          mode_id: string;
          cards: Json;
          discarded_cards: Json;
          timer: Json | null;
          status: string;
          rerolls_remaining: number;
          version: number;
          submissions_close_at_deadline: boolean;
          submission_policy_configured: boolean;
        }>;
      };
      set_jamverse_listing: {
        Args: { p_challenge_id: string; p_listed: boolean };
        Returns: string;
      };
      get_public_jamverse_directory: {
        Args: {
          p_state: string | null;
          p_mode_id: string | null;
          p_limit: number;
          p_offset: number;
        };
        Returns: Array<{
          jam_slug: string;
          jam_title: string;
          mode_id: string;
          cards: Json;
          starts_at: string | null;
          ends_at: string | null;
          directory_state: string;
          game_slug: string | null;
          game_title: string | null;
          game_completed_on: string | null;
          game_published_at: string | null;
        }>;
      };
      get_public_jamverse_page: {
        Args: {
          p_state: string | null;
          p_mode_id: string | null;
          p_limit: number;
          p_offset: number;
        };
        Returns: Json;
      };
      get_public_jamverse_boundary: {
        Args: { p_state: string | null; p_mode_id: string | null };
        Returns: Array<{
          evaluated_at: string;
          next_boundary_at: string | null;
        }>;
      };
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
          submissions_close_at_deadline: boolean;
          submission_policy_configured: boolean;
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
          submissions_close_at_deadline: boolean;
          submission_policy_configured: boolean;
        }>;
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
