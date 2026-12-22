import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('proxy rewrites all API methods and preserves 400/404/500 JSON responses', async ({ request }) => {
  const health = await request.get('/api/health')
  expect(health.status()).toBe(200)
  expect(await health.json()).toEqual({ status: 'ok', database: 'connected' })
  const user = { name: 'Proxy test', email: `proxy-${randomUUID()}@example.com` }
  const created = await request.post('/api/users', { data: user })
  expect(created.status()).toBe(201)
  const { id } = await created.json()
  try {
    const listed = await request.get('/api/users')
    expect(listed.status()).toBe(200)
    expect(await listed.json()).toContainEqual({ id, ...user })
    expect((await request.post('/api/users', { data: {} })).status()).toBe(400)
    const duplicate = await request.post('/api/users', { data: user })
    expect(duplicate.status()).toBe(500)
    expect(await duplicate.json()).toEqual({ error: 'Unable to process request' })
    const updated = await request.put(`/api/users/${id}`, { data: { ...user, name: 'Proxy updated' } })
    expect(updated.status()).toBe(200)
    expect(await updated.json()).toEqual({ id, ...user, name: 'Proxy updated' })
    expect((await request.delete(`/api/users/${id}`)).status()).toBe(200)
    for (const response of [await request.put(`/api/users/${id}`, { data: user }), await request.delete(`/api/users/${id}`)]) {
      expect(response.status()).toBe(404)
      expect(await response.json()).toEqual({ error: 'User not found' })
    }
  } finally {
    await request.delete(`/api/users/${id}`)
  }
})
