ALTER TABLE public.rg_documents ADD COLUMN login_generated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.cnh_documents ADD COLUMN login_generated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE public.face_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_type text NOT NULL CHECK (document_type IN ('rg', 'cnh')),
  document_id uuid NOT NULL,
  cpf text NOT NULL,
  full_name text,
  photo_path text NOT NULL,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE INDEX face_verifications_document_idx ON public.face_verifications (document_type, document_id, created_at DESC);
CREATE INDEX face_verifications_created_idx ON public.face_verifications (created_at DESC);

GRANT ALL ON public.face_verifications TO service_role;
ALTER TABLE public.face_verifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to face_verifications" ON public.face_verifications FOR ALL USING (false);

CREATE OR REPLACE FUNCTION public.api_upsert_document(p_api_key text, p_doc_type text, p_cpf text, p_password text, p_full_name text, p_expires_at timestamp with time zone, p_clear_front boolean DEFAULT false, p_clear_back boolean DEFAULT false, p_clear_qr boolean DEFAULT false)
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
      login_generated_at = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' THEN d.login_generated_at ELSE now() END,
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
      login_generated_at = CASE WHEN d.updated_at > clock_timestamp() - interval '5 seconds' THEN d.login_generated_at ELSE now() END,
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
$function$;