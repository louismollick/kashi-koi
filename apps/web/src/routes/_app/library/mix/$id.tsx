import { createFileRoute } from '@tanstack/react-router';
import { MixDetail } from '@/components/MixDetail';

export const Route = createFileRoute('/_app/library/mix/$id')({ component: LibraryMix });

/** A mix opened from the Library list; Library stays lit in the tab bar. */
function LibraryMix() {
  return <MixDetail id={Route.useParams().id} />;
}
