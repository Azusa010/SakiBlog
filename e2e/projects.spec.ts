import { test, expect } from '@playwright/test'

test('作品列表进入详情并展示真实项目入口', async ({ page }) => {
  await page.goto('/projects')
  const project = page.getByRole('link', { name: '查看 SakiBlog 项目详情' })
  await expect(project).toBeVisible()
  await project.click()

  await expect(page).toHaveURL(/\/projects\/sakiblog$/)
  await expect(page.getByRole('heading', { name: 'SakiBlog', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /源代码/ })).toHaveAttribute(
    'href',
    'https://github.com/Azusa010/SakiBlog',
  )
  await expect(page.getByRole('link', { name: /下一个作品/ })).toContainText('Personal Agent')
})

test('无效作品地址提供返回入口', async ({ page }) => {
  await page.goto('/projects/not-a-project')
  await expect(page.getByRole('heading', { name: '没有找到这个作品' })).toBeVisible()
  await expect(page.getByRole('link', { name: '返回作品集' })).toHaveAttribute('href', '/projects')
})
