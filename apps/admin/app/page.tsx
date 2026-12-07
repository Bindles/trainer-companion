import type { Catalogue } from '@pt/engine';
import bundleJson from '../public/bundle.v1.json';
import validation from '../validation.json';
import AdminConsole from './AdminConsole';

export const dynamic = 'force-static';

export default function Page() {
  const bundle = bundleJson as unknown as Catalogue;
  return <AdminConsole bundle={bundle} validation={validation} />;
}
