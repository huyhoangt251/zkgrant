import { handle } from '../../server/zkgrant-core'

/** Netlify Function entry. Routed from /api/zkgrant/* by the redirect in public/_redirects. */
export default (req: Request) => handle(req)
