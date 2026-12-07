-- CoolFix 057: top-up gamit ang QR code ng GCash, Maya, GoTyme Bank o BDO ng CoolFix (revision #9).
-- Ang QR code, account name at number ay nasa settings.topup_info (gcash, maya, gotyme, bdo). Default na QR: www/img/pay/.
-- Kapag nag-upload ang admin ng bagong QR sa tab na Wallet, iyon ang gagamitin.
-- Ang litrato ng QR ay nasa public bucket na avatars, sa folder ng admin.
alter table public.topups drop constraint if exists topups_method_check;
alter table public.topups add constraint topups_method_check
  check (method = any (array['gcash', 'maya', 'gotyme', 'bdo', 'paymongo', 'xendit']));
