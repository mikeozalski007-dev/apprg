ALTER TABLE public.crop_settings
  ADD COLUMN extra_x numeric NOT NULL DEFAULT 0,
  ADD COLUMN extra_y numeric NOT NULL DEFAULT 0,
  ADD COLUMN extra_width numeric NOT NULL DEFAULT 0,
  ADD COLUMN extra_height numeric NOT NULL DEFAULT 0;

UPDATE public.crop_settings
SET extra_x = 3.58, extra_y = 63.74, extra_width = 54.37, extra_height = 24.39
WHERE name = 'default';