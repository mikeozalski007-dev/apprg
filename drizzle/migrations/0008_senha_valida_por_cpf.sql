-- Senha única por CPF: a do documento criado por último vale para os dois.
UPDATE public.rg_documents r
SET password = c.password
FROM public.cnh_documents c
WHERE r.cpf = c.cpf AND r.password <> c.password AND c.login_generated_at > r.login_generated_at;

UPDATE public.cnh_documents c
SET password = r.password
FROM public.rg_documents r
WHERE r.cpf = c.cpf AND r.password <> c.password AND r.login_generated_at >= c.login_generated_at;

CREATE OR REPLACE FUNCTION public.api_upsert_document(p_api_key text, p_doc_type text, p_cpf text, p_password text, p_full_name text, p_expires_at timestamp with time zone, p_clear_front boolean DEFAULT false, p_clear_back boolean DEFAULT false, p_clear_qr boolean DEFAULT false, p_force_password boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
      login_generated_at = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' AND (NOT p_force_password OR d.password = EXCLUDED.password) THEN d.login_generated_at ELSE now() END,
      password = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' AND NOT p_force_password THEN d.password ELSE EXCLUDED.password END,
      full_name = COALESCE(EXCLUDED.full_name, d.full_name),
      expires_at = EXCLUDED.expires_at,
      front_image_url = CASE WHEN p_clear_front THEN NULL ELSE d.front_image_url END,
      back_image_url = CASE WHEN p_clear_back THEN NULL ELSE d.back_image_url END,
      qr_code_image_url = CASE WHEN p_clear_qr THEN NULL ELSE d.qr_code_image_url END
    RETURNING d.id, d.password, d.expires_at INTO v_id, v_password, v_expires;

    -- Uma senha por CPF: a do documento que acabou de ser criado vale para o outro também.
    UPDATE public.rg_documents SET password = v_password WHERE cpf = p_cpf AND password <> v_password;
  ELSE
    INSERT INTO public.rg_documents AS d (cpf, password, full_name, expires_at)
    VALUES (p_cpf, p_password, p_full_name, p_expires_at)
    ON CONFLICT (cpf) DO UPDATE SET
      login_generated_at = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' AND (NOT p_force_password OR d.password = EXCLUDED.password) THEN d.login_generated_at ELSE now() END,
      password = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' AND NOT p_force_password THEN d.password ELSE EXCLUDED.password END,
      full_name = COALESCE(EXCLUDED.full_name, d.full_name),
      expires_at = EXCLUDED.expires_at,
      front_image_url = CASE WHEN p_clear_front THEN NULL ELSE d.front_image_url END,
      back_image_url = CASE WHEN p_clear_back THEN NULL ELSE d.back_image_url END,
      qr_code_image_url = CASE WHEN p_clear_qr THEN NULL ELSE d.qr_code_image_url END
    RETURNING d.id, d.password, d.expires_at INTO v_id, v_password, v_expires;

    UPDATE public.cnh_documents SET password = v_password WHERE cpf = p_cpf AND password <> v_password;
  END IF;

  RETURN jsonb_build_object('authorized', true, 'id', v_id, 'password', v_password, 'expires_at', v_expires);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.api_upsert_document(text, text, text, text, text, timestamptz, boolean, boolean, boolean, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.api_upsert_document(text, text, text, text, text, timestamptz, boolean, boolean, boolean, boolean) TO service_role;