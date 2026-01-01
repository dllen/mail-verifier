import { VerifierForm } from '@/components/VerifierForm';

export const runtime = 'edge';

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-background">
      <main className="max-w-4xl w-full mx-auto space-y-8 flex flex-col items-center">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Email Verifier</h1>
          <p className="text-xl text-muted-foreground">
            Verify email validity, MX records, and SMTP existence.
          </p>
        </div>

        <VerifierForm />

        <div className="mt-12 text-center text-sm text-muted-foreground">
          <p>Powered by Cloudflare Workers & Next.js</p>
        </div>
      </main>
    </div>
  );
}
