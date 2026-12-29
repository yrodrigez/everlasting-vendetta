const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const ts = require('typescript')

// Run the Next modules without starting a browser, substituting only HTTP.
function load(file, imports) {
    const source = readFileSync(require.resolve(`../src/${file}.ts`), 'utf8')
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
    })
    const exports = {}
    new Function('exports', 'require', outputText)(exports, name => imports[name] ?? require(name))
    return exports
}

const previous = { id: 1, realm: { slug: 'spineshatter' } }
const forever = { id: 2, realm: { slug: 'forever' }, name: 'Rime Fang' }

test('server sessions expose Forever to the raid guard and never invent Spineshatter', async () => {
    let active = forever
    const { default: createSession } = load('util/supabase/createServerSession', {
        'server-only': {},
        'next/headers': { cookies: async () => ({ get: () => ({ value: 'test' }) }) },
        '@/util/constants': { REFRESH_TOKEN_COOKIE_KEY: 'test' },
        '@supabase/supabase-js': {},
        '@/shared/auth/factories/make-refresh-session-use-case': {
            makeRefreshSessionUseCase: () => ({
                execute: async () => ({ accessToken: `.${Buffer.from('{"sub":"user"}').toString('base64url')}.` })
            })
        },
        '@/lib/api': {
            createServerApiClient: () => ({}),
            createAPIService: () => ({ characters: { getSelected: async () => active } })
        }
    })
    const session = async () => (await createSession()).auth.getSession()
    assert.equal((await session()).selectedCharacter.realmSlug, 'forever')
    active = { id: 2, realm: { realm: forever.realm } }
    assert.equal((await session()).selectedCharacter, undefined)
    active = { id: 2 }
    assert.equal((await session()).selectedCharacter, undefined)
})

function setup(http) {
    const api = load('lib/api', {
        '@/util/character-name': load('util/character-name', {}),
        './session-retry': load('lib/session-retry', {})
    })
    const { useCharacterStore } = load('components/characterStore', {
        '@/lib/api': { createAPIService: () => api.createAPIService(http) }
    })
    return useCharacterStore.getState
}

test('a failed selection never replaces the confirmed character', async () => {
    const state = setup({
        get: async () => ({ data: previous }),
        post: async () => { throw new Error('offline') }
    })
    await state().syncSelection()
    await assert.rejects(state().setSelectedCharacter(forever), /offline/)
    assert.equal(state().selectedCharacter, previous)
    assert.equal(state().saving, false)
})

test('a stale profile cannot supply a realm or overwrite the subsequent selection', async () => {
    const stale = Promise.withResolvers()
    const state = setup({
        get: () => stale.promise,
        post: async (url, body) => {
            assert.equal(url, '/auth/characters/select')
            assert.deepEqual(body, { characterId: 2 })
            return { data: forever }
        }
    })
    const read = state().syncSelection()
    const write = state().setSelectedCharacter({ ...previous, id: 2 })
    stale.resolve({ data: previous })
    await Promise.all([read, write])
    assert.equal(state().selectedCharacter.realm.slug, 'forever')
})

test('missing realm requires reselection; logout discards a late response', async () => {
    const late = Promise.withResolvers()
    let first = true
    const state = setup({ get: () => {
        if (!first) return late.promise
        first = false
        return { data: { id: 2 } }
    } })
    await state().syncSelection()
    assert.equal(state().selectedCharacter, null)
    const read = state().syncSelection()
    await Promise.resolve()
    state().clear()
    late.resolve({ data: forever })
    await read
    assert.equal(state().selectedCharacter, null)
})

test('saving a role does not reselect a character changed on another device', async () => {
    let active = forever
    const state = setup({
        get: async () => ({ data: active }),
        post: async (url, body) => {
            assert.equal(url, '/auth/characters/role')
            assert.deepEqual(body, { characterId: 2, selectedRole: 'tank' })
            return { data: { ...forever, selectedRole: 'tank' } }
        }
    })
    await state().syncSelection()
    active = previous
    await state().setRole('tank')
    assert.equal(state().selectedCharacter, previous)
})

test('reservation requires explicit confirmation after a same-realm change during validation', async () => {
    let active = { ...forever, realmSlug: 'forever', level: 60, selectedRole: 'tank' }
    const other = { ...active, id: 3 }
    const reservations = []
    const db = {
        from(table) {
            return {
                select() { return this },
                eq() { return this },
                single: () => ({ data: { realm: 'forever', is_reservations_allowed: true, raid: { min_level: 60 } } }),
                limit: () => ({ data: [{}] }),
                overrideTypes: () => ({ data: [] }),
                data: table === 'raid_loot_reservation' ? [] : undefined
            }
        }
    }
    const { POST } = load('app/api/v1/services/reserve/route', {
        '@/util/supabase/createServerSession': async () => ({
            auth: { getSession: async () => ({ id: 'user', selectedCharacter: active }) },
            getSupabase: async () => db,
            apiService: { characters: { getSelected: async () => other } }
        }),
        '@/lib/database/raid_resets/registerOnRaid': {},
        '@/app/raid/[id]/soft-reserv/reservation-rules': load('app/raid/[id]/soft-reserv/reservation-rules', { '@/util/constants': {} }),
        '@/app/raid/[id]/soft-reserv/reservations-repository': {
            ReservationsRepository: class {
                fetchMaxReservations() { return 2 }
                reserveItem(...args) { reservations.push(args); return { id: 'reservation' } }
            }
        }
    })
    const submit = characterId => POST({ json: async () => ({ resetId: 'raid', itemId: 42, characterId }) })
    assert.equal((await submit(2)).status, 409)
    active = other
    assert.equal((await submit(2)).status, 409)
    assert.deepEqual(reservations, [])
    assert.equal((await submit(3)).status, 201)
    assert.deepEqual(reservations, [['raid', 42, 3]])
})
