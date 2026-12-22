import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { House } from 'lucide-react';
import { BrandGlow, PublicTopBar } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = 'Page not found · Vireo';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="relative flex min-h-dvh shrink-0 flex-col bg-bg text-text">
      <BrandGlow />
      <PublicTopBar />
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-5 pb-24 text-center">
        <p className="font-numeric text-4xl text-brand-soft" aria-hidden="true">
          404
        </p>
        <h1 className="font-display-tight text-2xl text-text sm:text-3xl">This page spent itself.</h1>
        <p className="max-w-sm text-text-2">Nothing lives at this address. Your money is fine, though.</p>
        <Button asChild size="lg" className="mt-2">
          <Link to="/">
            <House aria-hidden="true" /> Back home
          </Link>
        </Button>
      </main>
    </div>
  );
}
