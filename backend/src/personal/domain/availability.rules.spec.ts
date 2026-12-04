import { BadRequestException } from '@nestjs/common';
import {
  findUnavailableCrewMember,
  hasAvailableWindowCovering,
  normalizeAvailabilityWindows,
  replaceAvailabilityRange,
} from './availability.rules';

const date = (value: string) => new Date(`2026-11-22T${value}:00Z`);

describe('availability.rules', () => {
  describe('normalizeAvailabilityWindows', () => {
    const from = date('08:00');
    const to = date('12:00');

    it('allows adjacent windows and returns them in chronological order', () => {
      const windows = normalizeAvailabilityWindows(
        [
          { startAt: date('10:00'), endAt: date('11:00'), isAvailable: false },
          { startAt: date('08:00'), endAt: date('10:00'), isAvailable: true },
        ],
        from,
        to,
      );

      expect(windows.map(({ startAt }) => startAt)).toEqual([
        date('08:00'),
        date('10:00'),
      ]);
    });

    describe('replaceAvailabilityRange', () => {
      it('preserves existing portions outside the replaced range', () => {
        const windows = replaceAvailabilityRange(
          [
            {
              startAt: date('08:00'),
              endAt: date('12:00'),
              isAvailable: true,
            },
          ],
          [
            {
              startAt: date('09:00'),
              endAt: date('11:00'),
              isAvailable: false,
            },
          ],
          date('09:00'),
          date('11:00'),
        );

        expect(windows).toEqual([
          {
            startAt: date('08:00'),
            endAt: date('09:00'),
            isAvailable: true,
          },
          {
            startAt: date('11:00'),
            endAt: date('12:00'),
            isAvailable: true,
          },
          {
            startAt: date('09:00'),
            endAt: date('11:00'),
            isAvailable: false,
          },
        ]);
      });

      it('clears only windows within the replaced range when empty', () => {
        const windows = replaceAvailabilityRange(
          [
            {
              startAt: date('09:00'),
              endAt: date('10:00'),
              isAvailable: true,
            },
          ],
          [],
          date('08:00'),
          date('11:00'),
        );

        expect(windows).toEqual([]);
      });
    });

    it('rejects overlapping or out-of-range windows', () => {
      expect(() =>
        normalizeAvailabilityWindows(
          [
            { startAt: date('08:00'), endAt: date('10:00'), isAvailable: true },
            { startAt: date('09:00'), endAt: date('11:00'), isAvailable: true },
          ],
          from,
          to,
        ),
      ).toThrow(BadRequestException);

      expect(() =>
        normalizeAvailabilityWindows(
          [
            { startAt: date('07:00'), endAt: date('09:00'), isAvailable: true },
          ],
          from,
          to,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('hasAvailableWindowCovering', () => {
    const assignmentStart = date('09:00');
    const assignmentEnd = date('10:00');

    it('requires an available window to cover the full half-open interval', () => {
      expect(
        hasAvailableWindowCovering(
          [
            {
              startAt: date('08:00'),
              endAt: date('10:00'),
              isAvailable: true,
            },
          ],
          assignmentStart,
          assignmentEnd,
        ),
      ).toBe(true);

      expect(
        hasAvailableWindowCovering(
          [
            {
              startAt: date('09:00'),
              endAt: date('09:59'),
              isAvailable: true,
            },
          ],
          assignmentStart,
          assignmentEnd,
        ),
      ).toBe(false);
    });

    it('rejects an unavailable or missing window', () => {
      expect(
        hasAvailableWindowCovering(
          [
            {
              startAt: date('08:00'),
              endAt: date('11:00'),
              isAvailable: false,
            },
          ],
          assignmentStart,
          assignmentEnd,
        ),
      ).toBe(false);
      expect(
        hasAvailableWindowCovering([], assignmentStart, assignmentEnd),
      ).toBe(false);
    });

    describe('findUnavailableCrewMember', () => {
      it('requires a covering window for every active crew member', () => {
        const startAt = date('09:00');
        const endAt = date('10:00');
        const windows = [
          {
            crewMemberId: 'member-1',
            startAt: date('08:00'),
            endAt: date('11:00'),
            isAvailable: true,
          },
        ];

        expect(
          findUnavailableCrewMember(
            ['member-1', 'member-2'],
            windows,
            startAt,
            endAt,
          ),
        ).toBe('member-2');
        expect(
          findUnavailableCrewMember(['member-1'], windows, startAt, endAt),
        ).toBeUndefined();
        expect(
          findUnavailableCrewMember([], windows, startAt, endAt),
        ).toBeUndefined();
      });
    });
  });
});
