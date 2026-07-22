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
          timer: Json | null;
          status: "draft" | "current" | "archived";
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
          timer?: Json | null;
          status?: "draft" | "current" | "archived";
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
          timer?: Json | null;
          status?: "draft" | "current" | "archived";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
