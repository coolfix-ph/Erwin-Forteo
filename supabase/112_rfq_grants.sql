-- CoolFix 112: ayos sa error ng VRV/VRF quotation (046). Hindi nabigyan ng access ang table na rfq, kaya
-- "permission denied" (403) ang Admin → VRV/VRF at ang pagpapadala ng request ng customer.
-- RLS pa rin ang nagbabantay: customer = sariling request lang; admin = lahat at siya lang ang makakapag-update.
grant select, insert, update on public.rfq to authenticated;
