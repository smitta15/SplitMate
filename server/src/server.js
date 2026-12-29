import 'dotenv/config'
import mongoose from 'mongoose'
const { app } = await import('./app.js')
mongoose.set('bufferCommands', false)
try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://SplitMate:SplitMate123@splitmate.sisebyb.mongodb.net/')
  await Promise.all(Object.values(mongoose.models).map(model => model.init()))
} catch (e) {
  console.error('MongoDB startup failed:', e.message)
  process.exit(1)
}

const server = app.listen(process.env.PORT || 5000, () => console.log('API ready'))
let stopping = false
async function shutdown(signal) {
  if (stopping) return
  stopping = true
  console.log(`Shutting down after ${signal}`)
  server.close(async error => {
    if (error) console.error('HTTP shutdown:', error.message)
    try { await mongoose.disconnect() } catch (e) { console.error('MongoDB shutdown:', e.message) }
    process.exitCode = error ? 1 : 0
  })
}
process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))
