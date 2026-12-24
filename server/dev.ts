/** Local verifier for the sandbox and development. Mirrors the Netlify Function. Start with `bun run server`. */
import { handle } from './zkgrant-core'

declare const Bun: { serve(options: { port: number; fetch: (req: Request) => Response | Promise<Response> }): unknown }

const port = Number(process.env.VERIFIER_PORT) || 3001
Bun.serve({ port, fetch: handle })
console.log(`zkgrant verifier listening on http://localhost:${port}`)
