import { RefreshSessionError } from '@/shared/auth/application/errors/refresh-session-error';
import { makeRefreshSessionUseCase } from '@/shared/auth/factories/make-refresh-session-use-case';
import { cookies } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';

export async function POST(_: NextRequest) {
    const cookieStore = await cookies();

    try {
        const refreshSessionUseCase = makeRefreshSessionUseCase(cookieStore);
        const result = await refreshSessionUseCase.execute();

        return NextResponse.json({
            accessToken: result.accessToken,
            redirectTo: result.redirectTo ?? null,
        });
    } catch (error) {
        if (error instanceof RefreshSessionError) {
            return NextResponse.json({ error: error.message }, { status: error.statusCode });
        }

        console.error('Token refresh failed with unknown error - ', error);
        return NextResponse.json({ error: 'Refresh failed' }, { status: 500 });
    }
}
