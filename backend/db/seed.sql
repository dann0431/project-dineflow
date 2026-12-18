INSERT INTO restaurants (id, name, address, type)
VALUES
  (1, 'The Daily Table', 'Bole, Addis Ababa', 'restaurant'),
  (2, 'Skylight Grand Hotel', 'Airport Road, Addis Ababa', 'hotel')
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, address = EXCLUDED.address, type = EXCLUDED.type;

SELECT setval(
  pg_get_serial_sequence('restaurants', 'id'),
  GREATEST((SELECT COALESCE(MAX(id), 1) FROM restaurants), 1)
);
