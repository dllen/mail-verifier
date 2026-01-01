export interface VerificationResult {
  email: string;
  isValid: boolean;
  format: {
    isValid: boolean;
  };
  domain: {
    isValid: boolean;
    hasMx: boolean;
    mxRecords?: string[];
  };
  smtp: {
    isValid: boolean;
    message?: string;
    canConnect: boolean;
    mailboxExists: boolean;
  };
  error?: string;
}

export interface MxRecord {
  exchange: string;
  priority: number;
}
