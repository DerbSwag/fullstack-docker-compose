import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const uniqueUser = () => ({ name: `E2E ${randomUUID()}`, email: `e2e-${randomUUID()}@example.com` })

test('empty users state is rendered from the real database', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('No users yet.')
  await expect(page.getByRole('article')).toHaveCount(0)
})

test('browser CRUD persists across refresh through the frontend origin', async ({ page, request }) => {
  const user = uniqueUser()
  let id
  try {
    await page.goto('/')
    await page.getByLabel('Name:', { exact: true }).fill(user.name)
    await page.getByLabel('Email:', { exact: true }).fill(user.email)
    const created = page.waitForResponse(r => r.url().endsWith('/api/users') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Add User', exact: true }).click()
    const response = await created
    expect(response.status()).toBe(201)
    id = (await response.json()).id
    await page.reload()
    const row = page.getByRole('article', { name: `User ${id}`, exact: true })
    await expect(row).toContainText(user.email)
    await row.getByRole('button', { name: 'Edit', exact: true }).click()
    await row.getByLabel('Edit name').fill(`${user.name} updated`)
    await row.getByLabel('Edit email').fill(`updated-${user.email}`)
    const updated = page.waitForResponse(r => r.url().endsWith(`/api/users/${id}`) && r.request().method() === 'PUT')
    await row.getByRole('button', { name: 'Save', exact: true }).click()
    expect((await updated).status()).toBe(200)
    await page.reload()
    await expect(row).toContainText(`${user.name} updated`)
    await expect(row).toContainText(`updated-${user.email}`)
    const deleted = page.waitForResponse(r => r.url().endsWith(`/api/users/${id}`) && r.request().method() === 'DELETE')
    await row.getByRole('button', { name: 'Delete', exact: true }).click()
    expect((await deleted).status()).toBe(200)
    await page.reload()
    await expect(row).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveText('No users yet.')
  } finally {
    if (id) await request.delete(`/api/users/${id}`)
  }
})

test('validation and a database error keep the form usable for recovery', async ({ page, request }) => {
  const user = uniqueUser()
  const ids = []
  try {
    await page.goto('/')
    const name = page.getByLabel('Name:', { exact: true })
    const email = page.getByLabel('Email:', { exact: true })
    await page.getByRole('button', { name: 'Add User', exact: true }).click()
    expect(await name.evaluate(el => el.validity.valueMissing)).toBe(true)
    await name.fill('   ')
    await email.fill(user.email)
    const invalid = page.waitForResponse(r => r.url().endsWith('/api/users') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Add User', exact: true }).click()
    expect((await invalid).status()).toBe(400)
    await expect(page.getByRole('alert')).toHaveText('Error: HTTP error: 400')
    await name.fill(user.name)
    const add = async () => {
      const response = page.waitForResponse(r => r.url().endsWith('/api/users') && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Add User', exact: true }).click()
      return response
    }
    const first = await add()
    expect(first.status()).toBe(201)
    ids.push((await first.json()).id)
    await expect(name).toHaveValue('')
    await name.fill(user.name)
    await email.fill(user.email)
    expect((await add()).status()).toBe(500)
    await expect(page.getByRole('alert')).toHaveText('Error: HTTP error: 500')
    await expect(page.getByRole('article', { name: `User ${ids[0]}`, exact: true })).toContainText(user.email)
    await email.fill(`retry-${user.email}`)
    const retried = await add()
    expect(retried.status()).toBe(201)
    ids.push((await retried.json()).id)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('article')).toHaveCount(2)
  } finally {
    for (const id of ids) await request.delete(`/api/users/${id}`)
  }
})
