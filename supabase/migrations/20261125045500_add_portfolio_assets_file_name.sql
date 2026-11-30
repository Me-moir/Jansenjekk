alter table public.portfolio_assets
  add column if not exists file_name text
  check (file_name is null or char_length(file_name) between 1 and 255);
