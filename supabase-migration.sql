
-- =====================================================
-- PLAYZONE – Datenbank-Erweiterung
-- =====================================================

-- 1. Kategorien ergänzen
ALTER TABLE public.games
ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Sonstiges';


-- 2. Tabelle für Spielaufrufe
CREATE TABLE IF NOT EXISTS public.game_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    game_id uuid NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    viewed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.game_events ENABLE ROW LEVEL SECURITY;

-- Direkter Zugriff auf Aufrufdaten ist nicht erlaubt
REVOKE ALL ON public.game_events FROM anon, authenticated;


-- 3. Funktion zum Erfassen eines Spielaufrufs
CREATE OR REPLACE FUNCTION public.record_game_view(p_game_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    INSERT INTO public.game_events (game_id)
    SELECT id
    FROM public.games
    WHERE id = p_game_id;
$$;

REVOKE ALL ON FUNCTION public.record_game_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_game_view(uuid)
TO anon, authenticated;


-- 4. Admin-Statistiken
CREATE OR REPLACE FUNCTION public.get_admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    result jsonb;
BEGIN
    -- Nur freigeschaltete Administratoren dürfen Statistiken lesen
    IF NOT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    ) THEN
        RAISE EXCEPTION 'Administrator-Berechtigung erforderlich';
    END IF;

    SELECT jsonb_build_object(
        'total_views',
        (SELECT COUNT(*) FROM public.game_events),

        'total_games',
        (SELECT COUNT(*) FROM public.games),

        'total_categories',
        (SELECT COUNT(DISTINCT category) FROM public.games),

        'top_game',
        (
            SELECT g.title
            FROM public.game_events e
            JOIN public.games g ON g.id = e.game_id
            GROUP BY g.id, g.title
            ORDER BY COUNT(*) DESC, g.title ASC
            LIMIT 1
        ),

        'top_category',
        (
            SELECT g.category
            FROM public.game_events e
            JOIN public.games g ON g.id = e.game_id
            GROUP BY g.category
            ORDER BY COUNT(*) DESC, g.category ASC
            LIMIT 1
        )
    )
    INTO result;

    RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_stats() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_stats() FROM anon;

GRANT EXECUTE ON FUNCTION public.get_admin_stats()
TO authenticated;


-- Fertig
