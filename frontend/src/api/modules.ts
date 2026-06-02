import dayjs from 'dayjs'
import http from './http'
import type {
  Account,
  ApiResp,
  AuthTokenPayload,
  Budget,
  BudgetProgress,
  Category,
  CategoryBreakdown,
  NotificationMessage,
  Overview,
  PageResp,
  Transaction,
  TrendPoint,
  UserProfile,
} from '../types'

export async function register(payload: { login: string; password: string; displayName: string }) {
  await http.post<ApiResp<null>>('/api/auth/register', payload)
}

export async function login(payload: { login: string; password: string }) {
  const { data } = await http.post<ApiResp<AuthTokenPayload>>('/api/auth/login', payload)
  return data.data
}

export async function refreshAccessToken(refreshToken: string) {
  const { data } = await http.post<ApiResp<AuthTokenPayload>>(
    '/api/auth/refresh',
    { refreshToken },
    { headers: { 'X-Skip-Auth': '1' } },
  )
  return data.data
}

export async function logout() {
  await http.post<ApiResp<null>>('/api/auth/logout')
}

export async function getMyProfile() {
  const { data } = await http.get<ApiResp<UserProfile>>('/api/auth/me')
  return data.data
}

export async function updateMyProfile(payload: {
  displayName: string
  email?: string
  timezone?: string
  reportEnabled?: boolean
  reportFrequency?: string
  reportSendTime?: string
}) {
  const { data } = await http.put<ApiResp<UserProfile>>('/api/auth/me', payload)
  return data.data
}

export async function getAccounts() {
  const { data } = await http.get<ApiResp<Account[]>>('/api/accounts')
  return data.data
}

export async function createAccount(payload: Pick<Account, 'name' | 'type' | 'initialBalance'>) {
  const { data } = await http.post<ApiResp<Account>>('/api/accounts', payload)
  return data.data
}

export async function updateAccount(id: number, payload: Pick<Account, 'name' | 'type' | 'initialBalance'>) {
  const { data } = await http.put<ApiResp<Account>>(`/api/accounts/${id}`, payload)
  return data.data
}

export async function deleteAccount(id: number) {
  await http.delete<ApiResp<null>>(`/api/accounts/${id}`)
}

export async function getCategories() {
  const { data } = await http.get<ApiResp<Category[]>>('/api/categories')
  return data.data
}

export async function createCategory(payload: Pick<Category, 'name' | 'type'>) {
  const { data } = await http.post<ApiResp<Category>>('/api/categories', payload)
  return data.data
}

export async function updateCategory(id: number, payload: Pick<Category, 'name' | 'type'>) {
  const { data } = await http.put<ApiResp<Category>>(`/api/categories/${id}`, payload)
  return data.data
}

export async function deleteCategory(id: number) {
  await http.delete<ApiResp<null>>(`/api/categories/${id}`)
}

export async function getTransactions(params: {
  page: number
  size: number
  from?: string
  to?: string
  accountId?: number
  categoryId?: number
  type?: string
}) {
  const { data } = await http.get<ApiResp<PageResp<Transaction>>>('/api/transactions', { params })
  return data.data
}

export async function createTransaction(payload: Omit<Transaction, 'id'>) {
  const { data } = await http.post<ApiResp<Transaction>>('/api/transactions', payload)
  return data.data
}

export async function updateTransaction(id: number, payload: Omit<Transaction, 'id'>) {
  const { data } = await http.put<ApiResp<Transaction>>(`/api/transactions/${id}`, payload)
  return data.data
}

export async function deleteTransaction(id: number) {
  await http.delete<ApiResp<null>>(`/api/transactions/${id}`)
}

export async function saveBudget(month: string, items: { categoryId?: number; amount: number }[]) {
  const { data } = await http.post<ApiResp<Budget[]>>('/api/budgets/monthly', { month, items })
  return data.data
}

export async function getBudget(month: string) {
  const { data } = await http.get<ApiResp<Budget[]>>('/api/budgets/monthly', { params: { month } })
  return data.data
}

export async function getBudgetProgress(month: string) {
  const { data } = await http.get<ApiResp<BudgetProgress[]>>('/api/budgets/progress', { params: { month } })
  return data.data
}

export async function getOverview(month: string) {
  const { data } = await http.get<ApiResp<Overview>>('/api/stats/overview', { params: { month } })
  return data.data
}

export async function getTrend(from: string, to: string) {
  const { data } = await http.get<ApiResp<TrendPoint[]>>('/api/stats/trend', { params: { from, to } })
  return data.data
}

export async function getCategoryBreakdown(month: string, type = 'expense') {
  const { data } = await http.get<ApiResp<CategoryBreakdown[]>>('/api/stats/category-breakdown', { params: { month, type } })
  return data.data
}

export async function exportCsv(from: string, to: string) {
  const { data } = await http.get('/api/export/csv', {
    params: { from, to },
    responseType: 'blob',
  })
  const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' })
  const downloadUrl = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.setAttribute('download', 'transactions.csv')
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(downloadUrl)
}

export async function importCsv(file: File) {
  const formData = new FormData()
  formData.append('file', file)
  await http.post('/api/import/csv', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
}

export async function getMessages(page = 1, size = 20) {
  const { data } = await http.get<ApiResp<NotificationMessage[]>>('/api/messages', { params: { page, size } })
  return data.data
}

export async function getUnreadCount() {
  const { data } = await http.get<ApiResp<{ unreadCount: number }>>('/api/messages/unread-count')
  return data.data.unreadCount
}

export async function markMessageRead(id: number) {
  await http.patch<ApiResp<null>>(`/api/messages/${id}/read`)
}

export async function markAllMessagesRead() {
  await http.patch<ApiResp<null>>('/api/messages/read-all')
}

export async function sendTestEmail() {
  const { data } = await http.post<ApiResp<{ success: boolean }>>('/api/reports/test-email')
  return data.data
}

export async function sendDailyReportNow() {
  const { data } = await http.post<ApiResp<{ success: boolean; reportDate: string }>>('/api/reports/daily/send-now')
  return data.data
}

export const defaultMonth = () => dayjs().format('YYYY-MM')
