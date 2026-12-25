import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startedAt;
          console.log(
            `[HTTP] ${request.method} ${request.originalUrl} ${response.statusCode} ${duration}ms`,
          );
        },
        error: (error: { status?: number }) => {
          const duration = Date.now() - startedAt;
          console.log(
            `[HTTP] ${request.method} ${request.originalUrl} ${error.status ?? 500} ${duration}ms`,
          );
        },
      }),
    );
  }
}
