import { Link } from 'react-router-dom'
import { Button, EmptyState } from '@/components/ui'

export default function NotFound() {
  return <EmptyState title="Page not found" body="That page does not exist." action={<Link to="/"><Button variant="primary">Back home</Button></Link>} />
}
