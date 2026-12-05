import { validate } from 'class-validator';
import { CreateAssignmentDto } from './create-assignment.dto';
import { UpdateAssignmentDto } from './update-assignment.dto';

describe('assignment DTOs', () => {
  it('requires scheduled timestamps with an explicit timezone', async () => {
    const dto = Object.assign(new CreateAssignmentDto(), {
      driverId: '7cebd576-18dd-4b79-9a0d-3796465e9d76',
      microrouteScheduleId: '9132db5c-19db-4359-9f2d-c8f91d5dd163',
      vehicleId: 'f7d4be9e-6cc7-4697-a9b4-ae295a45ae74',
      scheduledStartAt: '2026-12-07T06:00:00',
      scheduledEndAt: '2026-12-07T10:00:00-05:00',
    });

    const errors = await validate(dto);

    expect(errors.map(({ property }) => property)).toContain(
      'scheduledStartAt',
    );
  });

  it('allows clearing actual times and rejects timezone-free timestamps', async () => {
    const clearingTimes = Object.assign(new UpdateAssignmentDto(), {
      startedAt: null,
      endedAt: null,
    });
    const timezoneFree = Object.assign(new UpdateAssignmentDto(), {
      startedAt: '2026-12-07T06:00:00',
    });

    await expect(validate(clearingTimes)).resolves.toHaveLength(0);
    await expect(validate(timezoneFree)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'startedAt' }),
      ]),
    );
  });
});
