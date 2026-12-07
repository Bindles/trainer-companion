if (process.env.SUPABASE_INTEGRATION !== '1') {
  throw new Error(
    'This is the opt-in local Supabase suite. Set SUPABASE_INTEGRATION=1, SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY and SUPABASE_TEST_SERVICE_ROLE_KEY; see infra/supabase/README.md.',
  );
}
