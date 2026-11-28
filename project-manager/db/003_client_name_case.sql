-- Client names are unique regardless of case ("Citi" and "citi" are the same client).
CREATE UNIQUE INDEX IF NOT EXISTS clients_name_lower_idx ON clients (lower(name));
