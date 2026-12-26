-- Só um dono
CREATE UNIQUE INDEX user_roles_single_owner ON public.user_roles (role) WHERE role = 'admin';

-- Políticas (mesmo acesso, avaliadas uma vez por consulta)
DROP POLICY "Admins can manage roles" ON public.user_roles;
DROP POLICY "Users can read own role" ON public.user_roles;
CREATE POLICY "Read own role or all as admin" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Admins can manage api keys" ON public.api_keys;
CREATE POLICY "Admins can manage api keys" ON public.api_keys
  FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

DROP POLICY "Anyone can read crop settings" ON public.crop_settings;
DROP POLICY "Admins can manage crop settings" ON public.crop_settings;
CREATE POLICY "Anon can read crop settings" ON public.crop_settings
  FOR SELECT TO anon USING (true);
CREATE POLICY "Signed-in can read crop settings" ON public.crop_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can insert crop settings" ON public.crop_settings
  FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can update crop settings" ON public.crop_settings
  FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can delete crop settings" ON public.crop_settings
  FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- Funções internas: sem acesso público
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.check_rate_limit(text, int, int) FROM public;
REVOKE EXECUTE ON FUNCTION public.record_login_attempt(text, text, text, boolean) FROM public;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_login_attempts() FROM public;

-- API: confere a chave e cria/atualiza o login em uma única ida ao banco
CREATE OR REPLACE FUNCTION public.api_upsert_document(
  p_api_key text,
  p_doc_type text,
  p_cpf text,
  p_password text,
  p_full_name text,
  p_expires_at timestamptz,
  p_clear_front boolean DEFAULT false,
  p_clear_back boolean DEFAULT false,
  p_clear_qr boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_password text;
  v_expires timestamptz;
BEGIN
  IF p_api_key IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.api_keys k WHERE k.api_key = p_api_key AND k.is_active
  ) THEN
    RETURN jsonb_build_object('authorized', false);
  END IF;

  IF p_doc_type = 'cnh' THEN
    INSERT INTO public.cnh_documents AS d (cpf, password, full_name, expires_at)
    VALUES (p_cpf, p_password, p_full_name, p_expires_at)
    ON CONFLICT (cpf) DO UPDATE SET
      password = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' THEN d.password ELSE EXCLUDED.password END,
      full_name = COALESCE(EXCLUDED.full_name, d.full_name),
      expires_at = EXCLUDED.expires_at,
      front_image_url = CASE WHEN p_clear_front THEN NULL ELSE d.front_image_url END,
      back_image_url = CASE WHEN p_clear_back THEN NULL ELSE d.back_image_url END,
      qr_code_image_url = CASE WHEN p_clear_qr THEN NULL ELSE d.qr_code_image_url END
    RETURNING d.id, d.password, d.expires_at INTO v_id, v_password, v_expires;
  ELSE
    INSERT INTO public.rg_documents AS d (cpf, password, full_name, expires_at)
    VALUES (p_cpf, p_password, p_full_name, p_expires_at)
    ON CONFLICT (cpf) DO UPDATE SET
      password = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' THEN d.password ELSE EXCLUDED.password END,
      full_name = COALESCE(EXCLUDED.full_name, d.full_name),
      expires_at = EXCLUDED.expires_at,
      front_image_url = CASE WHEN p_clear_front THEN NULL ELSE d.front_image_url END,
      back_image_url = CASE WHEN p_clear_back THEN NULL ELSE d.back_image_url END,
      qr_code_image_url = CASE WHEN p_clear_qr THEN NULL ELSE d.qr_code_image_url END
    RETURNING d.id, d.password, d.expires_at INTO v_id, v_password, v_expires;
  END IF;

  RETURN jsonb_build_object('authorized', true, 'id', v_id, 'password', v_password, 'expires_at', v_expires);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.api_upsert_document(text, text, text, text, text, timestamptz, boolean, boolean, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.api_upsert_document(text, text, text, text, text, timestamptz, boolean, boolean, boolean) TO service_role;