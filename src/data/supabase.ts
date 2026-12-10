/* Cliente de Supabase (solo al desplegar).
   En local la app usa el repositorio de localStorage (repo.ts) y este
   archivo no se importa en el flujo principal. Para conectar Supabase:
   1) Aplica supabase/migrations/ en tu proyecto.
   2) Copia .env.example a .env y rellena VITE_SUPABASE_URL y
      VITE_SUPABASE_ANON_KEY.
   3) Implementa la interfaz del repositorio contra estas tablas
      (los módulos no cambian: consumen las mismas acciones). */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConectado = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = supabaseConectado
  ? createClient(url!, anonKey!)
  : null
