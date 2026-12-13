import closeWithGrace from 'close-with-grace'
import Fastify from 'fastify'
import fp from 'fastify-plugin'
import serviceApp, { serverOptions } from './app.js'

const app = Fastify(serverOptions())
app.register(fp(serviceApp))
await app.ready()

closeWithGrace({ delay: 5_000 }, async ({ signal, err }) => {
  if (err) {
    app.log.error({ err }, 'shutting down after error')
  } else {
    app.log.info({ signal }, 'shutting down')
  }
  await app.close()
})

try {
  await app.listen({
    host: app.config.HOST,
    port: app.config.PORT,
  })
} catch (err) {
  app.log.error({ err }, 'could not start')
  process.exit(1)
}
