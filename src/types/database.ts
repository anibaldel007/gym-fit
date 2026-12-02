export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      access_logs: {
        Row: {
          checked_at: string
          decision: string
          id: string
          member_id: string | null
          method: string
          reason: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          decision: string
          id?: string
          member_id?: string | null
          method: string
          reason: string
          user_id?: string | null
        }
        Update: {
          checked_at?: string
          decision?: string
          id?: string
          member_id?: string | null
          method?: string
          reason?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "access_logs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "gym_users"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          class_session_id: string
          created_at: string
          id: string
          member_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          class_session_id: string
          created_at?: string
          id?: string
          member_id: string
          status?: string
        }
        Update: {
          class_session_id?: string
          created_at?: string
          id?: string
          member_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_class_session_id_fkey"
            columns: ["class_session_id"]
            isOneToOne: false
            referencedRelation: "class_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      class_sessions: {
        Row: {
          capacity: number
          class_id: string
          created_at: string
          id: string
          session_date: string
          start_time: string
          status: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          class_id: string
          created_at?: string
          id?: string
          session_date: string
          start_time: string
          status?: string
        }
        Update: {
          capacity?: number
          class_id?: string
          created_at?: string
          id?: string
          session_date?: string
          start_time?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          instructor: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes: number
          id?: string
          instructor: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          instructor?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      gym_config: {
        Row: {
          address: string | null
          closing_time: string | null
          created_at: string
          email: string | null
          gym_name: string
          id: string
          is_singleton: boolean
          opening_time: string | null
          phone: string | null
          timezone: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          closing_time?: string | null
          created_at?: string
          email?: string | null
          gym_name: string
          id?: string
          is_singleton?: boolean
          opening_time?: string | null
          phone?: string | null
          timezone?: string
        }
        Update: {
          address?: string | null
          closing_time?: string | null
          created_at?: string
          email?: string | null
          gym_name?: string
          id?: string
          is_singleton?: boolean
          opening_time?: string | null
          phone?: string | null
          timezone?: string
        }
        Relationships: []
      }
      gym_users: {
        Row: {
          created_at: string
          full_name: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          role?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          role?: string
        }
        Relationships: []
      }
      member_memberships: {
        Row: {
          created_at: string
          end_date: string
          id: string
          member_id: string
          membership_id: string
          price_at_purchase: number
          registered_by: string | null
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          member_id: string
          membership_id: string
          price_at_purchase: number
          registered_by?: string | null
          start_date: string
          status?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          member_id?: string
          membership_id?: string
          price_at_purchase?: number
          registered_by?: string | null
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_memberships_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_memberships_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_memberships_registered_by_fkey"
            columns: ["registered_by"]
            isOneToOne: false
            referencedRelation: "gym_users"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          ci: string
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          profile_image: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          ci: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          profile_image?: string | null
          status?: string
        }
        Update: {
          ci?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          profile_image?: string | null
          status?: string
        }
        Relationships: []
      }
      memberships: {
        Row: {
          benefits: string[]
          created_at: string
          duration_days: number
          id: string
          is_active: boolean
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          benefits?: string[]
          created_at?: string
          duration_days: number
          id?: string
          is_active?: boolean
          name: string
          price: number
        }
        Update: {
          benefits?: string[]
          created_at?: string
          duration_days?: number
          id?: string
          is_active?: boolean
          name?: string
          price?: number
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          concept: string
          created_at: string
          id: string
          member_id: string
          member_membership_id: string | null
          method: string
          notes: string | null
          paid_at: string | null
          payment_date: string
          receipt_number: number
          registered_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          concept: string
          created_at?: string
          id?: string
          member_id: string
          member_membership_id?: string | null
          method: string
          notes?: string | null
          paid_at?: string | null
          payment_date?: string
          receipt_number?: number
          registered_by?: string | null
          status?: string
        }
        Update: {
          amount?: number
          concept?: string
          created_at?: string
          id?: string
          member_id?: string
          member_membership_id?: string | null
          method?: string
          notes?: string | null
          paid_at?: string | null
          payment_date?: string
          receipt_number?: number
          registered_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_member_membership_id_fkey"
            columns: ["member_membership_id"]
            isOneToOne: false
            referencedRelation: "member_memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_registered_by_fkey"
            columns: ["registered_by"]
            isOneToOne: false
            referencedRelation: "gym_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      book_class_session: {
        Args: { p_class_session_id: string; p_member_id: string }
        Returns: {
          booking_id: string
          outcome: string
        }[]
      }
      cancel_booking: {
        Args: { p_booking_id: string }
        Returns: {
          outcome: string
        }[]
      }
      confirm_payment_and_renew: {
        Args: { p_payment_id: string }
        Returns: {
          end_date: string
          member_id: string
          outcome: string
          start_date: string
        }[]
      }
      current_gym_role: { Args: Record<PropertyKey, never>; Returns: string }
      delete_pending_payment: {
        Args: { p_payment_id: string }
        Returns: {
          outcome: string
        }[]
      }
      expire_stale_memberships: {
        Args: { p_member_id: string; p_today: string }
        Returns: undefined
      }
      gym_day_bounds: {
        Args: { p_date?: string }
        Returns: {
          day: string
          end_at: string
          start_at: string
        }[]
      }
      gym_today: { Args: Record<PropertyKey, never>; Returns: string }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      next_membership_start: {
        Args: { p_excluded_id: string; p_member_id: string; p_today: string }
        Returns: string
      }
      register_payment: {
        Args: {
          p_amount: number
          p_concept: string
          p_member_id: string
          p_membership_id: string
          p_method: string
          p_notes: string
          p_payment_date: string
          p_status: string
        }
        Returns: {
          end_date: string
          member_membership_id: string
          outcome: string
          payment_id: string
          receipt_number: number
          start_date: string
        }[]
      }
      save_class_session: {
        Args: {
          p_capacity: number
          p_class_id: string
          p_id: string
          p_session_date: string
          p_start_time: string
        }
        Returns: {
          outcome: string
          session_id: string
        }[]
      }
      set_booking_attendance: {
        Args: { p_attended: boolean; p_booking_id: string }
        Returns: {
          outcome: string
        }[]
      }
      set_class_session_status: {
        Args: { p_id: string; p_status: string }
        Returns: {
          cancelled_bookings: number
          outcome: string
        }[]
      }
      set_paid_payment_notes: {
        Args: { p_notes: string; p_payment_id: string }
        Returns: {
          outcome: string
        }[]
      }
      update_pending_payment: {
        Args: {
          p_amount: number
          p_concept: string
          p_method: string
          p_notes: string
          p_payment_date: string
          p_payment_id: string
        }
        Returns: {
          outcome: string
        }[]
      }
      verify_access: {
        Args: { p_ci: string; p_method: string }
        Returns: {
          checked_at: string
          decision: string
          first_checked_at: string
          log_id: string | null
          member_ci_masked: string
          member_name: string
          member_photo_url: string
          membership_end_date: string
          membership_name: string
          reason: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
