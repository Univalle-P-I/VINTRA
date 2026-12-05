BEGIN;

-- Usuarios de DESARROLLO. Todos comparten la contraseña de prueba documentada
-- en database/README.md ("Usuarios de prueba"). No usar en producción.
-- Hash argon2id con los mismos parámetros que PasswordHasherService
-- (m=19456, t=2, p=1).
INSERT INTO user_account (id, user_status, document_type, document_id, pwd_hash, first_name, last_name, email) VALUES
    (
        '00000000-0000-4000-8000-000000000001',
        'ACTIVE',
        'CC',
        'admin',
        '$argon2id$v=19$m=19456,t=2,p=1$U4+cforLBeLWafsgVSKPuw$D2G4MgJ6txmoGlbF5+yFXeDj5MS/aMD+a2kXavq5Rp4',
        'ADONY',
        'PEREA',
        'admin@vintra.test'
    ),
    (
        '00000000-0000-4000-8000-000000000002',
        'ACTIVE',
        'CC',
        '101',
        '$argon2id$v=19$m=19456,t=2,p=1$U4+cforLBeLWafsgVSKPuw$D2G4MgJ6txmoGlbF5+yFXeDj5MS/aMD+a2kXavq5Rp4',
        'WAINER',
        'ARROYO',
        'operador@vintra.test'
    ),
    (
        '00000000-0000-4000-8000-000000000003',
        'ACTIVE',
        'CC',
        '102',
        '$argon2id$v=19$m=19456,t=2,p=1$U4+cforLBeLWafsgVSKPuw$D2G4MgJ6txmoGlbF5+yFXeDj5MS/aMD+a2kXavq5Rp4',
        'FARID',
        'CUERO',
        'conductor@vintra.test'
    )
ON CONFLICT DO NOTHING;

COMMIT;
