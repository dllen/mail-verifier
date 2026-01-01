'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { VerificationResult } from '@/lib/verifier/types';

export function VerifierForm() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | { error: string } | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as VerificationResult | { error: string };
      setResult(data);
    } catch {
      setResult({ error: 'Failed to verify' });
    } finally {
      setLoading(false);
    }
  };

  const isVerificationResult = (res: unknown): res is VerificationResult => {
    return typeof res === 'object' && res !== null && 'format' in res;
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <form onSubmit={handleVerify} className="space-y-4">
        <div className="flex space-x-2">
          <Input
            type="email"
            placeholder="Enter email address"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <Button type="submit" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify'}
          </Button>
        </div>
      </form>

      {result && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Result
              {isVerificationResult(result) && result.isValid ? (
                <Badge className="bg-green-500">Valid</Badge>
              ) : (
                <Badge variant="destructive">Invalid</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isVerificationResult(result) ? (
              <>
                <div className="flex justify-between">
                  <span>Format:</span>
                  <span>{result.format?.isValid ? '✅' : '❌'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Domain (MX):</span>
                  <span>{result.domain?.hasMx ? '✅' : '❌'}</span>
                </div>
                <div className="flex justify-between">
                  <span>SMTP Connect:</span>
                  <span>{result.smtp?.canConnect ? '✅' : '❌'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Mailbox Exists:</span>
                  <span>{result.smtp?.mailboxExists ? '✅' : '❌'}</span>
                </div>
                {result.smtp?.message && (
                  <div className="text-sm text-gray-500 mt-2">Message: {result.smtp.message}</div>
                )}
              </>
            ) : null}

            {result.error && <div className="text-sm text-red-500 mt-2">Error: {result.error}</div>}

            <details className="mt-4">
              <summary className="text-xs cursor-pointer text-gray-400">Raw JSON</summary>
              <pre className="text-xs bg-gray-100 p-2 rounded mt-1 overflow-auto text-black">
                {JSON.stringify(result, null, 2)}
              </pre>
            </details>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
