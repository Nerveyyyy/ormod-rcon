import { useStore } from '@tanstack/react-form'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { FormError } from '@/components/ui/form-error'
import { SaveBar } from '@/components/ui/save-bar'
import { SettingsSection } from '@/components/ui/setting-row'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Community } from './queries'
import { useUpdateCommunity } from './queries'

interface Props {
  community: Community
  // renaming and the logo need organization:update
  canEditIdentity: boolean
  canEdit: boolean
}

const toValues = (community: Community) => {
  return {
    name: community.name,
    logo: community.logo ?? '',
    newAccountDays: String(community.newAccountDays),
    alertCount: String(community.alertCount),
    alertWindowDays: String(community.alertWindowDays),
    watchIntervalMinutes: String(community.watchIntervalMinutes),
    positionIntervalSeconds: String(community.positionIntervalSeconds),
    requireSecondFactor: community.requireSecondFactor,
  }
}

type Values = ReturnType<typeof toValues>

const whole = (min: number, max: number) => {
  return ({ value }: { value: string }): string | undefined => {
    const number = Number(value)
    return /^\d+$/.test(value) && number >= min && number <= max
      ? undefined
      : m.communitysettings_error_range({ min, max })
  }
}

const validPositionInterval = ({
  value,
}: {
  value: string
}): string | undefined => {
  const number = Number(value)
  return /^\d+$/.test(value) && (number === 0 || (number >= 1 && number <= 300))
    ? undefined
    : m.communitysettings_error_position_interval()
}

const validName = ({ value }: { value: string }): string | undefined => {
  const length = value.trim().length
  return length < 1 || length > 100
    ? m.communitysettings_error_name()
    : undefined
}

const validLogo = ({ value }: { value: string }): string | undefined => {
  if (value.trim() === '') return undefined
  return URL.canParse(value.trim()) && value.trim().startsWith('https://')
    ? undefined
    : m.communitysettings_error_logo()
}

export const CommunityForm = ({
  community,
  canEditIdentity,
  canEdit,
}: Props): JSX.Element => {
  const update = useUpdateCommunity()
  const original = toValues(community)

  const form = useAppForm({
    defaultValues: original,
    onSubmit: ({ value, formApi }): void => {
      const body: Parameters<typeof update.mutate>[0] = {}
      if (canEditIdentity && value.name.trim() !== original.name) {
        body.name = value.name.trim()
      }
      if (canEditIdentity && value.logo.trim() !== original.logo) {
        body.logo = value.logo.trim() === '' ? null : value.logo.trim()
      }
      for (const key of [
        'newAccountDays',
        'alertCount',
        'alertWindowDays',
        'watchIntervalMinutes',
        'positionIntervalSeconds',
      ] as const) {
        if (value[key] !== original[key]) body[key] = Number(value[key])
      }
      if (value.requireSecondFactor !== original.requireSecondFactor) {
        body.requireSecondFactor = value.requireSecondFactor
      }
      update.mutate(body, {
        onSuccess: (saved): void => {
          formApi.reset(toValues(saved))
          toast.success(m.communitysettings_saved())
        },
      })
    },
  })

  const count = useStore(form.store, (state) => {
    return (Object.keys(original) as (keyof Values)[]).filter((key) => {
      return state.values[key] !== original[key]
    }).length
  })
  const changed = (key: keyof Values, value: string | boolean): boolean => {
    return value !== original[key]
  }
  // shown at the switch it is about, with the way to fix it
  const ownFactorMissing =
    update.error instanceof ApiError &&
    update.error.code === 'OWN_SECOND_FACTOR_MISSING'

  return (
    <form.AppForm>
      <form.Form noValidate>
        {update.error && !ownFactorMissing && (
          <FormError className="mb-4 max-w-3xl">
            {errorMessage(update.error)}
          </FormError>
        )}

        <SettingsSection
          title={m.communitysettings_section_community()}
          description={
            canEditIdentity
              ? m.communitysettings_section_community_description()
              : m.communitysettings_owner_only()
          }
        >
          <form.AppField name="name" validators={{ onChange: validName }}>
            {(field) => {
              return (
                <field.TextField
                  id="community-name"
                  row
                  label={m.communitysettings_name()}
                  maxLength={100}
                  disabled={!canEditIdentity}
                  changed={changed('name', field.state.value)}
                />
              )
            }}
          </form.AppField>
          <form.AppField name="logo" validators={{ onChange: validLogo }}>
            {(field) => {
              return (
                <field.TextField
                  id="community-logo"
                  row
                  label={m.communitysettings_logo()}
                  hint={m.communitysettings_logo_hint()}
                  type="url"
                  maxLength={2048}
                  disabled={!canEditIdentity}
                  changed={changed('logo', field.state.value)}
                />
              )
            }}
          </form.AppField>
        </SettingsSection>

        <SettingsSection
          title={m.communitysettings_section_flags()}
          description={m.communitysettings_section_flags_description()}
        >
          <form.AppField
            name="newAccountDays"
            validators={{ onChange: whole(1, 3650) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="community-new-account-days"
                  row
                  label={m.communitysettings_new_account_days()}
                  hint={m.communitysettings_new_account_days_hint()}
                  type="number"
                  inputMode="numeric"
                  disabled={!canEdit}
                  changed={changed('newAccountDays', field.state.value)}
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="alertCount"
            validators={{ onChange: whole(1, 1000) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="community-alert-count"
                  row
                  label={m.communitysettings_alert_count()}
                  hint={m.communitysettings_alert_count_hint()}
                  type="number"
                  inputMode="numeric"
                  disabled={!canEdit}
                  changed={changed('alertCount', field.state.value)}
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="alertWindowDays"
            validators={{ onChange: whole(1, 365) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="community-alert-window-days"
                  row
                  label={m.communitysettings_alert_window_days()}
                  hint={m.communitysettings_alert_window_days_hint()}
                  type="number"
                  inputMode="numeric"
                  disabled={!canEdit}
                  changed={changed('alertWindowDays', field.state.value)}
                />
              )
            }}
          </form.AppField>
        </SettingsSection>

        <SettingsSection
          title={m.communitysettings_section_watch()}
          description={m.communitysettings_section_watch_description()}
        >
          <form.AppField
            name="watchIntervalMinutes"
            validators={{ onChange: whole(1, 1440) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="community-watch-interval"
                  row
                  label={m.communitysettings_watch_interval()}
                  hint={m.communitysettings_watch_interval_hint()}
                  type="number"
                  inputMode="numeric"
                  disabled={!canEdit}
                  changed={changed('watchIntervalMinutes', field.state.value)}
                />
              )
            }}
          </form.AppField>
        </SettingsSection>

        <SettingsSection
          title={m.communitysettings_section_positions()}
          description={m.communitysettings_section_positions_description()}
        >
          <form.AppField
            name="positionIntervalSeconds"
            validators={{ onChange: validPositionInterval }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="community-position-interval"
                  row
                  label={m.communitysettings_position_interval()}
                  hint={m.communitysettings_position_interval_hint()}
                  type="number"
                  inputMode="numeric"
                  disabled={!canEdit}
                  changed={changed(
                    'positionIntervalSeconds',
                    field.state.value
                  )}
                />
              )
            }}
          </form.AppField>
        </SettingsSection>

        <SettingsSection
          title={m.communitysettings_section_sign_in()}
          description={m.communitysettings_section_sign_in_description()}
        >
          {ownFactorMissing && (
            <FormError className="my-3">
              {errorMessage(update.error)}{' '}
              <Link to="/account" className="font-medium underline">
                {m.auth_viewonly_link()}
              </Link>
            </FormError>
          )}
          <form.AppField name="requireSecondFactor">
            {(field) => {
              return (
                <field.CheckboxField
                  id="community-require-second-factor"
                  row
                  label={m.communitysettings_second_factor()}
                  hint={m.communitysettings_second_factor_hint()}
                  disabled={!canEdit}
                  changed={changed('requireSecondFactor', field.state.value)}
                />
              )
            }}
          </form.AppField>
        </SettingsSection>
      </form.Form>

      {canEdit && (
        <SaveBar
          count={count}
          pending={update.isPending}
          onDiscard={() => {
            form.reset()
            update.reset()
          }}
          onSave={() => {
            void form.handleSubmit()
          }}
        />
      )}
    </form.AppForm>
  )
}
