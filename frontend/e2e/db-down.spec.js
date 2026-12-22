import { test, expect } from '@playwright/test'

test('stopped database errors pass through the proxy and remain visible in the UI', async ({ page, request }) => {
  const health = await request.get('/api/health')
  expect(health.status()).toBe(500)
  expect(await health.json()).toEqual({ status: 'error', database: 'disconnected', message: 'dependency unavailable' })
  const users = await request.get('/api/users')
  expect(users.status()).toBe(500)
  expect(await users.json()).toEqual({ error: 'Unable to process request' })
  await page.goto('/')
  await expect(page.getByRole('alert')).toHaveText('Error: HTTP error: 500', { timeout: 15000 })
  await expect(page.getByLabel('Name:', { exact: true })).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
})
