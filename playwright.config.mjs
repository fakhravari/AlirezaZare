import {defineConfig, devices} from '@playwright/test';

const artifactRoot = 'C:/AlirezaZare-build-artifacts';

export default defineConfig({
  testDir: './tests/browser',
  outputDir: `${artifactRoot}/playwright/test-results`,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', {open: 'never', outputFolder: `${artifactRoot}/playwright/playwright-report`}]],
  use: {
    baseURL: 'http://127.0.0.1:5198',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {name: 'desktop', use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 1000}}},
    {name: 'mobile', use: {...devices['Pixel 7'], viewport: {width: 360, height: 800}}},
  ],
  webServer: {
    command: 'dotnet run --no-build --project Shop/Shop.csproj --no-launch-profile --urls http://127.0.0.1:5198',
    url: 'http://127.0.0.1:5198',
    reuseExistingServer: !process.env.CI,
    env: {ASPNETCORE_ENVIRONMENT: 'Development', Seo__SiteUrl: 'http://127.0.0.1:5198/'},
    timeout: 60000,
  },
});
