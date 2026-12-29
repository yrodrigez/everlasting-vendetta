type RefreshResult = { ok: boolean, accessToken?: string, unauthorized?: boolean }
let refreshInFlight: Promise<RefreshResult> | null = null
const broadCast = typeof window !== 'undefined' ? new BroadcastChannel('auth') : null

export function withRefreshMutex(fn: () => Promise<RefreshResult>) {
    if (refreshInFlight) return refreshInFlight
    refreshInFlight = fn()
        .then(res => {
            if (res.ok && res.accessToken) {
                broadCast?.postMessage({ type: 'refreshed', accessToken: res.accessToken, ok: true })
            } else if (res.unauthorized) {
                broadCast?.postMessage({ type: 'refresh-failed', ok: false })
            }
            return res
        })
        .catch(() => ({ ok: false }))
        .finally(() => { refreshInFlight = null })
    return refreshInFlight
}
