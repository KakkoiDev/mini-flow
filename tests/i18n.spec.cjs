const { test, expect } = require('@playwright/test');

const page0 = 'http://127.0.0.1:8765/';

test('English is the default for an English browser', async ({ page }) => {
  await page.goto(page0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Start blank' })).toBeVisible();
  await expect(page.getByRole('button', { name: '日本語', exact: true })).toBeVisible();
});

test('a Japanese browser gets the Japanese interface', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  const page = await context.newPage();
  await page.goto(page0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('button', { name: '新規ボード' })).toBeVisible();
  await context.close();
});

test('the language button switches and the choice persists', async ({ page }) => {
  await page.goto(page0);
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('button', { name: '新規ボード' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ライブセッション' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'コードとエクスポート' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '新規ボード' })).toBeVisible();

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start blank' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.goto(page0 + '?lang=ja');
  await expect(page.getByRole('button', { name: '新規ボード' })).toBeVisible();
  await page.goto(page0 + '?lang=en');
  await expect(page.getByRole('button', { name: 'Start blank' })).toBeVisible();
});

test('dialogs, panels and status messages are translated', async ({ page }) => {
  await page.goto(page0 + '?lang=ja');
  await page.getByRole('button', { name: 'コードとエクスポート' }).click();
  await expect(page.getByRole('button', { name: 'コードとエクスポートを閉じる' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Mermaid ソース' })).toBeVisible();
  await page.getByRole('button', { name: 'コードとエクスポートを閉じる' }).click();

  await page.getByRole('button', { name: 'プロジェクト' }).click();
  await expect(page.getByRole('button', { name: 'プロジェクトを閉じる' })).toBeVisible();
  await page.getByRole('button', { name: 'プロジェクトを閉じる' }).click();

  await page.getByRole('button', { name: 'ライブセッション' }).click();
  await expect(page.getByRole('heading', { name: 'ライブセッション' })).toBeVisible();
  await expect(page.getByText('AI エージェント', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'その他の操作' }).click();
  await expect(page.getByRole('menuitem', { name: 'English', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: '新規ボード' })).toBeVisible();
});

test('board content stays as written', async ({ page }) => {
  await page.goto(page0 + '?lang=ja');
  await page.waitForFunction(() => window.miniFlowEditor);
  await page.evaluate(() => {
    const editor = window.miniFlowEditor;
    editor.setProject({ version: 1, source: 'flowchart TD\n    A["Undo"]\n    B["Copy link"]\n    A --> |Close| B',
      positions: { A: [100, 100], B: [100, 260] } }, { highlight: false });
  });
  const canvas = page.locator('svg[translate="no"]').first();
  await expect(canvas).toContainText('Undo');
  await expect(canvas).toContainText('Copy link');
  await expect(canvas).toContainText('Close');
  await expect(canvas).not.toContainText('元に戻す');
});
