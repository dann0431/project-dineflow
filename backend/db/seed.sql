INSERT INTO restaurants (id, name, address, type)
VALUES
  (1, 'The Daily Table', 'Bole, Addis Ababa', 'restaurant'),
  (2, 'Skylight Grand Hotel', 'Airport Road, Addis Ababa', 'hotel')
ON CONFLICT (id) DO NOTHING;

INSERT INTO venues (id, name, address)
VALUES
  (1, 'The Daily Table', 'Bole, Addis Ababa'),
  (2, 'Skylight Grand Hotel', 'Airport Road, Addis Ababa')
ON CONFLICT (id) DO NOTHING;

SELECT setval(
  pg_get_serial_sequence('venues', 'id'),
  GREATEST((SELECT COALESCE(MAX(id), 1) FROM venues), 1)
);

SELECT setval(
  pg_get_serial_sequence('restaurants', 'id'),
  GREATEST((SELECT COALESCE(MAX(id), 1) FROM restaurants), 1)
);
