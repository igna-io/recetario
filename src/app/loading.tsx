import { bookName } from '@/lib/branding';
export default function Loading() { return <main id="main" className="page-shell" aria-label="Loading cookbook" aria-busy="true"><p className="eyebrow">{bookName}</p><div className="loading-lines"><span style={{ width: '55%' }} /><span style={{ width: '80%' }} /><span style={{ width: '70%' }} /></div></main>; }
