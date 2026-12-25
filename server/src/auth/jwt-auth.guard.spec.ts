import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  function contextWithAuthorization(authorization?: string): ExecutionContext {
    const request = { headers: authorization ? { authorization } : {} };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;
  }

  it('rejects requests without a bearer token', async () => {
    const jwt = { verifyAsync: vi.fn() } as any;
    const guard = new JwtAuthGuard(jwt);

    await expect(guard.canActivate(contextWithAuthorization())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('attaches the verified payload to the request', async () => {
    const payload = { sub: 'user-1', role: 'Admin' };
    const jwt = { verifyAsync: vi.fn().mockResolvedValue(payload) } as any;
    const guard = new JwtAuthGuard(jwt);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect((request as any).user).toEqual(payload);
  });

  it('rejects an expired or invalid token', async () => {
    const jwt = { verifyAsync: vi.fn().mockRejectedValue(new Error('expired')) } as any;
    const guard = new JwtAuthGuard(jwt);

    await expect(
      guard.canActivate(contextWithAuthorization('Bearer invalid')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
