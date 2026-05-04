ALTER TABLE public.tools
DROP CONSTRAINT IF EXISTS tools_monthly_cost_non_negative,
DROP CONSTRAINT IF EXISTS tools_total_seats_non_negative,
DROP CONSTRAINT IF EXISTS tools_used_seats_non_negative,
DROP CONSTRAINT IF EXISTS tools_used_seats_not_above_total;

ALTER TABLE public.tools
ADD CONSTRAINT tools_monthly_cost_non_negative CHECK (monthly_cost IS NULL OR monthly_cost >= 0),
ADD CONSTRAINT tools_total_seats_non_negative CHECK (total_seats IS NULL OR total_seats >= 0),
ADD CONSTRAINT tools_used_seats_non_negative CHECK (used_seats IS NULL OR used_seats >= 0),
ADD CONSTRAINT tools_used_seats_not_above_total CHECK (
  total_seats IS NULL
  OR used_seats IS NULL
  OR used_seats <= total_seats
);
