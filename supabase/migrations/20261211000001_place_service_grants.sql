-- Edge Functions access these tables through the Data API with service_role.
grant select, insert, update on table
  public.places, public.cells, public.brand_requests
to service_role;
