import { bookName } from '@/lib/branding';
import Link from 'next/link';
export default function NotFound() { return <main id="main" className="auth-shell"><p className="eyebrow">{bookName}</p><h1 className="page-title">A missing page.</h1><p className="muted">This recipe or version could not be found.</p><Link className="quiet-link underline inline-block mt-7" href="/">Back to the book</Link></main>; }
