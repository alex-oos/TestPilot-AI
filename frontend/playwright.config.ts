import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'tests',testMatch:'**/*.e2e.ts',timeout:90000,use:{baseURL:process.env.TESTPILOT_URL||'http://127.0.0.1:13008',screenshot:'only-on-failure'}})
