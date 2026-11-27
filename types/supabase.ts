// Generated from the local stack: npx supabase@2 gen types typescript --local > types/supabase.ts
// then formatted with `npx oxfmt types/supabase.ts`. Do not edit by hand; regenerate after a migration.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string;
          admin_id: string | null;
          created_at: string;
          entity: string;
          entity_id: string | null;
          id: number;
          summary: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_id?: string | null;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          id?: number;
          summary?: string | null;
        };
        Update: {
          action?: string;
          admin_id?: string | null;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          id?: number;
          summary?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_admin_id_fkey";
            columns: ["admin_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_requests: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          kind: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          kind?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      app_config: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      badges: {
        Row: {
          category: string;
          code: string;
          description: string | null;
          franchise_id: number | null;
          icon: string | null;
          id: number;
          name: string;
          rule: NonNullable<Json>;
          sort_order: number | null;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          code: string;
          description?: string | null;
          franchise_id?: number | null;
          icon?: string | null;
          id?: number;
          name: string;
          rule: NonNullable<Json>;
          sort_order?: number | null;
          xp?: number;
        };
        Update: {
          category?: string;
          code?: string;
          description?: string | null;
          franchise_id?: number | null;
          icon?: string | null;
          id?: number;
          name?: string;
          rule?: NonNullable<Json>;
          sort_order?: number | null;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "badges_franchise_id_fkey";
            columns: ["franchise_id"];
            isOneToOne: false;
            referencedRelation: "franchises";
            referencedColumns: ["id"];
          },
        ];
      };
      collectibles: {
        Row: {
          code: string;
          colour: string;
          created_at: string;
          enabled: boolean;
          franchise_id: number;
          model_node: string;
          model_url: string;
          names: NonNullable<Json>;
          placement_area: string | null;
          placement_mode: string;
          placement_slot: string | null;
          set_code: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          colour: string;
          created_at?: string;
          enabled?: boolean;
          franchise_id: number;
          model_node: string;
          model_url: string;
          names: NonNullable<Json>;
          placement_area?: string | null;
          placement_mode?: string;
          placement_slot?: string | null;
          set_code: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          colour?: string;
          created_at?: string;
          enabled?: boolean;
          franchise_id?: number;
          model_node?: string;
          model_url?: string;
          names?: NonNullable<Json>;
          placement_area?: string | null;
          placement_mode?: string;
          placement_slot?: string | null;
          set_code?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collectibles_franchise_id_fkey";
            columns: ["franchise_id"];
            isOneToOne: false;
            referencedRelation: "franchises";
            referencedColumns: ["id"];
          },
        ];
      };
      context_summaries: {
        Row: {
          id: number;
          key_characters: Json | null;
          key_events: Json | null;
          prerequisite_title_ids: Json | null;
          spoiler_level: string;
          status: string;
          summary_text: string | null;
          title_id: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: number;
          key_characters?: Json | null;
          key_events?: Json | null;
          prerequisite_title_ids?: Json | null;
          spoiler_level?: string;
          status?: string;
          summary_text?: string | null;
          title_id: number;
          updated_at?: string;
        };
        Update: {
          id?: number;
          key_characters?: Json | null;
          key_events?: Json | null;
          prerequisite_title_ids?: Json | null;
          spoiler_level?: string;
          status?: string;
          summary_text?: string | null;
          title_id?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "context_summaries_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      easter_egg_discoveries: {
        Row: {
          code: string;
          count: number;
          found_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          count?: number;
          found_at?: string;
          user_id: string;
        };
        Update: {
          code?: string;
          count?: number;
          found_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "easter_egg_discoveries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      franchises: {
        Row: {
          code: string;
          color_accent: string | null;
          color_primary: string | null;
          description: string | null;
          id: number;
          name: string;
          slug: string;
          sort_order: number | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          color_accent?: string | null;
          color_primary?: string | null;
          description?: string | null;
          id?: number;
          name: string;
          slug: string;
          sort_order?: number | null;
        };
        Update: {
          code?: string;
          color_accent?: string | null;
          color_primary?: string | null;
          description?: string | null;
          id?: number;
          name?: string;
          slug?: string;
          sort_order?: number | null;
        };
        Relationships: [];
      };
      friends: {
        Row: {
          created_at: string | null;
          friend_id: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          friend_id: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          friend_id?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friends_friend_id_fkey";
            columns: ["friend_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friends_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      generated_recaps: {
        Row: {
          content: NonNullable<Json>;
          created_at: string;
          gap_hash: string;
          id: number;
          locale: string;
          mode: string;
          model: string | null;
          scope: string;
          spoiler_level: string;
          title_id: number;
        };
        ComputedFields: never;
        Insert: {
          content: NonNullable<Json>;
          created_at?: string;
          gap_hash: string;
          id?: number;
          locale: string;
          mode: string;
          model?: string | null;
          scope?: string;
          spoiler_level?: string;
          title_id: number;
        };
        Update: {
          content?: NonNullable<Json>;
          created_at?: string;
          gap_hash?: string;
          id?: number;
          locale?: string;
          mode?: string;
          model?: string | null;
          scope?: string;
          spoiler_level?: string;
          title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "generated_recaps_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      locations: {
        Row: {
          code: string;
          color: string | null;
          description: string | null;
          description_safe: string | null;
          id: number;
          lat: number | null;
          lng: number | null;
          name: string;
          parent_code: string | null;
          position_x: number | null;
          position_y: number | null;
          position_z: number | null;
          radius: number | null;
          spoiler_after_title_id: number | null;
          type: string;
          universe_code: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          color?: string | null;
          description?: string | null;
          description_safe?: string | null;
          id?: number;
          lat?: number | null;
          lng?: number | null;
          name: string;
          parent_code?: string | null;
          position_x?: number | null;
          position_y?: number | null;
          position_z?: number | null;
          radius?: number | null;
          spoiler_after_title_id?: number | null;
          type: string;
          universe_code?: string | null;
        };
        Update: {
          code?: string;
          color?: string | null;
          description?: string | null;
          description_safe?: string | null;
          id?: number;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          parent_code?: string | null;
          position_x?: number | null;
          position_y?: number | null;
          position_z?: number | null;
          radius?: number | null;
          spoiler_after_title_id?: number | null;
          type?: string;
          universe_code?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "locations_spoiler_after_title_id_fkey";
            columns: ["spoiler_after_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          badge_level: boolean;
          friend: boolean;
          new_release: boolean;
          plan_reminder: boolean;
          push_enabled: boolean;
          quiet_hours_end: string | null;
          quiet_hours_start: string | null;
          quiz: boolean;
          ticket_available: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          badge_level?: boolean;
          friend?: boolean;
          new_release?: boolean;
          plan_reminder?: boolean;
          push_enabled?: boolean;
          quiet_hours_end?: string | null;
          quiet_hours_start?: string | null;
          quiz?: boolean;
          ticket_available?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          badge_level?: boolean;
          friend?: boolean;
          new_release?: boolean;
          plan_reminder?: boolean;
          push_enabled?: boolean;
          quiet_hours_end?: string | null;
          quiet_hours_start?: string | null;
          quiz?: boolean;
          ticket_available?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string | null;
          data: Json | null;
          id: number;
          message: string | null;
          read: boolean;
          title: string | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          data?: Json | null;
          id?: number;
          message?: string | null;
          read?: boolean;
          title?: string | null;
          type: string;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          data?: Json | null;
          id?: number;
          message?: string | null;
          read?: boolean;
          title?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          city: string | null;
          country_code: string | null;
          created_at: string | null;
          display_name: string | null;
          experience_mode: string;
          favorite_hero: string | null;
          here_title_id: number | null;
          id: string;
          is_admin: boolean;
          level_int: number;
          onboarding_completed: boolean;
          share_progress_with_friends: boolean;
          show_in_global_ranking: boolean;
          spoiler_mode: string;
          username: string | null;
          xp_total: number;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string | null;
          display_name?: string | null;
          experience_mode?: string;
          favorite_hero?: string | null;
          here_title_id?: number | null;
          id: string;
          is_admin?: boolean;
          level_int?: number;
          onboarding_completed?: boolean;
          share_progress_with_friends?: boolean;
          show_in_global_ranking?: boolean;
          spoiler_mode?: string;
          username?: string | null;
          xp_total?: number;
        };
        Update: {
          avatar_url?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string | null;
          display_name?: string | null;
          experience_mode?: string;
          favorite_hero?: string | null;
          here_title_id?: number | null;
          id?: string;
          is_admin?: boolean;
          level_int?: number;
          onboarding_completed?: boolean;
          share_progress_with_friends?: boolean;
          show_in_global_ranking?: boolean;
          spoiler_mode?: string;
          username?: string | null;
          xp_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_here_title_id_fkey";
            columns: ["here_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      progress: {
        Row: {
          status: string;
          title_id: number;
          updated_at: string;
          user_id: string;
          watched_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          status?: string;
          title_id: number;
          updated_at?: string;
          user_id: string;
          watched_at?: string | null;
        };
        Update: {
          status?: string;
          title_id?: number;
          updated_at?: string;
          user_id?: string;
          watched_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "progress_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "progress_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          created_at: string;
          id: number;
          platform: string;
          token: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          platform: string;
          token: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          platform?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_answers: {
        Row: {
          answered_at: string;
          first_answer_index: number;
          first_correct: boolean;
          question_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string;
          first_answer_index: number;
          first_correct: boolean;
          question_id: number;
          user_id: string;
        };
        Update: {
          answered_at?: string;
          first_answer_index?: number;
          first_correct?: boolean;
          question_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_answers_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "quiz_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quiz_answers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_questions: {
        Row: {
          correct_index: number;
          difficulty: string;
          franchise_id: number;
          id: number;
          options: NonNullable<Json>;
          question: string;
          title_id: number;
        };
        ComputedFields: never;
        Insert: {
          correct_index: number;
          difficulty?: string;
          franchise_id: number;
          id?: number;
          options: NonNullable<Json>;
          question: string;
          title_id: number;
        };
        Update: {
          correct_index?: number;
          difficulty?: string;
          franchise_id?: number;
          id?: number;
          options?: NonNullable<Json>;
          question?: string;
          title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_questions_franchise_id_fkey";
            columns: ["franchise_id"];
            isOneToOne: false;
            referencedRelation: "franchises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quiz_questions_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_scores: {
        Row: {
          completed_at: string | null;
          id: number;
          max_score: number;
          quiz_id: string;
          score: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          id?: number;
          max_score: number;
          quiz_id: string;
          score: number;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          id?: number;
          max_score?: number;
          quiz_id?: string;
          score?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_scores_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ratings: {
        Row: {
          created_at: string;
          rating: number;
          title_id: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          rating: number;
          title_id: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          rating?: number;
          title_id?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ratings_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ratings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recap_reads: {
        Row: {
          read_at: string;
          title_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          read_at?: string;
          title_id: number;
          user_id: string;
        };
        Update: {
          read_at?: string;
          title_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recap_reads_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recap_reads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      retcons: {
        Row: {
          affected_title_id: number;
          created_at: string | null;
          description: string;
          id: number;
          retcon_type: string;
          source_title_id: number;
        };
        ComputedFields: never;
        Insert: {
          affected_title_id: number;
          created_at?: string | null;
          description: string;
          id?: number;
          retcon_type: string;
          source_title_id: number;
        };
        Update: {
          affected_title_id?: number;
          created_at?: string | null;
          description?: string;
          id?: number;
          retcon_type?: string;
          source_title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "retcons_affected_title_id_fkey";
            columns: ["affected_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "retcons_source_title_id_fkey";
            columns: ["source_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      review_reports: {
        Row: {
          created_at: string;
          id: number;
          reason: string | null;
          review_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          reason?: string | null;
          review_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          reason?: string | null;
          review_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_reports_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_reports_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      review_submissions: {
        Row: {
          created_at: string;
          id: number;
          title_id: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          title_id?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          title_id?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_submissions_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_submissions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          body: string;
          contains_spoilers: boolean;
          created_at: string;
          id: number;
          locale: string;
          moderation: Json | null;
          report_count: number;
          status: string;
          title_id: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          contains_spoilers?: boolean;
          created_at?: string;
          id?: number;
          locale?: string;
          moderation?: Json | null;
          report_count?: number;
          status?: string;
          title_id: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          contains_spoilers?: boolean;
          created_at?: string;
          id?: number;
          locale?: string;
          moderation?: Json | null;
          report_count?: number;
          status?: string;
          title_id?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_providers: {
        Row: {
          base_url: string | null;
          code: string;
          country_codes: string[];
          id: number;
          is_active: boolean;
          logo_url: string | null;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          base_url?: string | null;
          code: string;
          country_codes: string[];
          id?: number;
          is_active?: boolean;
          logo_url?: string | null;
          name: string;
        };
        Update: {
          base_url?: string | null;
          code?: string;
          country_codes?: string[];
          id?: number;
          is_active?: boolean;
          logo_url?: string | null;
          name?: string;
        };
        Relationships: [];
      };
      timeline_branches: {
        Row: {
          branch_universe_code: string | null;
          chronology_point: number | null;
          color: string | null;
          description: string | null;
          event_name: string;
          id: number;
          is_nexus_event: boolean;
          is_pruned: boolean;
          source_title_id: number | null;
        };
        ComputedFields: never;
        Insert: {
          branch_universe_code?: string | null;
          chronology_point?: number | null;
          color?: string | null;
          description?: string | null;
          event_name: string;
          id?: number;
          is_nexus_event?: boolean;
          is_pruned?: boolean;
          source_title_id?: number | null;
        };
        Update: {
          branch_universe_code?: string | null;
          chronology_point?: number | null;
          color?: string | null;
          description?: string | null;
          event_name?: string;
          id?: number;
          is_nexus_event?: boolean;
          is_pruned?: boolean;
          source_title_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "timeline_branches_source_title_id_fkey";
            columns: ["source_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_locations: {
        Row: {
          is_primary: boolean;
          location_code: string;
          title_id: number;
        };
        ComputedFields: never;
        Insert: {
          is_primary?: boolean;
          location_code: string;
          title_id: number;
        };
        Update: {
          is_primary?: boolean;
          location_code?: string;
          title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "title_locations_location_code_fkey";
            columns: ["location_code"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "title_locations_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_tickets: {
        Row: {
          available_from: string | null;
          available_until: string | null;
          id: number;
          provider_id: number;
          ticket_url: string;
          title_id: number;
        };
        ComputedFields: never;
        Insert: {
          available_from?: string | null;
          available_until?: string | null;
          id?: number;
          provider_id: number;
          ticket_url: string;
          title_id: number;
        };
        Update: {
          available_from?: string | null;
          available_until?: string | null;
          id?: number;
          provider_id?: number;
          ticket_url?: string;
          title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "title_tickets_provider_id_fkey";
            columns: ["provider_id"];
            isOneToOne: false;
            referencedRelation: "ticket_providers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_tickets_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_videos: {
        Row: {
          id: number;
          name: string;
          official: boolean;
          sort_order: number | null;
          title_id: number;
          video_type: string;
          youtube_key: string;
        };
        ComputedFields: never;
        Insert: {
          id?: number;
          name: string;
          official?: boolean;
          sort_order?: number | null;
          title_id: number;
          video_type: string;
          youtube_key: string;
        };
        Update: {
          id?: number;
          name?: string;
          official?: boolean;
          sort_order?: number | null;
          title_id?: number;
          video_type?: string;
          youtube_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_videos_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      titles: {
        Row: {
          backdrop_url: string | null;
          canon_level: string;
          chronology_index: number | null;
          franchise_id: number;
          id: number;
          localized: Json | null;
          mcu_relevance_score: number | null;
          overview: string | null;
          phase: string | null;
          poster_url: string | null;
          release_date: string | null;
          release_status: string;
          retcon_date: string | null;
          retcon_notes: string | null;
          retconned_by: number[] | null;
          runtime_minutes: number | null;
          saga: string | null;
          season_number: number | null;
          series_key: string | null;
          slug: string;
          story_order: number | null;
          story_year: string | null;
          streaming_platform: string | null;
          streaming_url: string | null;
          title: string;
          tmdb_id: number | null;
          trailer_url: string | null;
          type: string;
          universe_code: string | null;
        };
        ComputedFields: never;
        Insert: {
          backdrop_url?: string | null;
          canon_level?: string;
          chronology_index?: number | null;
          franchise_id: number;
          id?: number;
          localized?: Json | null;
          mcu_relevance_score?: number | null;
          overview?: string | null;
          phase?: string | null;
          poster_url?: string | null;
          release_date?: string | null;
          release_status?: string;
          retcon_date?: string | null;
          retcon_notes?: string | null;
          retconned_by?: number[] | null;
          runtime_minutes?: number | null;
          saga?: string | null;
          season_number?: number | null;
          series_key?: string | null;
          slug: string;
          story_order?: number | null;
          story_year?: string | null;
          streaming_platform?: string | null;
          streaming_url?: string | null;
          title: string;
          tmdb_id?: number | null;
          trailer_url?: string | null;
          type: string;
          universe_code?: string | null;
        };
        Update: {
          backdrop_url?: string | null;
          canon_level?: string;
          chronology_index?: number | null;
          franchise_id?: number;
          id?: number;
          localized?: Json | null;
          mcu_relevance_score?: number | null;
          overview?: string | null;
          phase?: string | null;
          poster_url?: string | null;
          release_date?: string | null;
          release_status?: string;
          retcon_date?: string | null;
          retcon_notes?: string | null;
          retconned_by?: number[] | null;
          runtime_minutes?: number | null;
          saga?: string | null;
          season_number?: number | null;
          series_key?: string | null;
          slug?: string;
          story_order?: number | null;
          story_year?: string | null;
          streaming_platform?: string | null;
          streaming_url?: string | null;
          title?: string;
          tmdb_id?: number | null;
          trailer_url?: string | null;
          type?: string;
          universe_code?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "titles_franchise_id_fkey";
            columns: ["franchise_id"];
            isOneToOne: false;
            referencedRelation: "franchises";
            referencedColumns: ["id"];
          },
        ];
      };
      universes: {
        Row: {
          branch_from_code: string | null;
          code: string;
          color: string | null;
          description: string | null;
          designation: string | null;
          id: number;
          is_sacred: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          branch_from_code?: string | null;
          code: string;
          color?: string | null;
          description?: string | null;
          designation?: string | null;
          id?: number;
          is_sacred?: boolean;
          name: string;
        };
        Update: {
          branch_from_code?: string | null;
          code?: string;
          color?: string | null;
          description?: string | null;
          designation?: string | null;
          id?: number;
          is_sacred?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      upcoming_releases: {
        Row: {
          announced_at: string | null;
          franchise_id: number;
          id: number;
          release_date: string;
          title_id: number;
        };
        ComputedFields: never;
        Insert: {
          announced_at?: string | null;
          franchise_id: number;
          id?: number;
          release_date: string;
          title_id: number;
        };
        Update: {
          announced_at?: string | null;
          franchise_id?: number;
          id?: number;
          release_date?: string;
          title_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "upcoming_releases_franchise_id_fkey";
            columns: ["franchise_id"];
            isOneToOne: false;
            referencedRelation: "franchises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "upcoming_releases_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_badges: {
        Row: {
          awarded_at: string | null;
          badge_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          awarded_at?: string | null;
          badge_id: number;
          user_id: string;
        };
        Update: {
          awarded_at?: string | null;
          badge_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey";
            columns: ["badge_id"];
            isOneToOne: false;
            referencedRelation: "badges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_badges_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      watch_plans: {
        Row: {
          created_at: string;
          id: number;
          per_week: number;
          reminder_days: number[];
          reminder_time: string | null;
          scope: string;
          status: string;
          target_slug: string;
          timezone: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          per_week?: number;
          reminder_days?: number[];
          reminder_time?: string | null;
          scope?: string;
          status?: string;
          target_slug: string;
          timezone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          per_week?: number;
          reminder_days?: number[];
          reminder_time?: string | null;
          scope?: string;
          status?: string;
          target_slug?: string;
          timezone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "watch_plans_target_slug_fkey";
            columns: ["target_slug"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["slug"];
          },
          {
            foreignKeyName: "watch_plans_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      xp_events: {
        Row: {
          created_at: string | null;
          dedupe_key: string;
          event_type: string;
          id: number;
          metadata_json: Json | null;
          title_id: number | null;
          user_id: string;
          xp_delta: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          dedupe_key: string;
          event_type: string;
          id?: number;
          metadata_json?: Json | null;
          title_id?: number | null;
          user_id: string;
          xp_delta: number;
        };
        Update: {
          created_at?: string | null;
          dedupe_key?: string;
          event_type?: string;
          id?: number;
          metadata_json?: Json | null;
          title_id?: number | null;
          user_id?: string;
          xp_delta?: number;
        };
        Relationships: [
          {
            foreignKeyName: "xp_events_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      title_rating_stats: {
        Row: {
          avg_rating: number | null;
          rating_count: number | null;
          title_id: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "ratings_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      fn_admin_write: {
        Args: {
          p_action: string;
          p_admin_id: string;
          p_entity: string;
          p_key?: string;
          p_key_column?: string;
          p_row?: Json;
          p_summary?: string;
          p_table: string;
          p_upsert?: boolean;
        };
        Returns: Json;
      };
      fn_publish_recap: { Args: { p_admin_id: string; p_title_id: number }; Returns: Json };
      fn_claim_ai_request: {
        Args: { p_kind: string; p_limit: number; p_user_id: string; p_window?: unknown };
        Returns: boolean;
      };
      fn_claim_review_submission: {
        Args: { p_limit: number; p_title_id: number; p_user_id: string; p_window?: unknown };
        Returns: boolean;
      };
      fn_answer_quiz: { Args: { p_answer: number; p_question_id: number }; Returns: Json };
      fn_create_notification: {
        Args: {
          p_data?: Json;
          p_message?: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: number;
      };
      fn_dispatch_plan_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      fn_dispatch_release_notifications: { Args: Record<PropertyKey, never>; Returns: number };
      fn_find_profile_by_username: {
        Args: { p_username: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          id: string;
          username: string;
        }[];
      };
      fn_friend_profiles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_url: string;
          created_at: string;
          display_name: string;
          experience_mode: string;
          friend_id: string;
          incoming: boolean;
          level_int: number;
          status: string;
          username: string;
          watched_slugs: string[];
          xp_total: number;
        }[];
      };
      fn_leaderboard: {
        Args: { p_limit?: number; p_scope?: string };
        Returns: {
          avatar_url: string;
          display_name: string;
          is_self: boolean;
          level_int: number;
          rank: number;
          user_id: string;
          username: string;
          xp_total: number;
        }[];
      };
      fn_notify: { Args: { p_data?: Json; p_type: string; p_user_id: string }; Returns: number };
      fn_recalc_xp: { Args: { uid: string }; Returns: undefined };
      fn_username_available: { Args: { p_username: string }; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
