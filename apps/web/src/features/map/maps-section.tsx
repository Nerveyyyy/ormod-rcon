import { IconMap2, IconUpload } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { SettingsSection } from '@/components/ui/setting-row'
import { errorMessage } from '@/lib/errors'
import { dateTime } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { mapsQueryOptions, useDeleteMap, useUploadMap } from './queries'

const megabytes = (size: number): string => {
  return new Intl.NumberFormat(getLocale(), {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  }).format(size / 1_000_000)
}

export const MapsSection = (): JSX.Element => {
  const maps = useQuery(mapsQueryOptions)
  const upload = useUploadMap()
  const remove = useDeleteMap()
  const input = useRef<HTMLInputElement>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const error = upload.error ?? maps.error

  return (
    <SettingsSection
      title={m.map_files_title()}
      description={m.map_files_description()}
    >
      {error && <FormError className="my-3">{errorMessage(error)}</FormError>}
      {maps.isPending && <EmptyState>{m.common_loading()}</EmptyState>}
      {maps.data?.length === 0 && (
        <EmptyState className="border-b border-line">
          {m.map_files_empty()}
        </EmptyState>
      )}
      {maps.data && maps.data.length > 0 && (
        <ul>
          {maps.data.map((map) => {
            return (
              <li
                key={map.seed}
                className="flex items-center gap-3 border-b border-line py-3"
              >
                <IconMap2 size={17} aria-hidden="true" className="text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">
                    {m.map_files_seed({ seed: map.seed })}
                  </p>
                  <p className="text-[13px] text-dim">
                    {[
                      m.map_files_version({ version: map.gameVersion }),
                      megabytes(map.size),
                      dateTime(map.uploadedAt),
                    ].join(' · ')}
                  </p>
                </div>
                <Button
                  variant="plain"
                  size="sm"
                  onClick={() => {
                    remove.reset()
                    setRemoving(map.seed)
                  }}
                >
                  {m.map_files_remove()}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept=".gz"
        hidden
        aria-label={m.map_files_upload()}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) {
            upload.mutate(file, {
              onSuccess: () => {
                toast.success(m.map_files_uploaded())
              },
            })
          }
          // picking the same file again has to count as a change
          event.target.value = ''
        }}
      />
      <Button
        className="mt-4"
        disabled={upload.isPending}
        onClick={() => {
          input.current?.click()
        }}
      >
        <IconUpload aria-hidden="true" />
        {upload.isPending ? m.map_files_uploading() : m.map_files_upload()}
      </Button>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => {
          setRemoving(null)
        }}
        title={m.map_files_remove_title({ seed: removing ?? '' })}
        description={m.map_files_remove_description()}
        confirmLabel={m.map_files_remove()}
        pending={remove.isPending}
        error={remove.error}
        danger
        onConfirm={() => {
          if (removing === null) return
          remove.mutate(removing, {
            onSuccess: () => {
              toast.success(m.map_files_removed())
              setRemoving(null)
            },
          })
        }}
      />
    </SettingsSection>
  )
}
