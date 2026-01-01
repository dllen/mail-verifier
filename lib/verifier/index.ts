import { VerificationResult, MxRecord } from './types';
// import { connect } from 'cloudflare:sockets';

export async function verifyEmail(email: string): Promise<VerificationResult> {
  const result: VerificationResult = {
    email,
    isValid: false,
    format: { isValid: false },
    domain: { isValid: false, hasMx: false },
    smtp: { isValid: false, canConnect: false, mailboxExists: false },
  };

  // 1. Format Validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    result.error = 'Invalid email format';
    return result;
  }
  result.format.isValid = true;

  const [, domain] = email.split('@');

  // 2. Domain and MX Validation
  try {
    const mxRecords = await getMxRecords(domain);
    if (mxRecords.length > 0) {
      result.domain.isValid = true;
      result.domain.hasMx = true;
      result.domain.mxRecords = mxRecords.map(r => r.exchange);
    } else {
      result.error = 'No MX records found';
      return result;
    }

    // 3. SMTP Validation
    // Try the highest priority MX record (lowest number)
    const bestMx = mxRecords[0].exchange;
    const smtpResult = await verifySmtp(email, bestMx);

    result.smtp = {
      isValid: smtpResult.mailboxExists,
      canConnect: smtpResult.canConnect,
      mailboxExists: smtpResult.mailboxExists,
      message: smtpResult.message,
    };

    if (result.smtp.mailboxExists) {
      result.isValid = true;
    }
  } catch (error: unknown) {
    const err = error as Error;
    result.error = err.message || 'Verification failed';
  }

  return result;
}

interface DoHAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface DoHResponse {
  Status: number;
  Answer?: DoHAnswer[];
}

async function getMxRecords(domain: string): Promise<MxRecord[]> {
  try {
    // Try AliDNS (works better in some regions)
    const response = await fetch(`https://dns.alidns.com/resolve?name=${domain}&type=MX`);

    if (!response.ok) {
      console.error(`DNS query failed: ${response.status} ${response.statusText}`);
      return [];
    }

    const data = (await response.json()) as DoHResponse;
    console.log(`DNS response for ${domain}:`, JSON.stringify(data, null, 2));

    if (!data.Answer) {
      console.warn(`No Answer in DNS response for ${domain}`);
      return [];
    }

    return data.Answer.filter(record => record.type === 15) // MX type is 15
      .map(record => {
        // MX record data format usually: "priority exchange"
        // But DoH might return it as string or struct.
        // Cloudflare DoH returns data as string: "10 mail.example.com."
        const parts = record.data.split(' ');
        const priority = parseInt(parts[0]);
        const exchange = parts[1].endsWith('.') ? parts[1].slice(0, -1) : parts[1];
        return { priority, exchange };
      })
      .sort((a: MxRecord, b: MxRecord) => a.priority - b.priority);
  } catch (e) {
    console.error('DNS lookup failed:', e);
    return [];
  }
}

async function verifySmtp(
  email: string,
  mxHost: string
): Promise<{ canConnect: boolean; mailboxExists: boolean; message?: string }> {
  const result = { canConnect: false, mailboxExists: false, message: '' };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let socket: any = null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { connect } = require('cloudflare:sockets');

    // 1. Connect
    try {
      socket = connect(mxHost + ':25');
      await socket.opened;
      result.canConnect = true;
    } catch (e: unknown) {
      const err = e as Error;
      result.message = `Connection failed: ${err.message}`;
      return result;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const writer = socket.writable.getWriter();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const reader = socket.readable.getReader();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    // Helper to read until a specific code or regex
    const readUntilCode = async (): Promise<string> => {
      // Read loop
      let attempts = 0;
      while (attempts < 10) {
        const { value, done } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        // console.log('S received:', text);
        if (text.match(/^\d{3}/)) return text;
        attempts++;
      }
      return '';
    };

    // Handshake
    // 1. Read banner
    let response = await readUntilCode();
    if (!response.startsWith('220')) {
      result.message = 'Invalid banner';
      return result;
    }

    // 2. HELO
    await writer.write(encoder.encode('HELO mail-verifier.com\r\n'));
    response = await readUntilCode();
    if (!response.startsWith('250')) {
      result.message = 'HELO failed';
      return result;
    }

    // 3. MAIL FROM
    await writer.write(encoder.encode('MAIL FROM:<check@mail-verifier.com>\r\n'));
    response = await readUntilCode();
    if (!response.startsWith('250')) {
      result.message = 'MAIL FROM failed';
      return result;
    }

    // 4. RCPT TO
    await writer.write(encoder.encode(`RCPT TO:<${email}>\r\n`));
    response = await readUntilCode();

    if (response.startsWith('250')) {
      result.mailboxExists = true;
      result.message = 'Mailbox exists';
    } else if (response.startsWith('550')) {
      result.mailboxExists = false;
      result.message = 'Mailbox does not exist';
    } else {
      result.mailboxExists = false; // Unknown state, assume fail or greylisting
      result.message = `Unexpected response: ${response.trim()}`;
    }

    // 5. QUIT
    await writer.write(encoder.encode('QUIT\r\n'));

    return result;
  } catch (e: unknown) {
    const err = e as Error;
    result.message = `SMTP Error: ${err.message}`;
    return result;
  } finally {
    if (socket) {
      try {
        socket.close();
      } catch {
        // ignore
      }
    }
  }
}
