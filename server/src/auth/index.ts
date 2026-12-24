/**
 * Bridge contract verifying JWT sessions issued by the existing Express auth service.
 */
export interface VerifiedSession {
  userId: string | null;
  alias: string;
  isGuest: boolean;
}

export interface AuthVerifierAdapter {
  verifyToken(token: string | null | undefined): Promise<VerifiedSession>;
}
