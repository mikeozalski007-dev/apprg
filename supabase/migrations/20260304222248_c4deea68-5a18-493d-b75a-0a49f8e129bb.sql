
-- Create table for crop settings (admin configurable)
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

-- Create table for RG documents/users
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
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create unique index on CPF (only one active document per CPF)
CREATE UNIQUE INDEX idx_rg_documents_cpf ON public.rg_documents(cpf);

-- Create admin users table using app_role enum
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);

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

-- RLS for crop_settings - only admins can modify, everyone can read
ALTER TABLE public.crop_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read crop settings" ON public.crop_settings
  FOR SELECT USING (true);

CREATE POLICY "Admins can manage crop settings" ON public.crop_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- RLS for rg_documents - no direct access, only via edge functions
ALTER TABLE public.rg_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No direct access to rg_documents" ON public.rg_documents
  FOR SELECT USING (false);

-- RLS for user_roles
CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can read own role" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Storage bucket for RG images
INSERT INTO storage.buckets (id, name, public) VALUES ('rg-images', 'rg-images', true);

CREATE POLICY "Public read access for rg-images" ON storage.objects
  FOR SELECT USING (bucket_id = 'rg-images');

CREATE POLICY "Service role can upload rg-images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'rg-images');

CREATE POLICY "Service role can update rg-images" ON storage.objects
  FOR UPDATE USING (bucket_id = 'rg-images');

-- Insert default crop settings
INSERT INTO public.crop_settings (name, front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height)
VALUES ('default', 0, 0, 100, 33.33, 0, 33.33, 100, 33.33, 0, 66.66, 100, 33.33);

-- Function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_crop_settings_updated_at
  BEFORE UPDATE ON public.crop_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_rg_documents_updated_at
  BEFORE UPDATE ON public.rg_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
