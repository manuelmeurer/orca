import { useEffect } from 'react'
import { toast } from 'sonner'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { Toaster } from '../../../ui/sonner'
import { formatArchiveHookFailure } from '../../../../../../shared/worktree/removal/archive-hook-removal-gate'
import { showDeleteWorktreeFailureToast } from './delete-worktree-failure-toast'

function DeleteFailureToastStage({
  worktreeName,
  toastWidth
}: {
  worktreeName: string
  toastWidth?: string
}): React.JSX.Element {
  useEffect(() => {
    showDeleteWorktreeFailureToast({
      error: 'branch has changes',
      canForceDelete: true,
      forceDeleteReason: 'dirty',
      onViewChanges: () => {},
      onForceDelete: () => {},
      onAlwaysForceDelete: async () => {},
      onDeleteAnyway: () => {},
      worktreeId: `orca::/tmp/${worktreeName}`,
      worktreeName
    })
    return () => {
      toast.dismiss()
    }
  }, [worktreeName])

  const offset = { top: '24px', left: '16px' }
  const toastStyle: (React.CSSProperties & Record<`--${string}`, string>) | undefined = toastWidth
    ? {
        '--normal-bg': 'var(--notice-surface)',
        '--normal-text': 'var(--popover-foreground)',
        '--normal-border': 'var(--notice-border)',
        '--border-radius': 'var(--radius)',
        '--width': toastWidth
      }
    : undefined

  return (
    <>
      <div className="h-[220px]" />
      <Toaster
        position="top-left"
        offset={offset}
        mobileOffset={offset}
        closeButton
        toastOptions={{ className: 'font-sans text-sm' }}
        {...(toastStyle ? { style: toastStyle } : {})}
      />
    </>
  )
}

async function waitFor<T>(find: () => T | null | undefined): Promise<T> {
  const deadline = performance.now() + 3000
  for (;;) {
    const found = find()
    if (found) {
      return found
    }
    if (performance.now() > deadline) {
      throw new Error('Timed out waiting for fixture element')
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

export const shortWorkspaceName = defineFixture({
  width: 480,
  render: () => <DeleteFailureToastStage worktreeName="seahare-53" />,
  interact: async () => {
    await waitFor(() => document.querySelector('[data-sonner-toast][data-mounted="true"]'))
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
})

export const dirtyWorkspace = defineFixture({
  width: 480,
  render: () => <DeleteFailureToastStage worktreeName="Fix dictation bubble position" />,
  interact: async () => {
    await waitFor(() => document.querySelector('[data-sonner-toast][data-mounted="true"]'))
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
})

export const longWorkspaceName = defineFixture({
  width: 480,
  render: () => (
    <DeleteFailureToastStage worktreeName="Fix dictation bubble position across multiple HiDPI monitors on macOS and Linux" />
  ),
  interact: async () => {
    await waitFor(() => document.querySelector('[data-sonner-toast][data-mounted="true"]'))
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
})

const WORKTREE_PATH = '/Users/me/orca/workspaces/storefront/fix-login'

const stackFrames = Array.from(
  { length: 28 },
  (_, index) =>
    `  /opt/ruby/4.0.0/lib/ruby/4.0.0/bundler/settings.rb:${100 + index}:in 'Bundler::Settings#load_config'`
)

const bundlerCrash = `--- ERROR REPORT TEMPLATE -------------------------------------------------------

\`\`\`
NoMethodError: undefined method 'fetch' for nil
${stackFrames.join('\n')}
\`\`\`

## Environment

\`\`\`
Bundler       4.0.3
  Platforms   ruby, arm64-darwin
Ruby          4.0.0p0
  Full Path   /opt/ruby/4.0.0/bin/ruby
RubyGems      4.0.3
\`\`\`

--- TEMPLATE END ----------------------------------------------------------------

Unfortunately, an unexpected error occurred, and Bundler cannot continue.

First, try this link to see if there are any existing issue reports for this error:
https://github.com/ruby/rubygems/search?q=undefined+method+fetch&type=Issues

If there aren't any reports for this error yet, please fill in the new issue form.

bash: line 3: /bin/teardown: No such file or directory
Command failed with exit code 127.`

function archiveFailureToast(output: string, exitCode: number, openDetails = false) {
  function ArchiveFailureToast(): React.JSX.Element {
    useEffect(() => {
      showDeleteWorktreeFailureToast({
        error: formatArchiveHookFailure({
          worktreePath: WORKTREE_PATH,
          outcome: 'exited',
          exitCode,
          output
        }),
        canForceDelete: false,
        forceDeleteReason: null,
        canWaiveArchiveHook: true,
        onViewChanges: () => {},
        onForceDelete: () => {},
        onDeleteAnyway: () => {},
        worktreeId: `storefront::${WORKTREE_PATH}`,
        worktreeName: 'fix-login'
      })
      return () => {
        toast.dismiss()
      }
    }, [])
    return (
      <>
        <div className="h-[900px]" />
        <Toaster closeButton toastOptions={{ className: 'font-sans text-sm' }} />
      </>
    )
  }
  return defineFixture({
    width: 1280,
    render: () => <ArchiveFailureToast />,
    interact: async () => {
      const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 600))
      await settle()
      if (openDetails) {
        document
          .querySelector<HTMLButtonElement>('[data-sonner-toast] [data-slot="collapsible-trigger"]')
          ?.click()
        await settle()
      }
    }
  })
}

export const archiveScriptCrash = archiveFailureToast(bundlerCrash, 127)
export const archiveScriptCrashDetails = archiveFailureToast(bundlerCrash, 127, true)
export const archiveScriptShort = archiveFailureToast(
  'rm: tmp/cache: Permission denied\nCommand failed with exit code 1.',
  1
)
