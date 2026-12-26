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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      api_keys: {
        Row: {
          api_key: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Update: {
          api_key?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      cnh_documents: {
        Row: {
          back_image_url: string | null
          birth_date: string | null
          birthplace: string | null
          cpf: string
          created_at: string
          expires_at: string
          front_image_url: string | null
          full_name: string | null
          id: string
          login_generated_at: string
          mother_name: string | null
          original_pdf_url: string | null
          password: string
          photo_url: string | null
          qr_code_image_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          back_image_url?: string | null
          birth_date?: string | null
          birthplace?: string | null
          cpf: string
          created_at?: string
          expires_at: string
          front_image_url?: string | null
          full_name?: string | null
          id?: string
          login_generated_at?: string
          mother_name?: string | null
          original_pdf_url?: string | null
          password: string
          photo_url?: string | null
          qr_code_image_url?: string | null
          updated_at?: string
        }
        Update: {
          back_image_url?: string | null
          birth_date?: string | null
          birthplace?: string | null
          cpf?: string
          created_at?: string
          expires_at?: string
          front_image_url?: string | null
          full_name?: string | null
          id?: string
          login_generated_at?: string
          mother_name?: string | null
          original_pdf_url?: string | null
          password?: string
          photo_url?: string | null
          qr_code_image_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      crop_settings: {
        Row: {
          back_height: number
          back_width: number
          back_x: number
          back_y: number
          created_at: string
          extra_height: number
          extra_width: number
          extra_x: number
          extra_y: number
          front_height: number
          front_width: number
          front_x: number
          front_y: number
          id: string
          name: string
          qr_height: number
          qr_width: number
          qr_x: number
          qr_y: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          back_height?: number
          back_width?: number
          back_x?: number
          back_y?: number
          created_at?: string
          extra_height?: number
          extra_width?: number
          extra_x?: number
          extra_y?: number
          front_height?: number
          front_width?: number
          front_x?: number
          front_y?: number
          id?: string
          name?: string
          qr_height?: number
          qr_width?: number
          qr_x?: number
          qr_y?: number
          updated_at?: string
        }
        Update: {
          back_height?: number
          back_width?: number
          back_x?: number
          back_y?: number
          created_at?: string
          extra_height?: number
          extra_width?: number
          extra_x?: number
          extra_y?: number
          front_height?: number
          front_width?: number
          front_x?: number
          front_y?: number
          id?: string
          name?: string
          qr_height?: number
          qr_width?: number
          qr_x?: number
          qr_y?: number
          updated_at?: string
        }
        Relationships: []
      }
      face_verifications: {
        Row: {
          cpf: string
          created_at: string
          document_id: string
          document_type: string
          full_name: string | null
          id: string
          photo_path: string
          reviewed_at: string | null
          status: string
          video_path: string | null
        }
        ComputedFields: never
        Insert: {
          cpf: string
          created_at?: string
          document_id: string
          document_type: string
          full_name?: string | null
          id?: string
          photo_path: string
          reviewed_at?: string | null
          status?: string
          video_path?: string | null
        }
        Update: {
          cpf?: string
          created_at?: string
          document_id?: string
          document_type?: string
          full_name?: string | null
          id?: string
          photo_path?: string
          reviewed_at?: string | null
          status?: string
          video_path?: string | null
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          attempt_type: string
          attempted_at: string
          id: string
          identifier: string
          ip_address: string | null
          success: boolean
        }
        ComputedFields: never
        Insert: {
          attempt_type?: string
          attempted_at?: string
          id?: string
          identifier: string
          ip_address?: string | null
          success?: boolean
        }
        Update: {
          attempt_type?: string
          attempted_at?: string
          id?: string
          identifier?: string
          ip_address?: string | null
          success?: boolean
        }
        Relationships: []
      }
      rg_documents: {
        Row: {
          back_image_url: string | null
          birth_date: string | null
          birthplace: string | null
          cpf: string
          created_at: string
          expires_at: string
          front_image_url: string | null
          full_name: string | null
          id: string
          login_generated_at: string
          mother_name: string | null
          original_pdf_url: string | null
          password: string
          photo_url: string | null
          qr_code_image_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          back_image_url?: string | null
          birth_date?: string | null
          birthplace?: string | null
          cpf: string
          created_at?: string
          expires_at: string
          front_image_url?: string | null
          full_name?: string | null
          id?: string
          login_generated_at?: string
          mother_name?: string | null
          original_pdf_url?: string | null
          password: string
          photo_url?: string | null
          qr_code_image_url?: string | null
          updated_at?: string
        }
        Update: {
          back_image_url?: string | null
          birth_date?: string | null
          birthplace?: string | null
          cpf?: string
          created_at?: string
          expires_at?: string
          front_image_url?: string | null
          full_name?: string | null
          id?: string
          login_generated_at?: string
          mother_name?: string | null
          original_pdf_url?: string | null
          password?: string
          photo_url?: string | null
          qr_code_image_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      api_upsert_document: {
        Args: {
          p_api_key: string
          p_clear_back?: boolean
          p_clear_front?: boolean
          p_clear_qr?: boolean
          p_cpf: string
          p_doc_type: string
          p_expires_at: string
          p_force_password?: boolean
          p_full_name: string
          p_password: string
        }
        Returns: Json
      }
      check_rate_limit: {
        Args: {
          p_identifier: string
          p_max_attempts?: number
          p_window_minutes?: number
        }
        Returns: boolean
      }
      cleanup_old_login_attempts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      owner_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      record_login_attempt: {
        Args: {
          p_identifier: string
          p_ip: string
          p_success: boolean
          p_type: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
