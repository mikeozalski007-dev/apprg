REVOKE EXECUTE ON FUNCTION public.check_rate_limit(text, int, int) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_login_attempt(text, text, text, boolean) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_login_attempts() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, int, int) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_login_attempt(text, text, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_old_login_attempts() TO service_role;
