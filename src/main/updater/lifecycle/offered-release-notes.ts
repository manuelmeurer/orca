import type {
  ChangelogData,
  UpdateReleaseHistory,
  UpdateStatus
} from '#shared/updater/update-status-types'
import type { UpdateCheckRun } from '../checks/update-check-run'
import type { UpdateStatusPublisher } from './update-status-publisher'

type ReleaseNotes = { changelog: ChangelogData | null; releaseHistory?: UpdateReleaseHistory }

/** Notes of the last offer, kept for when a failed automatic download shows it again. */
export class OfferedReleaseNotes {
  private offered: { version: string; notes: ReleaseNotes } | null = null

  record({ version, changelog }: Extract<UpdateStatus, { state: 'available' }>): void {
    this.offered = { version, notes: { changelog } }
  }

  /** The listing lands after the offer, possibly while its download already runs. */
  attachHistory(
    version: string,
    releaseHistory: UpdateReleaseHistory,
    { check, status }: { check: Pick<UpdateCheckRun, 'attempts'>; status: UpdateStatusPublisher }
  ): void {
    if (this.offered?.version !== version) {
      return
    }
    this.offered = { version, notes: { ...this.offered.notes, releaseHistory } }
    const { current } = status
    // Publishing an offer ends the running check, so a newer check wins.
    if (
      current.state === 'available' &&
      current.version === version &&
      check.attempts.activeId === null
    ) {
      status.send({ ...current, releaseHistory })
    }
  }

  notesFor(version: string): ReleaseNotes {
    return this.offered?.version === version ? this.offered.notes : { changelog: null }
  }

  clear(): void {
    this.offered = null
  }
}
