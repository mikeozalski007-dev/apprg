-- ============ CROP SETTINGS ============
CREATE TABLE public.crop_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'default',
  front_x NUMERIC NOT NULL DEFAULT 0,
  front_y NUMERIC NOT NULL DEFAULT 0,
  front_width NUMERIC NOT NULL DEFAULT 100,
  front_height NUMERIC NOT NULL DEFAULT 100,
  back_x NUMERIC NOT NULL DEFAULT 0,
  back_y NUMERIC NOT NULL DEFAULT 0,
  back_width NUMERIC NOT NULL DEFAULT 100,
  back_height NUMERIC NOT NULL DEFAULT 100,
  qr_x NUMERIC NOT NULL DEFAULT 0,
  qr_y NUMERIC NOT NULL DEFAULT 0,
  qr_width NUMERIC NOT NULL DEFAULT 100,
  qr_height NUMERIC NOT NULL DEFAULT 100,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX idx_crop_settings_name ON public.crop_settings(name);

GRANT SELECT ON public.crop_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crop_settings TO authenticated;
GRANT ALL ON public.crop_settings TO service_role;
ALTER TABLE public.crop_settings ENABLE ROW LEVEL SECURITY;

-- ============ ROLES ============
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.owner_exists()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin')
$$;
GRANT EXECUTE ON FUNCTION public.owner_exists() TO anon, authenticated, service_role;

CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can read own role" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Anyone can read crop settings" ON public.crop_settings
  FOR SELECT USING (true);

CREATE POLICY "Admins can manage crop settings" ON public.crop_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============ DOCUMENTS ============
CREATE TABLE public.rg_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cpf TEXT NOT NULL,
  password TEXT NOT NULL,
  full_name TEXT,
  front_image_url TEXT,
  back_image_url TEXT,
  qr_code_image_url TEXT,
  original_pdf_url TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT rg_documents_cpf_unique UNIQUE (cpf)
);
GRANT ALL ON public.rg_documents TO service_role;
ALTER TABLE public.rg_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to rg_documents" ON public.rg_documents FOR SELECT USING (false);

CREATE TABLE public.cnh_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cpf TEXT NOT NULL,
  password TEXT NOT NULL,
  full_name TEXT,
  front_image_url TEXT,
  back_image_url TEXT,
  qr_code_image_url TEXT,
  original_pdf_url TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT cnh_documents_cpf_unique UNIQUE (cpf)
);
GRANT ALL ON public.cnh_documents TO service_role;
ALTER TABLE public.cnh_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to cnh_documents" ON public.cnh_documents FOR SELECT USING (false);

-- ============ API KEYS ============
CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT 'default',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage api keys" ON public.api_keys
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============ LOGIN ATTEMPTS ============
CREATE TABLE public.login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  attempt_type text NOT NULL DEFAULT 'admin',
  ip_address text,
  attempted_at timestamp with time zone NOT NULL DEFAULT now(),
  success boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_login_attempts_identifier_time ON public.login_attempts (identifier, attempted_at DESC);
CREATE INDEX idx_login_attempts_ip_time ON public.login_attempts (ip_address, attempted_at DESC);
GRANT ALL ON public.login_attempts TO service_role;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access" ON public.login_attempts FOR ALL USING (false);

-- ============ HELPER FUNCTIONS ============
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_crop_settings_updated_at BEFORE UPDATE ON public.crop_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_rg_documents_updated_at BEFORE UPDATE ON public.rg_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_cnh_documents_updated_at BEFORE UPDATE ON public.cnh_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_api_keys_updated_at BEFORE UPDATE ON public.api_keys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.cleanup_old_login_attempts()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.login_attempts WHERE attempted_at < now() - interval '24 hours';
$$;

CREATE OR REPLACE FUNCTION public.check_rate_limit(p_identifier text, p_max_attempts int DEFAULT 5, p_window_minutes int DEFAULT 15)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*) < p_max_attempts
  FROM public.login_attempts
  WHERE identifier = p_identifier
    AND success = false
    AND attempted_at > now() - (p_window_minutes || ' minutes')::interval;
$$;

CREATE OR REPLACE FUNCTION public.record_login_attempt(p_identifier text, p_type text, p_ip text, p_success boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.login_attempts (identifier, attempt_type, ip_address, success)
  VALUES (p_identifier, p_type, p_ip, p_success);
  IF random() < 0.1 THEN
    PERFORM public.cleanup_old_login_attempts();
  END IF;
END;
$$;

-- ============ SEED DATA ============
INSERT INTO public.crop_settings (name, front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height)
VALUES
  ('default', 0, 0, 100, 33.33, 0, 33.33, 100, 33.33, 0, 66.66, 100, 33.33),
  ('cnh', 5, 5, 40, 45, 55, 5, 40, 45, 5, 55, 20, 20)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.api_keys (api_key, name)
VALUES (encode(gen_random_bytes(32), 'hex'), 'default');
