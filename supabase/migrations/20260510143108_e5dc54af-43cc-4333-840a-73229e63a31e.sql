-- CNH Náutica documents table (mirror of rg_documents)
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

ALTER TABLE public.cnh_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No direct access to cnh_documents"
ON public.cnh_documents
FOR SELECT
USING (false);

CREATE TRIGGER update_cnh_documents_updated_at
BEFORE UPDATE ON public.cnh_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Default crop settings row for CNH (separate from RG "default")
INSERT INTO public.crop_settings (name, front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height)
VALUES ('cnh', 5, 5, 40, 45, 55, 5, 40, 45, 5, 55, 20, 20)
ON CONFLICT DO NOTHING;