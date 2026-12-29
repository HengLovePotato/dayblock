import { Link } from 'react-router';
import { EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      action={
        <Link to="/" className="btn-primary">
          Back to your day
        </Link>
      }
    >
      That page doesn’t exist, or it belongs to someone else.
    </EmptyState>
  );
}
