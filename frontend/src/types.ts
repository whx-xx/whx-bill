export type ApiResp<T> = {
  code: number
  message: string
  data: T
}

export type UserProfile = {
  id: number
  login: string
  displayName: string
  email?: string
  timezone?: string
  reportEnabled: boolean
  reportFrequency: string
  reportSendTime: string
}

export type AuthTokenPayload = {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: UserProfile
}

export type Account = {
  id: number
  name: string
  type: string
  initialBalance: number
}

export type Category = {
  id: number
  name: string
  type: 'income' | 'expense'
  isSystem: boolean
}

export type Transaction = {
  id: number
  accountId: number
  categoryId?: number
  type: 'income' | 'expense' | 'transfer'
  amount: number
  occurTime: string
  note?: string
  tags?: string
  transferTargetAccountId?: number
}

export type PageResp<T> = {
  page: number
  size: number
  total: number
  records: T[]
}

export type Budget = {
  id: number
  month: string
  categoryId?: number
  amount: number
}

export type BudgetProgress = {
  categoryId?: number
  categoryName: string
  budgetAmount: number
  spentAmount: number
  remainAmount: number
}

export type Overview = {
  month: string
  incomeTotal: number
  expenseTotal: number
  balance: number
}

export type TrendPoint = {
  date: string
  income: number
  expense: number
}

export type CategoryBreakdown = {
  categoryId: number
  categoryName: string
  amount: number
}

export type NotificationMessage = {
  id: number
  type: string
  title: string
  content: string
  status: string
  metadata: Record<string, unknown>
  createdAt: string
  readAt?: string
}
