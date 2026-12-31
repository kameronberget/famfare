
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "calendar_event_copies": {
                  Row: {
                    "calendar_event_id": string,"calendar_source_id": string,"created_at": string,"external_event_id": string,"family_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_event_id": string,"calendar_source_id": string,"created_at"?: string,"external_event_id": string,"family_id": string,"id"?: string
                  }
                  Update: {
                    "calendar_event_id"?: string,"calendar_source_id"?: string,"created_at"?: string,"external_event_id"?: string,"family_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_event_copies_calendar_event_id_fkey"
      columns: ["calendar_event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_copies_calendar_source_id_fkey"
      columns: ["calendar_source_id"]
isOneToOne: false
      referencedRelation: "calendar_sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_copies_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_events": {
                  Row: {
                    "all_day": boolean,"calendar_source_id": string | null,"cancelled_at": string | null,"created_at": string,"created_by_member_id": string | null,"description": string | null,"ends_at": string | null,"event_type": string,"external_uid": string | null,"family_id": string,"id": string,"location": string | null,"member_ids": (string)[],"source": string,"starts_at": string,"title": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"calendar_source_id"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"description"?: string | null,"ends_at"?: string | null,"event_type"?: string,"external_uid"?: string | null,"family_id": string,"id"?: string,"location"?: string | null,"member_ids"?: (string)[],"source"?: string,"starts_at": string,"title": string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"calendar_source_id"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"description"?: string | null,"ends_at"?: string | null,"event_type"?: string,"external_uid"?: string | null,"family_id"?: string,"id"?: string,"location"?: string | null,"member_ids"?: (string)[],"source"?: string,"starts_at"?: string,"title"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_events_calendar_source_id_fkey"
      columns: ["calendar_source_id"]
isOneToOne: false
      referencedRelation: "calendar_sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"created_by_member_id": string | null,"family_id": string,"id": string,"last_fetched_at": string | null,"revoked_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by_member_id"?: string | null,"family_id": string,"id"?: string,"last_fetched_at"?: string | null,"revoked_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"created_by_member_id"?: string | null,"family_id"?: string,"id"?: string,"last_fetched_at"?: string | null,"revoked_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_feeds_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_sources": {
                  Row: {
                    "can_write": boolean,"color": string | null,"connected_account_id": string | null,"created_at": string,"default_event_type": string,"default_member_ids": (string)[],"external_calendar_id": string,"family_id": string,"ics_url": string | null,"id": string,"last_error": string | null,"last_synced_at": string | null,"name": string,"owner_member_id": string,"share_mode": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "can_write"?: boolean,"color"?: string | null,"connected_account_id"?: string | null,"created_at"?: string,"default_event_type"?: string,"default_member_ids"?: (string)[],"external_calendar_id": string,"family_id": string,"ics_url"?: string | null,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"name": string,"owner_member_id": string,"share_mode"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "can_write"?: boolean,"color"?: string | null,"connected_account_id"?: string | null,"created_at"?: string,"default_event_type"?: string,"default_member_ids"?: (string)[],"external_calendar_id"?: string,"family_id"?: string,"ics_url"?: string | null,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"name"?: string,"owner_member_id"?: string,"share_mode"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_sources_connected_account_id_fkey"
      columns: ["connected_account_id"]
isOneToOne: false
      referencedRelation: "connected_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_sources_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_sources_owner_member_id_family_id_fkey"
      columns: ["owner_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"canonical_ingredients": {
                  Row: {
                    "aliases": (string)[],"category": string | null,"created_at": string,"default_unit": string | null,"default_unit_kind": string | null,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"category"?: string | null,"created_at"?: string,"default_unit"?: string | null,"default_unit_kind"?: string | null,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"category"?: string | null,"created_at"?: string,"default_unit"?: string | null,"default_unit_kind"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"chore_assignments": {
                  Row: {
                    "chore_id": string,"created_at": string,"days": (number)[],"family_id": string,"id": string,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chore_id": string,"created_at"?: string,"days": (number)[],"family_id": string,"id"?: string,"member_id": string
                  }
                  Update: {
                    "chore_id"?: string,"created_at"?: string,"days"?: (number)[],"family_id"?: string,"id"?: string,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chore_assignments_chore_id_family_id_fkey"
      columns: ["chore_id","family_id"]
isOneToOne: false
      referencedRelation: "chores"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "chore_assignments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chore_assignments_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"chore_completions": {
                  Row: {
                    "chore_id": string,"created_at": string,"due_date": string,"family_id": string,"from_pool": boolean,"id": string,"marked_by_member_id": string | null,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chore_id": string,"created_at"?: string,"due_date": string,"family_id": string,"from_pool"?: boolean,"id"?: string,"marked_by_member_id"?: string | null,"member_id": string
                  }
                  Update: {
                    "chore_id"?: string,"created_at"?: string,"due_date"?: string,"family_id"?: string,"from_pool"?: boolean,"id"?: string,"marked_by_member_id"?: string | null,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chore_completions_chore_id_family_id_fkey"
      columns: ["chore_id","family_id"]
isOneToOne: false
      referencedRelation: "chores"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "chore_completions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chore_completions_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"chores": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by_member_id": string | null,"family_id": string,"id": string,"kind": string,"notes": string | null,"points": number,"pool_days": (number)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id": string,"id"?: string,"kind": string,"notes"?: string | null,"points": number,"pool_days"?: (number)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id"?: string,"id"?: string,"kind"?: string,"notes"?: string | null,"points"?: number,"pool_days"?: (number)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chores_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"connected_accounts": {
                  Row: {
                    "access_token_expires_at": string | null,"account_type": string,"created_at": string,"display_name": string | null,"email": string,"external_account_id": string,"family_id": string,"id": string,"last_error": string | null,"mail_scanned_at": string | null,"member_id": string,"provider": string,"scopes": (string)[],"status": string,"token_secret_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token_expires_at"?: string | null,"account_type": string,"created_at"?: string,"display_name"?: string | null,"email": string,"external_account_id": string,"family_id": string,"id"?: string,"last_error"?: string | null,"mail_scanned_at"?: string | null,"member_id": string,"provider": string,"scopes"?: (string)[],"status"?: string,"token_secret_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "access_token_expires_at"?: string | null,"account_type"?: string,"created_at"?: string,"display_name"?: string | null,"email"?: string,"external_account_id"?: string,"family_id"?: string,"id"?: string,"last_error"?: string | null,"mail_scanned_at"?: string | null,"member_id"?: string,"provider"?: string,"scopes"?: (string)[],"status"?: string,"token_secret_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "connected_accounts_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "connected_accounts_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"cook_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by_member_id": string | null,"family_id": string,"id": string,"meal_plan_entry_id": string,"member_id": string,"note": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by_member_id"?: string | null,"family_id": string,"id"?: string,"meal_plan_entry_id": string,"member_id": string,"note"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by_member_id"?: string | null,"family_id"?: string,"id"?: string,"meal_plan_entry_id"?: string,"member_id"?: string,"note"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cook_requests_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cook_requests_meal_plan_entry_id_fkey"
      columns: ["meal_plan_entry_id"]
isOneToOne: false
      referencedRelation: "meal_plan_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cook_requests_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"email_scan_log": {
                  Row: {
                    "connected_account_id": string,"external_message_id": string,"family_id": string,"id": string,"model": string | null,"outcome": string,"received_at": string | null,"scanned_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "connected_account_id": string,"external_message_id": string,"family_id": string,"id"?: string,"model"?: string | null,"outcome": string,"received_at"?: string | null,"scanned_at"?: string
                  }
                  Update: {
                    "connected_account_id"?: string,"external_message_id"?: string,"family_id"?: string,"id"?: string,"model"?: string | null,"outcome"?: string,"received_at"?: string | null,"scanned_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_scan_log_connected_account_id_fkey"
      columns: ["connected_account_id"]
isOneToOne: false
      referencedRelation: "connected_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_scan_log_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"event_suggestions": {
                  Row: {
                    "all_day": boolean,"calendar_event_id": string | null,"connected_account_id": string,"created_at": string,"decided_at": string | null,"description": string | null,"email_from": string | null,"email_received_at": string | null,"email_subject": string | null,"ends_at": string | null,"event_type": string,"family_id": string,"id": string,"location": string | null,"member_ids": (string)[],"starts_at": string,"status": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"calendar_event_id"?: string | null,"connected_account_id": string,"created_at"?: string,"decided_at"?: string | null,"description"?: string | null,"email_from"?: string | null,"email_received_at"?: string | null,"email_subject"?: string | null,"ends_at"?: string | null,"event_type"?: string,"family_id": string,"id"?: string,"location"?: string | null,"member_ids"?: (string)[],"starts_at": string,"status"?: string,"title": string,"user_id": string
                  }
                  Update: {
                    "all_day"?: boolean,"calendar_event_id"?: string | null,"connected_account_id"?: string,"created_at"?: string,"decided_at"?: string | null,"description"?: string | null,"email_from"?: string | null,"email_received_at"?: string | null,"email_subject"?: string | null,"ends_at"?: string | null,"event_type"?: string,"family_id"?: string,"id"?: string,"location"?: string | null,"member_ids"?: (string)[],"starts_at"?: string,"status"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_suggestions_calendar_event_id_fkey"
      columns: ["calendar_event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_suggestions_connected_account_id_fkey"
      columns: ["connected_account_id"]
isOneToOne: false
      referencedRelation: "connected_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_suggestions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"id": string,"intake_email_slug": string | null,"name": string,"owner_user_id": string,"settings": NonNullable<Json>,"timezone": string,"updated_at": string,"week_starts_on": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"intake_email_slug"?: string | null,"name": string,"owner_user_id": string,"settings"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"week_starts_on"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"intake_email_slug"?: string | null,"name"?: string,"owner_user_id"?: string,"settings"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"week_starts_on"?: number
                  }
                  Relationships: [
                    
                  ]
                },"family_invites": {
                  Row: {
                    "accepted_at": string | null,"code_hash": string,"created_at": string,"created_by_member_id": string | null,"expires_at": string | null,"family_id": string | null,"grants_plan": string | null,"id": string,"invited_email": string | null,"kind": string,"max_uses": number,"revoked_at": string | null,"role": string,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"code_hash": string,"created_at"?: string,"created_by_member_id"?: string | null,"expires_at"?: string | null,"family_id"?: string | null,"grants_plan"?: string | null,"id"?: string,"invited_email"?: string | null,"kind"?: string,"max_uses"?: number,"revoked_at"?: string | null,"role"?: string,"use_count"?: number
                  }
                  Update: {
                    "accepted_at"?: string | null,"code_hash"?: string,"created_at"?: string,"created_by_member_id"?: string | null,"expires_at"?: string | null,"family_id"?: string | null,"grants_plan"?: string | null,"id"?: string,"invited_email"?: string | null,"kind"?: string,"max_uses"?: number,"revoked_at"?: string | null,"role"?: string,"use_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_invites_created_by_member_id_family_id_fkey"
      columns: ["created_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "family_invites_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "archived_at": string | null,"avatar_url": string | null,"birth_year": number | null,"color": string | null,"created_at": string,"display_name": string,"family_id": string,"id": string,"pin_hash": string | null,"role": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"avatar_url"?: string | null,"birth_year"?: number | null,"color"?: string | null,"created_at"?: string,"display_name": string,"family_id": string,"id"?: string,"pin_hash"?: string | null,"role": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"avatar_url"?: string | null,"birth_year"?: number | null,"color"?: string | null,"created_at"?: string,"display_name"?: string,"family_id"?: string,"id"?: string,"pin_hash"?: string | null,"role"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"grocer_connections": {
                  Row: {
                    "browserbase_context_ref": string | null,"connected_by_member_id": string | null,"connection_method": string,"created_at": string,"family_id": string,"id": string,"last_used_at": string | null,"oauth_token_ref": string | null,"pending_session_id": string | null,"provider": string,"status": string,"store_location_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "browserbase_context_ref"?: string | null,"connected_by_member_id"?: string | null,"connection_method": string,"created_at"?: string,"family_id": string,"id"?: string,"last_used_at"?: string | null,"oauth_token_ref"?: string | null,"pending_session_id"?: string | null,"provider": string,"status"?: string,"store_location_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "browserbase_context_ref"?: string | null,"connected_by_member_id"?: string | null,"connection_method"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"last_used_at"?: string | null,"oauth_token_ref"?: string | null,"pending_session_id"?: string | null,"provider"?: string,"status"?: string,"store_location_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "grocer_connections_connected_by_member_id_family_id_fkey"
      columns: ["connected_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "grocer_connections_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"grocery_order_runs": {
                  Row: {
                    "browser_minutes": number | null,"browserbase_session_id": string | null,"error_message": string | null,"estimated_cost_cents": number | null,"family_id": string,"finished_at": string | null,"grocer_connection_id": string | null,"id": string,"instacart_list_url": string | null,"item_results": NonNullable<Json>,"items_added": number | null,"items_total": number | null,"live_view_url": string | null,"llm_tokens_used": number | null,"queued_at": string,"requested_by_member_id": string | null,"shopping_list_id": string,"started_at": string | null,"status": string,"substitutions": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "browser_minutes"?: number | null,"browserbase_session_id"?: string | null,"error_message"?: string | null,"estimated_cost_cents"?: number | null,"family_id": string,"finished_at"?: string | null,"grocer_connection_id"?: string | null,"id"?: string,"instacart_list_url"?: string | null,"item_results"?: NonNullable<Json>,"items_added"?: number | null,"items_total"?: number | null,"live_view_url"?: string | null,"llm_tokens_used"?: number | null,"queued_at"?: string,"requested_by_member_id"?: string | null,"shopping_list_id": string,"started_at"?: string | null,"status"?: string,"substitutions"?: NonNullable<Json>
                  }
                  Update: {
                    "browser_minutes"?: number | null,"browserbase_session_id"?: string | null,"error_message"?: string | null,"estimated_cost_cents"?: number | null,"family_id"?: string,"finished_at"?: string | null,"grocer_connection_id"?: string | null,"id"?: string,"instacart_list_url"?: string | null,"item_results"?: NonNullable<Json>,"items_added"?: number | null,"items_total"?: number | null,"live_view_url"?: string | null,"llm_tokens_used"?: number | null,"queued_at"?: string,"requested_by_member_id"?: string | null,"shopping_list_id"?: string,"started_at"?: string | null,"status"?: string,"substitutions"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "grocery_order_runs_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grocery_order_runs_grocer_connection_id_family_id_fkey"
      columns: ["grocer_connection_id","family_id"]
isOneToOne: false
      referencedRelation: "grocer_connections"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "grocery_order_runs_requested_by_member_id_family_id_fkey"
      columns: ["requested_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "grocery_order_runs_shopping_list_id_family_id_fkey"
      columns: ["shopping_list_id","family_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"household_items": {
                  Row: {
                    "archived_at": string | null,"brand": string | null,"category": string | null,"created_at": string,"created_by_member_id": string | null,"family_id": string,"id": string,"last_purchased_at": string | null,"name": string,"needed_at": string | null,"needed_by_member_id": string | null,"photo_url": string | null,"reorder_cadence_days": number | null,"size": string | null,"specs_note": string | null,"store_product_cache_id": string | null,"upc": string | null,"updated_at": string,"where_to_buy": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"brand"?: string | null,"category"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id": string,"id"?: string,"last_purchased_at"?: string | null,"name": string,"needed_at"?: string | null,"needed_by_member_id"?: string | null,"photo_url"?: string | null,"reorder_cadence_days"?: number | null,"size"?: string | null,"specs_note"?: string | null,"store_product_cache_id"?: string | null,"upc"?: string | null,"updated_at"?: string,"where_to_buy"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"brand"?: string | null,"category"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id"?: string,"id"?: string,"last_purchased_at"?: string | null,"name"?: string,"needed_at"?: string | null,"needed_by_member_id"?: string | null,"photo_url"?: string | null,"reorder_cadence_days"?: number | null,"size"?: string | null,"specs_note"?: string | null,"store_product_cache_id"?: string | null,"upc"?: string | null,"updated_at"?: string,"where_to_buy"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_items_created_by_member_id_family_id_fkey"
      columns: ["created_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "household_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_items_needed_by_member_id_family_id_fkey"
      columns: ["needed_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "household_items_store_product_cache_id_family_id_fkey"
      columns: ["store_product_cache_id","family_id"]
isOneToOne: false
      referencedRelation: "store_product_cache"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"kid_device_codes": {
                  Row: {
                    "code_hash": string,"created_at": string,"created_by_member_id": string | null,"expires_at": string,"family_id": string,"id": string,"member_id": string,"token_hash": string | null,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"created_by_member_id"?: string | null,"expires_at"?: string,"family_id": string,"id"?: string,"member_id": string,"token_hash"?: string | null,"used_at"?: string | null
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"created_by_member_id"?: string | null,"expires_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string,"token_hash"?: string | null,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kid_device_codes_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kid_device_codes_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"kid_devices": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"label": string | null,"last_seen_at": string | null,"member_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"label"?: string | null,"last_seen_at"?: string | null,"member_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"label"?: string | null,"last_seen_at"?: string | null,"member_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kid_devices_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kid_devices_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"kid_login_attempts": {
                  Row: {
                    "client_key": string,"created_at": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_key": string,"created_at"?: string,"id"?: never
                  }
                  Update: {
                    "client_key"?: string,"created_at"?: string,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"kid_points": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"kind": string,"label": string,"member_id": string,"points": number,"source_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"kind": string,"label": string,"member_id": string,"points": number,"source_key": string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"kind"?: string,"label"?: string,"member_id"?: string,"points"?: number,"source_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kid_points_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kid_points_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"meal_plan_entries": {
                  Row: {
                    "chosen_by_member_id": string | null,"created_at": string,"custom_label": string | null,"family_id": string,"id": string,"meal_slot": string,"meal_week_id": string,"plan_date": string,"recipe_id": string | null,"servings": number | null,"updated_at": string,"vote_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chosen_by_member_id"?: string | null,"created_at"?: string,"custom_label"?: string | null,"family_id": string,"id"?: string,"meal_slot": string,"meal_week_id": string,"plan_date": string,"recipe_id"?: string | null,"servings"?: number | null,"updated_at"?: string,"vote_count"?: number | null
                  }
                  Update: {
                    "chosen_by_member_id"?: string | null,"created_at"?: string,"custom_label"?: string | null,"family_id"?: string,"id"?: string,"meal_slot"?: string,"meal_week_id"?: string,"plan_date"?: string,"recipe_id"?: string | null,"servings"?: number | null,"updated_at"?: string,"vote_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_plan_entries_chosen_by_member_id_family_id_fkey"
      columns: ["chosen_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_plan_entries_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plan_entries_meal_week_id_family_id_fkey"
      columns: ["meal_week_id","family_id"]
isOneToOne: false
      referencedRelation: "meal_weeks"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_plan_entries_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"meal_ratings": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"meal_plan_entry_id": string,"member_id": string,"recipe_id": string,"stars": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"meal_plan_entry_id": string,"member_id": string,"recipe_id": string,"stars": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"meal_plan_entry_id"?: string,"member_id"?: string,"recipe_id"?: string,"stars"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_ratings_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ratings_meal_plan_entry_id_fkey"
      columns: ["meal_plan_entry_id"]
isOneToOne: false
      referencedRelation: "meal_plan_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ratings_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_ratings_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"meal_votes": {
                  Row: {
                    "created_at": string,"day_of_week": number | null,"family_id": string,"id": string,"meal_slot": string,"meal_week_id": string,"member_id": string,"rank": number,"recipe_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day_of_week"?: number | null,"family_id": string,"id"?: string,"meal_slot": string,"meal_week_id": string,"member_id": string,"rank"?: number,"recipe_id": string
                  }
                  Update: {
                    "created_at"?: string,"day_of_week"?: number | null,"family_id"?: string,"id"?: string,"meal_slot"?: string,"meal_week_id"?: string,"member_id"?: string,"rank"?: number,"recipe_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_votes_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_votes_meal_week_id_family_id_fkey"
      columns: ["meal_week_id","family_id"]
isOneToOne: false
      referencedRelation: "meal_weeks"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_votes_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_votes_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"meal_week_options": {
                  Row: {
                    "added_by_member_id": string | null,"created_at": string,"family_id": string,"id": string,"meal_slot": string,"meal_week_id": string,"recipe_id": string,"veto_reason": string | null,"vetoed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by_member_id"?: string | null,"created_at"?: string,"family_id": string,"id"?: string,"meal_slot": string,"meal_week_id": string,"recipe_id": string,"veto_reason"?: string | null,"vetoed_at"?: string | null
                  }
                  Update: {
                    "added_by_member_id"?: string | null,"created_at"?: string,"family_id"?: string,"id"?: string,"meal_slot"?: string,"meal_week_id"?: string,"recipe_id"?: string,"veto_reason"?: string | null,"vetoed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_week_options_added_by_member_id_family_id_fkey"
      columns: ["added_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_week_options_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_week_options_meal_week_id_family_id_fkey"
      columns: ["meal_week_id","family_id"]
isOneToOne: false
      referencedRelation: "meal_weeks"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_week_options_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"meal_weeks": {
                  Row: {
                    "created_at": string,"family_id": string,"finalized_at": string | null,"finalized_by_member_id": string | null,"id": string,"status": string,"updated_at": string,"voting_closes_at": string | null,"voting_opens_at": string | null,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"finalized_at"?: string | null,"finalized_by_member_id"?: string | null,"id"?: string,"status"?: string,"updated_at"?: string,"voting_closes_at"?: string | null,"voting_opens_at"?: string | null,"week_start": string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"finalized_at"?: string | null,"finalized_by_member_id"?: string | null,"id"?: string,"status"?: string,"updated_at"?: string,"voting_closes_at"?: string | null,"voting_opens_at"?: string | null,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_weeks_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_weeks_finalized_by_member_id_family_id_fkey"
      columns: ["finalized_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"pantry_items": {
                  Row: {
                    "canonical_ingredient_id": string | null,"category": string | null,"created_at": string,"created_by_member_id": string | null,"display_name": string,"family_id": string,"id": string,"kind": string,"quantity": number | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "canonical_ingredient_id"?: string | null,"category"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"display_name": string,"family_id": string,"id"?: string,"kind": string,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "canonical_ingredient_id"?: string | null,"category"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"display_name"?: string,"family_id"?: string,"id"?: string,"kind"?: string,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pantry_items_canonical_ingredient_id_fkey"
      columns: ["canonical_ingredient_id"]
isOneToOne: false
      referencedRelation: "canonical_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pantry_items_created_by_member_id_family_id_fkey"
      columns: ["created_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "pantry_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"family_id": string,"id": string,"last_used_at": string | null,"member_id": string,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"family_id": string,"id"?: string,"last_used_at"?: string | null,"member_id": string,"p256dh": string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"family_id"?: string,"id"?: string,"last_used_at"?: string | null,"member_id"?: string,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_member_id_family_id_fkey"
      columns: ["member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "canonical_ingredient_id": string | null,"family_id": string,"id": string,"is_optional": boolean,"preparation": string | null,"quantity": number | null,"quantity_base": number | null,"raw_text": string,"recipe_id": string,"sort_order": number,"unit": string | null,"unit_kind": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "canonical_ingredient_id"?: string | null,"family_id": string,"id"?: string,"is_optional"?: boolean,"preparation"?: string | null,"quantity"?: number | null,"quantity_base"?: number | null,"raw_text": string,"recipe_id": string,"sort_order"?: number,"unit"?: string | null,"unit_kind"?: string | null
                  }
                  Update: {
                    "canonical_ingredient_id"?: string | null,"family_id"?: string,"id"?: string,"is_optional"?: boolean,"preparation"?: string | null,"quantity"?: number | null,"quantity_base"?: number | null,"raw_text"?: string,"recipe_id"?: string,"sort_order"?: number,"unit"?: string | null,"unit_kind"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_canonical_ingredient_id_fkey"
      columns: ["canonical_ingredient_id"]
isOneToOne: false
      referencedRelation: "canonical_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "archived_at": string | null,"cook_minutes": number | null,"created_at": string,"created_by_member_id": string | null,"description": string | null,"extraction_status": string,"family_id": string,"id": string,"image_url": string | null,"instructions": NonNullable<Json>,"meal_slots": (string)[],"prep_minutes": number | null,"raw_extract_json": Json | null,"servings": number | null,"source_name": string | null,"source_type": string,"source_url": string | null,"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"cook_minutes"?: number | null,"created_at"?: string,"created_by_member_id"?: string | null,"description"?: string | null,"extraction_status"?: string,"family_id": string,"id"?: string,"image_url"?: string | null,"instructions"?: NonNullable<Json>,"meal_slots"?: (string)[],"prep_minutes"?: number | null,"raw_extract_json"?: Json | null,"servings"?: number | null,"source_name"?: string | null,"source_type"?: string,"source_url"?: string | null,"tags"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"cook_minutes"?: number | null,"created_at"?: string,"created_by_member_id"?: string | null,"description"?: string | null,"extraction_status"?: string,"family_id"?: string,"id"?: string,"image_url"?: string | null,"instructions"?: NonNullable<Json>,"meal_slots"?: (string)[],"prep_minutes"?: number | null,"raw_extract_json"?: Json | null,"servings"?: number | null,"source_name"?: string | null,"source_type"?: string,"source_url"?: string | null,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_created_by_member_id_family_id_fkey"
      columns: ["created_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "recipes_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_list_items": {
                  Row: {
                    "added_by_member_id": string | null,"already_have": boolean,"canonical_ingredient_id": string | null,"category": string | null,"created_at": string,"display_name": string,"family_id": string,"household_item_id": string | null,"id": string,"is_checked": boolean,"notes": string | null,"preferred_store_product_cache_id": string | null,"quantity": number | null,"shopping_list_id": string,"source_recipe_ids": (string)[],"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by_member_id"?: string | null,"already_have"?: boolean,"canonical_ingredient_id"?: string | null,"category"?: string | null,"created_at"?: string,"display_name": string,"family_id": string,"household_item_id"?: string | null,"id"?: string,"is_checked"?: boolean,"notes"?: string | null,"preferred_store_product_cache_id"?: string | null,"quantity"?: number | null,"shopping_list_id": string,"source_recipe_ids"?: (string)[],"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "added_by_member_id"?: string | null,"already_have"?: boolean,"canonical_ingredient_id"?: string | null,"category"?: string | null,"created_at"?: string,"display_name"?: string,"family_id"?: string,"household_item_id"?: string | null,"id"?: string,"is_checked"?: boolean,"notes"?: string | null,"preferred_store_product_cache_id"?: string | null,"quantity"?: number | null,"shopping_list_id"?: string,"source_recipe_ids"?: (string)[],"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_list_items_added_by_member_id_family_id_fkey"
      columns: ["added_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "shopping_list_items_canonical_ingredient_id_fkey"
      columns: ["canonical_ingredient_id"]
isOneToOne: false
      referencedRelation: "canonical_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_list_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_list_items_household_item_id_family_id_fkey"
      columns: ["household_item_id","family_id"]
isOneToOne: false
      referencedRelation: "household_items"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "shopping_list_items_preferred_store_product_cache_id_famil_fkey"
      columns: ["preferred_store_product_cache_id","family_id"]
isOneToOne: false
      referencedRelation: "store_product_cache"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "shopping_list_items_shopping_list_id_family_id_fkey"
      columns: ["shopping_list_id","family_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"shopping_lists": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by_member_id": string | null,"family_id": string,"id": string,"meal_week_id": string | null,"name": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id": string,"id"?: string,"meal_week_id"?: string | null,"name": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by_member_id"?: string | null,"family_id"?: string,"id"?: string,"meal_week_id"?: string | null,"name"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_lists_created_by_member_id_family_id_fkey"
      columns: ["created_by_member_id","family_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "shopping_lists_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_lists_meal_week_id_family_id_fkey"
      columns: ["meal_week_id","family_id"]
isOneToOne: false
      referencedRelation: "meal_weeks"
      referencedColumns: ["id","family_id"]
    }
                  ]
                },"store_product_cache": {
                  Row: {
                    "canonical_ingredient_id": string | null,"created_at": string,"family_id": string,"id": string,"item_key": string | null,"last_price_cents": number | null,"last_verified_at": string | null,"match_confidence": number | null,"package_size": string | null,"product_name": string,"product_url": string | null,"provider": string,"sku": string | null,"upc": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "canonical_ingredient_id"?: string | null,"created_at"?: string,"family_id": string,"id"?: string,"item_key"?: string | null,"last_price_cents"?: number | null,"last_verified_at"?: string | null,"match_confidence"?: number | null,"package_size"?: string | null,"product_name": string,"product_url"?: string | null,"provider": string,"sku"?: string | null,"upc"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "canonical_ingredient_id"?: string | null,"created_at"?: string,"family_id"?: string,"id"?: string,"item_key"?: string | null,"last_price_cents"?: number | null,"last_verified_at"?: string | null,"match_confidence"?: number | null,"package_size"?: string | null,"product_name"?: string,"product_url"?: string | null,"provider"?: string,"sku"?: string | null,"upc"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_product_cache_canonical_ingredient_id_fkey"
      columns: ["canonical_ingredient_id"]
isOneToOne: false
      referencedRelation: "canonical_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "store_product_cache_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "billing_interval": string | null,"created_at": string,"current_period_end": string | null,"family_id": string,"grocer_runs_used_this_period": number,"id": string,"monthly_grocer_run_limit": number,"period_started_at": string,"plan": string,"status": string,"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_interval"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"family_id": string,"grocer_runs_used_this_period"?: number,"id"?: string,"monthly_grocer_run_limit"?: number,"period_started_at"?: string,"plan"?: string,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "billing_interval"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"family_id"?: string,"grocer_runs_used_this_period"?: number,"id"?: string,"monthly_grocer_run_limit"?: number,"period_started_at"?: string,"plan"?: string,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: true
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"upc_catalog_cache": {
                  Row: {
                    "brand": string | null,"category": string | null,"fetched_at": string,"found": boolean,"image_url": string | null,"raw_lookup_json": Json | null,"size_or_specs": string | null,"source": string,"title": string | null,"upc": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"category"?: string | null,"fetched_at"?: string,"found"?: boolean,"image_url"?: string | null,"raw_lookup_json"?: Json | null,"size_or_specs"?: string | null,"source": string,"title"?: string | null,"upc": string,"updated_at"?: string
                  }
                  Update: {
                    "brand"?: string | null,"category"?: string | null,"fetched_at"?: string,"found"?: boolean,"image_url"?: string | null,"raw_lookup_json"?: Json | null,"size_or_specs"?: string | null,"source"?: string,"title"?: string | null,"upc"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "meal_week_option_tallies": {
                  Row: {
                    "family_id": string,"meal_slot": string,"meal_week_id": string,"option_id": string,"recipe_id": string,"veto_reason": string | null,"vetoed_at": string | null,"vote_count": number,"voter_member_ids": (string)[]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "meal_week_options_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_week_options_meal_week_id_family_id_fkey"
      columns: ["meal_week_id","family_id"]
isOneToOne: false
      referencedRelation: "meal_weeks"
      referencedColumns: ["id","family_id"]
    },{
      foreignKeyName: "meal_week_options_recipe_id_family_id_fkey"
      columns: ["recipe_id","family_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id","family_id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_family_invite":
{ Args: { "p_code": string,"p_display_name": string }; Returns: string
                           },
"allow_kid_login_attempt":
{ Args: { "p_client_key": string }; Returns: boolean
                           },
"clear_member_pin":
{ Args: { "p_member_id": string }; Returns: undefined
                           },
"create_calendar_feed":
{ Args: { "p_family_id": string }; Returns: string
                           },
"create_family":
{ Args: { "p_display_name": string,"p_name": string }; Returns: string
                           },
"create_family_invite":
{ Args: { "p_family_id": string }; Returns: string
                           },
"create_kid_device_code":
{ Args: { "p_member_id": string }; Returns: {
              "code": string,"token": string
            }[]
                           },
"family_pin_status":
{ Args: { "p_family_id": string }; Returns: {
              "has_pin": boolean,"member_id": string
            }[]
                           },
"get_connected_account_tokens":
{ Args: { "p_account_id": string }; Returns: string
                           },
"get_invite_preview":
{ Args: { "p_code": string }; Returns: {
              "expires_at": string,"family_name": string,"invited_by": string,"is_valid": boolean,"role": string
            }[]
                           },
"leave_family":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"revoke_calendar_feed":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"set_connected_account_tokens":
{ Args: { "p_account_id": string,"p_tokens": string }; Returns: undefined
                           },
"set_household_item_needed":
{ Args: { "p_as_member"?: string,"p_item_id": string,"p_needed": boolean }; Returns: undefined
                           },
"set_list_item_checked":
{ Args: { "p_checked": boolean,"p_item_id": string }; Returns: undefined
                           },
"set_member_pin":
{ Args: { "p_member_id": string,"p_pin": string }; Returns: undefined
                           },
"verify_member_pin":
{ Args: { "p_member_id": string,"p_pin": string }; Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
