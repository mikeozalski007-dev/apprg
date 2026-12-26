
-- Table to track failed login attempts for rate limiting
CREATE TABLE public.login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  attempt_type text NOT NULL DEFAULT 'admin',
  ip_address text,
  attempted_at timestamp with time zone NOT NULL DEFAULT now(),
  success boolean NOT NULL DEFAULT false
);

-- Index for fast lookups
CREATE INDEX idx_login_attempts_identifier_time ON public.login_attempts (identifier, attempted_at DESC);
CREATE INDEX idx_login_attempts_ip_time ON public.login_attempts (ip_address, attempted_at DESC);

-- Enable RLS
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

-- No direct access from client
CREATE POLICY "No direct access" ON public.login_attempts FOR ALL USING (false);

-- Auto-cleanup old attempts (older than 24h)
CREATE OR REPLACE FUNCTION public.cleanup_old_login_attempts()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.login_attempts WHERE attempted_at < now() - interval '24 hours';
$$;

-- Function to check if login is rate limited (max 5 failed attempts in 15 min)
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

-- Function to record a login attempt
CREATE OR REPLACE FUNCTION public.record_login_attempt(p_identifier text, p_type text, p_ip text, p_success boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.login_attempts (identifier, attempt_type, ip_address, success)
  VALUES (p_identifier, p_type, p_ip, p_success);
  
  -- Cleanup old entries periodically
  IF random() < 0.1 THEN
    PERFORM public.cleanup_old_login_attempts();
  END IF;
END;
$$;
