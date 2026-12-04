import { createApiValidationException } from '../../common/exceptions/api-validation.exception';

export interface AvailabilityWindow {
  startAt: Date;
  endAt: Date;
  isAvailable: boolean;
}

export function normalizeAvailabilityWindows(
  windows: readonly AvailabilityWindow[],
  from: Date,
  to: Date,
): AvailabilityWindow[] {
  const normalized = [...windows].sort(
    (left, right) => left.startAt.getTime() - right.startAt.getTime(),
  );

  normalized.forEach((window, index) => {
    if (window.startAt >= window.endAt) {
      throw createApiValidationException(
        [
          {
            field: `windows[${index}].endAt`,
            reason: 'Debe ser posterior a startAt.',
          },
        ],
        'Una ventana de disponibilidad tiene un rango inválido.',
      );
    }
    if (window.startAt < from || window.endAt > to) {
      throw createApiValidationException(
        [
          {
            field: `windows[${index}]`,
            reason: 'La ventana debe estar contenida en el rango from-to.',
          },
        ],
        'Las ventanas deben pertenecer al rango solicitado.',
      );
    }
    if (index > 0 && normalized[index - 1].endAt > window.startAt) {
      throw createApiValidationException(
        [
          {
            field: `windows[${index}]`,
            reason: 'Las ventanas de una persona no pueden solaparse.',
          },
        ],
        'Las ventanas de disponibilidad no pueden solaparse.',
      );
    }
  });

  return normalized;
}

export function replaceAvailabilityRange(
  existing: readonly AvailabilityWindow[],
  replacement: readonly AvailabilityWindow[],
  from: Date,
  to: Date,
): AvailabilityWindow[] {
  const preserved = existing.flatMap((window) => [
    ...(window.startAt < from
      ? [
          {
            startAt: window.startAt,
            endAt: from,
            isAvailable: window.isAvailable,
          },
        ]
      : []),
    ...(window.endAt > to
      ? [
          {
            startAt: to,
            endAt: window.endAt,
            isAvailable: window.isAvailable,
          },
        ]
      : []),
  ]);
  return [...preserved, ...replacement];
}

export function hasAvailableWindowCovering(
  windows: readonly AvailabilityWindow[],
  startAt: Date,
  endAt: Date,
): boolean {
  return (
    startAt < endAt &&
    windows.some(
      (window) =>
        window.isAvailable &&
        window.startAt <= startAt &&
        window.endAt >= endAt,
    )
  );
}

export function findUnavailableCrewMember(
  memberIds: readonly string[],
  windows: readonly (AvailabilityWindow & { crewMemberId: string | null })[],
  startAt: Date,
  endAt: Date,
): string | undefined {
  return memberIds.find(
    (memberId) =>
      !hasAvailableWindowCovering(
        windows.filter((window) => window.crewMemberId === memberId),
        startAt,
        endAt,
      ),
  );
}
