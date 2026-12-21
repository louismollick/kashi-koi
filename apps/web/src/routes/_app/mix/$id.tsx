import { createFileRoute } from '@tanstack/react-router';
import { MixDetail } from '@/components/MixDetail';

export const Route = createFileRoute('/_app/mix/$id')({ component: HomeMix });

/** A mix opened from Home; Home stays lit in the tab bar. */
function HomeMix() {
  return <MixDetail id={Route.useParams().id} />;
}
