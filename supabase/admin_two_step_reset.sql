-- PANG-EMERGENCY LANG: nawala ang phone ng admin at walang backup.
-- Palitan ang email sa ibaba, tapos i-Run sa Supabase SQL Editor. Mawawala ang two-step login ng account na iyon,
-- makakapasok ulit gamit ang password, at hihilinging mag-set up ng bagong phone.
delete from auth.mfa_factors
where user_id = (select id from auth.users where lower(email) = lower('ILAGAY-ANG-EMAIL-NG-ADMIN@example.com'))
returning friendly_name, created_at;
