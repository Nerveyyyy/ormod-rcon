import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { m } from '@/paraglide/messages.js'
import type { Weather } from '../queries'
import { useAnnounce, useSetTime, useSetWeather } from '../queries'
import { DialogBody, requiredText } from './dialog-body'

interface Props {
  serverId: string
  onClose: () => void
}

export const AnnounceForm = ({ serverId, onClose }: Props): JSX.Element => {
  const announce = useAnnounce(serverId)
  const form = useAppForm({
    defaultValues: { message: '' },
    onSubmit: ({ value }): void => {
      announce.mutate(
        { message: value.message.trim() },
        {
          onSuccess: (): void => {
            toast.success(m.overview_announced())
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={announce.error}
          pending={announce.isPending}
          submitLabel={m.overview_announce_send()}
          onCancel={onClose}
        >
          <form.AppField
            name="message"
            validators={{
              onChange: requiredText(500, m.overview_error_message()),
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="announce-message"
                  label={m.overview_field_message()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={500}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

// "14:30" to the game's 1430
const toGameTime = (value: string): number => {
  const [hours = 0, minutes = 0] = value.split(':').map(Number)
  return hours * 100 + minutes
}

export const TimeForm = ({ serverId, onClose }: Props): JSX.Element => {
  const setTime = useSetTime(serverId)
  const form = useAppForm({
    defaultValues: { time: '12:00' },
    onSubmit: ({ value }): void => {
      setTime.mutate(
        { time: toGameTime(value.time) },
        {
          onSuccess: (): void => {
            toast.success(m.overview_time_set({ time: value.time }))
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={setTime.error}
          pending={setTime.isPending}
          submitLabel={m.overview_time_submit()}
          onCancel={onClose}
        >
          <form.AppField
            name="time"
            validators={{
              onChange: ({ value }) => {
                return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
                  ? undefined
                  : m.overview_error_time()
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="server-time"
                  label={m.overview_field_time()}
                  type="time"
                  inputClassName="bg-ground"
                  autoFocus
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

const WEATHER_LABEL = {
  clear: m.weather_clear,
  sparse: m.weather_sparse,
  cloudy: m.weather_cloudy,
  overcast: m.weather_overcast,
  lightrain: m.weather_lightrain,
  stormy: m.weather_stormy,
  lightningstorm: m.weather_lightningstorm,
} satisfies Record<Weather, () => string>

export const weatherLabel = (weather: Weather): string => {
  return WEATHER_LABEL[weather]()
}

interface WeatherProps extends Props {
  current?: Weather
}

export const WeatherForm = ({
  serverId,
  current,
  onClose,
}: WeatherProps): JSX.Element => {
  const setWeather = useSetWeather(serverId)
  const form = useAppForm({
    defaultValues: { weather: current ?? 'clear' },
    onSubmit: ({ value }): void => {
      const weather = value.weather as Weather
      setWeather.mutate(
        { weather },
        {
          onSuccess: (): void => {
            toast.success(
              m.overview_weather_set({ weather: weatherLabel(weather) })
            )
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={setWeather.error}
          pending={setWeather.isPending}
          submitLabel={m.overview_weather_submit()}
          onCancel={onClose}
        >
          <form.AppField name="weather">
            {(field) => {
              return (
                <field.SelectField
                  id="server-weather"
                  label={m.overview_field_weather()}
                  className="bg-ground"
                  autoFocus
                  options={Object.entries(WEATHER_LABEL).map(
                    ([value, label]) => {
                      return { value, label: label() }
                    }
                  )}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}
