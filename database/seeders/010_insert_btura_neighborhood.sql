BEGIN;

-- Synthetic geometry fixtures for development and tests; not official boundaries.
INSERT INTO btura_neighborhood (id, commune, name, geom, is_active) VALUES
    (
        '00000000-0000-4000-8000-000000000201',
        NULL,
        'Barrio Demo Norte',
        ST_GeomFromText(
            'MULTIPOLYGON(((-76.5400 3.4500, -76.5390 3.4500, -76.5390 3.4510, -76.5400 3.4510, -76.5400 3.4500)))',
            4326
        ),
        TRUE
    ),
    (
        '00000000-0000-4000-8000-000000000202',
        NULL,
        'Barrio Demo Centro',
        ST_GeomFromText(
            'MULTIPOLYGON(((-76.5380 3.4500, -76.5370 3.4500, -76.5370 3.4510, -76.5380 3.4510, -76.5380 3.4500)))',
            4326
        ),
        TRUE
    ),
    (
        '00000000-0000-4000-8000-000000000203',
        NULL,
        'Barrio Demo Sur',
        ST_GeomFromText(
            'MULTIPOLYGON(((-76.5400 3.4480, -76.5390 3.4480, -76.5390 3.4490, -76.5400 3.4490, -76.5400 3.4480)))',
            4326
        ),
        TRUE
    )
ON CONFLICT (name) DO NOTHING;

COMMIT;
