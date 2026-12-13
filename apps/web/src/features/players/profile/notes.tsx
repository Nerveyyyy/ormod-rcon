import { IconPencil, IconTrash } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { When } from '@/components/ui/when'
import { useAccess, useCan } from '@/features/auth/permissions'
import { sessionQueryOptions } from '@/features/auth/queries'
import { requiredText } from '@/features/servers/overview/dialog-body'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Note } from '../queries'
import {
  notesQueryOptions,
  useAddNote,
  useDeleteNote,
  useEditNote,
} from '../queries'

interface NoteFormProps {
  id: string
  initial?: string
  submitLabel: string
  pending: boolean
  error: unknown
  onSubmit: (body: string) => Promise<unknown>
  onCancel?: () => void
}

const NoteForm = ({
  id,
  initial = '',
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: NoteFormProps): JSX.Element => {
  const form = useAppForm({
    defaultValues: { body: initial },
    onSubmit: async ({ value, formApi }): Promise<void> => {
      try {
        await onSubmit(value.body.trim())
        formApi.reset()
      } catch {
        // the mutation's error shows above the field
      }
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-2" noValidate>
        {error !== null && error !== undefined && (
          <FormError>{errorMessage(error)}</FormError>
        )}
        <form.AppField
          name="body"
          validators={{
            onSubmit: requiredText(2000, m.players_note_error()),
          }}
        >
          {(field) => {
            return (
              <field.TextAreaField
                id={id}
                label={m.players_note_label()}
                hideLabel
                placeholder={m.players_note_placeholder()}
                maxLength={2000}
                autoFocus={initial !== ''}
              />
            )
          }}
        </form.AppField>
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="plain" size="sm" onClick={onCancel}>
              {m.common_cancel()}
            </Button>
          )}
          <Button type="submit" size="sm" disabled={pending}>
            {submitLabel}
          </Button>
        </div>
      </form.Form>
    </form.AppForm>
  )
}

interface Props {
  steamId: string
}

export const Notes = ({ steamId }: Props): JSX.Element => {
  const { data: notes = [], isPending } = useQuery(notesQueryOptions(steamId))
  const { data: session } = useQuery(sessionQueryOptions)
  const canWrite = useAccess().canAny({ player: ['note'] })
  const canModerate = useCan({ player: ['moderate'] })
  const add = useAddNote(steamId)
  const edit = useEditNote(steamId)
  const remove = useDeleteNote(steamId)
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Note | null>(null)
  const me = session?.user.id

  const noteItems = (note: Note): MenuItem[] => {
    const own = note.author?.id === me
    const items: MenuItem[] = []
    if (own && canWrite) {
      items.push({
        label: m.players_note_edit(),
        icon: IconPencil,
        onSelect: () => {
          edit.reset()
          setEditing(note.id)
        },
      })
    }
    if ((own && canWrite) || canModerate) {
      items.push({
        label: m.players_note_delete(),
        icon: IconTrash,
        danger: true,
        onSelect: () => {
          setDeleting(note)
        },
      })
    }
    return items
  }

  return (
    <section aria-labelledby="player-notes" className="space-y-3">
      <SectionHeading
        id="player-notes"
        title={m.players_notes_title()}
        count={isPending ? undefined : notes.length}
      />
      {canWrite && (
        <NoteForm
          id="note-new"
          submitLabel={m.players_note_add()}
          pending={add.isPending}
          error={add.error}
          onSubmit={(body) => {
            return add.mutateAsync(body)
          }}
        />
      )}
      {notes.length === 0 ? (
        <EmptyState>
          {isPending ? m.common_loading() : m.players_notes_empty()}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {notes.map((note) => {
            const items = noteItems(note)
            return (
              <li key={note.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13.5px] text-muted">
                    <span className="font-medium text-fg/90">
                      {note.author?.name ?? m.players_note_gone()}
                    </span>
                    <span className="text-dim">{' · '}</span>
                    <When iso={note.createdAt} />
                    {note.updatedAt !== note.createdAt && (
                      <span className="text-dim">
                        {' · '}
                        {m.players_note_edited()}
                      </span>
                    )}
                  </p>
                  {items.length > 0 && editing !== note.id && (
                    <Menu
                      label={m.players_note_actions()}
                      items={items}
                      className="-my-1"
                    />
                  )}
                </div>
                {editing === note.id ? (
                  <div className="mt-2">
                    <NoteForm
                      id={`note-${note.id}`}
                      initial={note.body}
                      submitLabel={m.players_note_save()}
                      pending={edit.isPending}
                      error={edit.error}
                      onSubmit={async (body) => {
                        await edit.mutateAsync({ id: note.id, body })
                        setEditing(null)
                      }}
                      onCancel={() => {
                        setEditing(null)
                      }}
                    />
                  </div>
                ) : (
                  <p className="mt-1 text-[14.5px] leading-relaxed break-words whitespace-pre-wrap text-fg">
                    {note.body}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => {
          setDeleting(null)
          remove.reset()
        }}
        title={m.players_note_delete_title()}
        description={deleting?.body}
        confirmLabel={m.players_note_delete()}
        danger
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: (): void => {
              toast.success(m.players_note_deleted())
              setDeleting(null)
            },
          })
        }}
      />
    </section>
  )
}
