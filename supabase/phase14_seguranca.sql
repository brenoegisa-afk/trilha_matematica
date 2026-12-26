-- ============================================
-- FASE 14: Segurança dos dados das crianças
-- ============================================
-- Rode no SQL Editor do Supabase DEPOIS de phase13 e ANTES de publicar o app
-- desta versão (o app passa a usar get_class_by_code e guardian_consent_at).
-- Teste primeiro num projeto de homologação.
-- ============================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Turmas deixam de ser listáveis por qualquer pessoa.
DROP POLICY IF EXISTS "Anyone can lookup class by access_code" ON public.classes;
DROP POLICY IF EXISTS "Classes are viewable by everyone" ON public.classes;
DROP POLICY IF EXISTS "Teacher reads own classes" ON public.classes;
CREATE POLICY "Teacher reads own classes"
ON public.classes FOR SELECT TO authenticated
USING (teacher_id = auth.uid());

-- Quem tem o código descobre só a turma daquele código.
CREATE OR REPLACE FUNCTION public.get_class_by_code(p_access_code text)
RETURNS TABLE (id uuid, active_focus_skill text)
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
    SELECT c.id, c.active_focus_skill FROM public.classes c
    WHERE upper(c.access_code) = upper(p_access_code)
    LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_class_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_class_by_code(text) TO anon, authenticated;

-- 2. Limite de tentativas de PIN.
CREATE TABLE IF NOT EXISTS public.student_login_attempts (
    student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    failures integer NOT NULL DEFAULT 0,
    locked_until timestamptz
);
-- Sem policies: só as funções SECURITY DEFINER enxergam.
ALTER TABLE public.student_login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_login_attempts FROM PUBLIC, anon, authenticated;

-- PIN trocado pelo professor libera o bloqueio.
CREATE OR REPLACE FUNCTION public.clear_login_attempts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    DELETE FROM public.student_login_attempts WHERE student_id = NEW.id;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_clear_login_attempts ON public.profiles;
CREATE TRIGGER profiles_clear_login_attempts
AFTER UPDATE OF secret_code ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.clear_login_attempts();

-- 3. Login: com limite e devolvendo TODO o progresso (inclui a tabuada).
DROP FUNCTION IF EXISTS public.student_login(uuid, text);
CREATE FUNCTION public.student_login(p_student_id uuid, p_pin text)
RETURNS TABLE (
    id uuid, name text, class_id uuid, total_score integer, stars integer,
    streak integer, user_id uuid, skills_mastery jsonb, srs_reviews jsonb,
    node_mastery jsonb, tabuada_mastery jsonb, equipped_hero text, hero_config jsonb
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
#variable_conflict use_column
DECLARE
    v_uid uuid := auth.uid();
    v_hash text;
    v_failures integer := 0;
    v_locked timestamptz;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'É necessária uma sessão (mesmo anônima) para login.';
    END IF;

    -- FOR UPDATE impede tentativas em paralelo de furar o contador.
    SELECT p.secret_code INTO v_hash FROM public.profiles p
     WHERE p.id = p_student_id FOR UPDATE;
    IF NOT FOUND THEN RETURN; END IF;

    SELECT a.failures, a.locked_until INTO v_failures, v_locked
      FROM public.student_login_attempts a WHERE a.student_id = p_student_id;
    v_failures := COALESCE(v_failures, 0);

    IF v_failures >= 20 THEN
        RAISE EXCEPTION 'Muitas tentativas. Peça ao professor um novo PIN.';
    END IF;
    IF v_locked > now() THEN
        RAISE EXCEPTION 'Muitas tentativas. Espere 15 minutos.';
    END IF;

    IF v_hash IS DISTINCT FROM encode(digest(p_pin, 'sha256'), 'hex') THEN
        -- Retorna vazio (sem RAISE) para o contador não ser desfeito.
        INSERT INTO public.student_login_attempts AS a (student_id, failures)
        VALUES (p_student_id, 1)
        ON CONFLICT (student_id) DO UPDATE
           SET failures = a.failures + 1,
               locked_until = CASE WHEN (a.failures + 1) % 5 = 0
                                   THEN now() + interval '15 minutes' END;
        RETURN;
    END IF;

    DELETE FROM public.student_login_attempts a WHERE a.student_id = p_student_id;
    UPDATE public.profiles p SET user_id = v_uid, last_sync = now() WHERE p.id = p_student_id;

    RETURN QUERY
        SELECT p.id, p.name, p.class_id, p.total_score, p.stars, p.streak,
               p.user_id, p.skills_mastery, p.srs_reviews, p.node_mastery,
               p.tabuada_mastery, p.equipped_hero, p.hero_config
        FROM public.profiles p WHERE p.id = p_student_id;
END;
$$;
REVOKE ALL ON FUNCTION public.student_login(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.student_login(uuid, text) TO anon, authenticated;

-- 4. Escrita de perfis: ninguém cria aluno na turma de outra pessoa.
CREATE OR REPLACE FUNCTION public.is_class_teacher(p_class_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.classes c
                   WHERE c.id = p_class_id AND c.teacher_id = auth.uid());
$$;

-- Necessário porque o app sincroniza com upsert, que passa pela policy de INSERT.
CREATE OR REPLACE FUNCTION public.is_my_profile(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles p
                   WHERE p.id = p_id AND p.user_id = auth.uid());
$$;

DROP POLICY IF EXISTS "Authenticated or anon can insert profiles" ON public.profiles;
CREATE POLICY "Authenticated or anon can insert profiles"
ON public.profiles FOR INSERT
WITH CHECK (
    public.is_class_teacher(class_id)
    OR (user_id = auth.uid() AND (class_id IS NULL OR public.is_my_profile(id)))
);

-- O aluno não troca de turma sozinho.
CREATE OR REPLACE FUNCTION public.guard_profile_class()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR NEW.class_id IS NOT DISTINCT FROM OLD.class_id THEN
        RETURN NEW;
    END IF;
    IF NEW.class_id IS NOT NULL THEN
        IF NOT public.is_class_teacher(NEW.class_id) THEN
            RAISE EXCEPTION 'Somente o professor pode mudar a turma do aluno.';
        END IF;
    ELSIF EXISTS (SELECT 1 FROM public.classes c
                  WHERE c.id = OLD.class_id AND c.teacher_id <> auth.uid()) THEN
        -- Turma ainda existe: um envio incompleto do app não remove o aluno.
        NEW.class_id := OLD.class_id;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_guard_class ON public.profiles;
CREATE TRIGGER profiles_guard_class
BEFORE UPDATE OF class_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_class();

-- 5. Sessões de jogo: só do próprio aluno, na própria turma.
DROP POLICY IF EXISTS "Insert game session with class" ON public.game_sessions;
CREATE POLICY "Insert game session with class"
ON public.game_sessions FOR INSERT
WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id::text = game_sessions.player_id::text
      AND p.class_id::text = game_sessions.class_id::text
      AND p.user_id = auth.uid()
));

-- 6. Registro do consentimento do responsável (declarado pelo professor).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_consent_at timestamptz;

COMMIT;

-- CONFIRA depois: não pode sobrar policy permissiva criada pelo painel.
--   SELECT tablename, policyname, cmd, qual, with_check FROM pg_policies
--   WHERE schemaname = 'public' ORDER BY tablename, cmd;
