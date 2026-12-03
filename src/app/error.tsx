'use client';
import { bookName } from '@/lib/branding';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <main id="main" className="auth-shell"><p className="eyebrow">{bookName}</p><h1 className="page-title">A moment, please.</h1><p className="muted">We couldn’t open the book. Try again, or sign in to reconnect.</p><div className="flex flex-wrap gap-3 mt-8"><Button onClick={reset}>Try again</Button><Button asChild variant="outline"><Link href="/login">Sign in</Link></Button></div></main>; }
