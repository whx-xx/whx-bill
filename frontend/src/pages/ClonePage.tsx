import {
  AlertOutlined,
  BankOutlined,
  CheckSquareFilled,
  CloseOutlined,
  CreditCardOutlined,
  CloudSyncOutlined,
  DownloadOutlined,
  DownOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExportOutlined,
  FileTextOutlined,
  FormOutlined,
  ImportOutlined,
  LeftOutlined,
  LineChartOutlined,
  PlusOutlined,
  RightOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
  StarOutlined,
  SwapOutlined,
  TagsOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Checkbox,
  DatePicker,
  Drawer,
  Input,
  InputNumber,
  Modal,
  Popover,
  Segmented,
  Spin,
  Switch,
  message,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs, { type Dayjs } from 'dayjs'
import ReactECharts from 'echarts-for-react'
import { type CSSProperties, type ChangeEvent, type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  createAccount,
  createCategory,
  createTransaction,
  deleteTransaction,
  getAccounts,
  getCategories,
  getMessages,
  getMyProfile,
  getTransactions,
  getUnreadCount,
  logout,
  markAllMessagesRead,
  markMessageRead,
  sendDailyReportNow,
  sendTestEmail,
  updateMyProfile,
  updateTransaction,
} from '../api/modules'
import type { Account, Category, NotificationMessage, Transaction, UserProfile } from '../types'
import { useAuthStore } from '../store/auth'
import { readErrorMessage } from '../utils/errors'
import './clone.css'

const { RangePicker } = DatePicker

type Mode = 'home' | 'stats' | 'search' | 'import'
type FlowType = 'expense' | 'income' | 'transfer'
type StatsTab = 'month' | 'year' | 'custom'
type AssetTab = 'fund' | 'reimburse' | 'debt' | 'finance'
type ResizeHandle = 'left' | 'middle' | 'right'
type PanelWidths = { left: number; list: number; entry: number }
type StatsCategoryPanelState = {
  kind: 'expense' | 'income'
  categoryId: number
  categoryIds: number[]
  categoryName: string
}

type StatsCategoryView = {
  expenseSecondary: boolean
  incomeSecondary: boolean
}

type RefundMeta = {
  sourceTransactionId?: number
  refundedAmount: number
}

type SearchFilters = {
  startDate: Dayjs | null
  endDate: Dayjs | null
  minAmount: number | null
  maxAmount: number | null
  noteKeywords: string
  selectedBooks: string[]
  selectedAccounts: string[]
  selectedReimburse: string[]
  selectedCategories: string[]
  selectedTags: string[]
  selectedOthers: string[]
}

const defaultSearchFilters = (): SearchFilters => ({
  startDate: null,
  endDate: null,
  minAmount: null,
  maxAmount: null,
  noteKeywords: '',
  selectedBooks: [],
  selectedAccounts: [],
  selectedReimburse: [],
  selectedCategories: [],
  selectedTags: [],
  selectedOthers: [],
})

type ExpenseCategoryGroup = {
  name: string
  children: string[]
}

type ExpenseSecondaryOption = {
  id: number
  name: string
}

type CategoryGridRow = Category[]

const calcKeypad = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '*', '00', '0', '.', '/']
const expenseCategoryDisplayOrder = ['健康医疗', '送礼人情', '文化教育', '居家生活', '休闲娱乐', '出行交通', '食品餐饮', '购物消费', '其他']
const incomeCategoryDisplayOrder = ['报销', '补贴', '二手闲置', '工资', '兼职外快', '奖金', '借入', '礼金人情', '理财盈利', '中奖', '其他']
const expenseCategoryGroups: ExpenseCategoryGroup[] = [
  { name: '健康医疗', children: ['其他', '买药', '医院', '滋补保健'] },
  { name: '送礼人情', children: ['其他', '打赏', '红包', '借出', '礼物', '孝敬长辈'] },
  { name: '文化教育', children: ['其他', '培训考试', '书报杂志', '学费'] },
  { name: '居家生活', children: ['其他', '家政清洁', '车位费', '房租还贷', '物业费', '燃气费', '水费', '电费', '话费宽带'] },
  { name: '休闲娱乐', children: ['其他', '演出', '酒吧', '棋牌桌游', '足浴按摩', '运动健身', '电影唱歌', '旅游度假'] },
  { name: '出行交通', children: ['其他', '保养修车', '飞机', '火车', '加油', '停车费', '公共交通', '打车'] },
  { name: '食品餐饮', children: ['其他', '粮油调味', '请客吃饭', '生鲜食品', '休闲零食', '饮料酒水', '晚餐', '午餐', '早餐'] },
  { name: '购物消费', children: ['其他', '装修装饰', '办公用品', '宠物用品', '服饰运动', '母婴玩具', '配饰腕表', '生活电器', '虚拟充值', '手机数码', '个护美妆', '日常家居'] },
  { name: '其他', children: ['其他', '慈善捐助', '理财支出', '罚款赔偿'] },
]
const priorityMap: Record<AssetTab, string[]> = {
  fund: ['wechat', 'alipay', 'bank_card', 'cash'],
  reimburse: ['reimburse'],
  debt: ['credit_card', 'loan', 'debt'],
  finance: ['fund', 'finance', 'invest'],
}
const panelWidthDefaults: Record<'home' | 'stats' | 'search', PanelWidths> = {
  home: { left: 340, list: 500, entry: 330 },
  stats: { left: 462, list: 438, entry: 340 },
  search: { left: 462, list: 438, entry: 340 },
}
const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function chunkCategories(items: Category[], size: number) {
  const rows: CategoryGridRow[] = []
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size))
  }
  return rows
}

function resolveExpensePrimaryName(categoryName?: string) {
  if (!categoryName) return undefined
  const exactPrimary = expenseCategoryGroups.find((group) => group.name === categoryName)
  if (exactPrimary) return exactPrimary.name
  return expenseCategoryGroups.find((group) => group.children.includes(categoryName))?.name
}

function AssetOptionIcon({ iconKey }: { iconKey: string }) {
  const svgProps = { viewBox: '0 0 48 48', className: 'asset-svg-icon', 'aria-hidden': true as const }
  switch (iconKey) {
    case 'cash':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="21" fill="#FFB320" />
          <circle cx="24" cy="24" r="17" fill="none" stroke="#FFE8A6" strokeWidth="2.5" />
          <path d="M24 13v22M18 18h9a4 4 0 010 8h-6a4 4 0 000 8h9" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'wechat':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="21" fill="#11C300" />
          <path d="M17 18c0-4 4.2-7 9.2-7 5.6 0 10.3 3.5 10.3 8.4 0 4.8-4.7 8.7-10.3 8.7-.9 0-1.8-.1-2.6-.3l-5 2 1.4-4A8.11 8.11 0 0117 18z" fill="#fff" />
          <circle cx="22.5" cy="18.7" r="1.25" fill="#11C300" />
          <circle cx="29" cy="18.7" r="1.25" fill="#11C300" />
        </svg>
      )
    case 'alipay':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="21" fill="#1EA8FF" />
          <path d="M17 16h14M25 13v20M16 22h16M17 33c3.7-1.4 7.2-4.2 11-8.1 1.8 1.1 3.4 2 5.4 2.7" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'bank':
      return (
        <svg {...svgProps}>
          <rect x="6" y="10" width="36" height="28" rx="6" fill="#FFC12C" />
          <rect x="6" y="15" width="36" height="5" fill="#FFF2BF" />
          <path d="M31 28h7l-3 5h-7z" fill="#fff" />
        </svg>
      )
    case 'credit':
      return (
        <svg {...svgProps}>
          <rect x="6" y="10" width="36" height="28" rx="6" fill="#BDC4D4" />
          <rect x="6" y="15" width="36" height="5" fill="#E6EAF2" />
          <rect x="10" y="25" width="9" height="2.8" rx="1.4" fill="#fff" opacity=".95" />
          <rect x="10" y="30" width="6" height="2.8" rx="1.4" fill="#fff" opacity=".75" />
          <circle cx="34" cy="31" r="3.5" fill="#FFB320" />
          <circle cx="38" cy="31" r="3.5" fill="#FF6670" opacity=".9" />
        </svg>
      )
    case 'member':
      return (
        <svg {...svgProps}>
          <rect x="6" y="10" width="36" height="28" rx="6" fill="#FFB320" />
          <path d="M10 19h10M10 25h7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M28 19l7 7 7-7" transform="translate(-3 0)" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'meal':
      return (
        <svg {...svgProps}>
          <rect x="6" y="10" width="36" height="28" rx="6" fill="#FF9724" />
          <path d="M15 17v12M12.5 17v5M17.5 17v5M28 17v12M31.5 17v12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )
    case 'bus':
      return (
        <svg {...svgProps}>
          <rect x="7" y="11" width="34" height="24" rx="6" fill="#7CCB5D" />
          <path d="M13 18h13M31 18h4M13 23h8M16 35l-2 4M34 35l2 4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="28" y="19" width="8" height="10" rx="1.5" fill="#EAF6FF" />
          <circle cx="17" cy="32" r="2" fill="#fff" />
          <circle cx="31" cy="32" r="2" fill="#fff" />
        </svg>
      )
    case 'huabei':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="21" fill="#2E7BFF" />
          <path d="M15 24c0-6 4.5-10.5 10.5-10.5 2.4 0 4.7.8 6.4 2.1-2.4 2.7-5.9 4.6-10.4 5.6l3.6 2.6c-1.5 4.3-4.8 7.3-9.7 8.9A13.9 13.9 0 0115 24z" fill="#fff" />
        </svg>
      )
    case 'baitiao':
      return (
        <svg {...svgProps}>
          <rect x="8" y="8" width="32" height="32" rx="6" fill="#F0585A" />
          <path d="M17 16h14v16H17z" fill="#fff" opacity=".16" />
          <path d="M18 18h12v12H18z" fill="none" stroke="#fff" strokeWidth="2.6" />
          <path d="M19 24h10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M23 20v8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )
    case 'qq':
      return (
        <svg {...svgProps}>
          <ellipse cx="24" cy="21" rx="10" ry="12" fill="#111" />
          <ellipse cx="24" cy="30" rx="7" ry="8" fill="#fff" />
          <ellipse cx="20.5" cy="19" rx="1.4" ry="1.7" fill="#fff" />
          <ellipse cx="27.5" cy="19" rx="1.4" ry="1.7" fill="#fff" />
          <path d="M21 23h6l-3 3z" fill="#FFB320" />
          <path d="M16 31c2.6-2.8 13.4-2.8 16 0" stroke="#FF5C69" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
    case 'stock':
      return (
        <svg {...svgProps}>
          <path d="M14 9v30M34 9v30" stroke="#4CB59D" strokeWidth="3" strokeLinecap="round" />
          <rect x="10" y="16" width="8" height="13" fill="#515A66" />
          <rect x="30" y="12" width="8" height="20" fill="#515A66" />
        </svg>
      )
    case 'fund':
      return (
        <svg {...svgProps}>
          <rect x="9" y="9" width="30" height="30" fill="none" stroke="#4D555F" strokeWidth="3" />
          <path d="M16 31l16-16" stroke="#55B48A" strokeWidth="3" strokeLinecap="round" />
          <path d="M26 15h8v8" fill="none" stroke="#55B48A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'finance':
      return (
        <svg {...svgProps}>
          <path d="M15 16h18l-3 5v8a9 9 0 11-12 0v-8z" fill="none" stroke="#444" strokeWidth="3" strokeLinejoin="round" />
          <path d="M24 20v12M20 23h7" stroke="#55B48A" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
    case 'deposit':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="20" fill="#5C8EF0" />
          <path d="M24 13v22M18 18h8a4 4 0 010 8h-4a4 4 0 000 8h8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'asset':
      return (
        <svg {...svgProps}>
          <rect x="14" y="12" width="20" height="24" rx="4" fill="none" stroke="#111" strokeWidth="3" />
          <path d="M20 24h8" stroke="#111" strokeWidth="3" strokeLinecap="round" />
          <circle cx="24" cy="24" r="3" fill="none" stroke="#111" strokeWidth="3" />
        </svg>
      )
    case 'house':
      return (
        <svg {...svgProps}>
          <path d="M10 23l14-11 14 11v15H10z" fill="#F75F63" />
          <path d="M18 38V27h12v11" fill="#fff" opacity=".92" />
        </svg>
      )
    case 'car':
      return (
        <svg {...svgProps}>
          <path d="M14 18h20l5 8v8H9v-8z" fill="#5CB4FF" />
          <path d="M18 18l3-5h10l3 5" fill="#5CB4FF" />
          <circle cx="16" cy="34" r="3" fill="#fff" />
          <circle cx="32" cy="34" r="3" fill="#fff" />
        </svg>
      )
    case 'insurance':
      return (
        <svg {...svgProps}>
          <path d="M24 8l14 5v10c0 8.5-5.2 14.2-14 17-8.8-2.8-14-8.5-14-17V13z" fill="#2E97DD" />
          <path d="M19 24h10M24 19v10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
    case 'reimburse':
      return (
        <svg {...svgProps}>
          <path d="M12 10h24v28l-5-3-5 3-5-3-5 3z" fill="#2F7EF7" />
          <path d="M24 16v13M19 20h7" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
    case 'pawn':
      return (
        <svg {...svgProps}>
          <path d="M12 10h24v28l-5-3-5 3-5-3-5 3z" fill="#2F7EF7" />
          <path d="M24 16v14M19 20h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
    case 'crypto':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="20" fill="#D774EA" />
          <path d="M20 15v18M28 15v18M20 18h7a4 4 0 010 8h-7m0 0h8a4 4 0 010 8h-8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'book':
      return (
        <svg {...svgProps}>
          <rect x="10" y="13" width="28" height="22" rx="4" fill="none" stroke="#111" strokeWidth="3" />
          <path d="M19 13v22M23 24h10" stroke="#111" strokeWidth="3" strokeLinecap="round" />
          <path d="M28 18v12" stroke="#FFB320" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      )
    case 'other':
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="21" fill="#55BCA0" />
          <path d="M24 13l3.2 6.5 7.1 1-5.1 5 1.2 7.2L24 29.3l-6.4 3.4 1.2-7.2-5.1-5 7.1-1z" fill="#fff" />
        </svg>
      )
    case 'loanOut':
      return (
        <svg {...svgProps}>
          <circle cx="18" cy="24" r="13" fill="#FFB320" />
          <path d="M18 16v16M13.5 20h6.5a3 3 0 010 6h-3a3 3 0 000 6H24" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="34" cy="30" r="8" fill="#FF6670" />
          <path d="M37 30h-6M33 26l-4 4 4 4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'loanIn':
      return (
        <svg {...svgProps}>
          <circle cx="18" cy="24" r="13" fill="#FFB320" />
          <path d="M18 16v16M13.5 20h6.5a3 3 0 010 6h-3a3 3 0 000 6H24" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="34" cy="30" r="8" fill="#FF6670" />
          <path d="M31 30h6M35 26l4 4-4 4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    default:
      return (
        <svg {...svgProps}>
          <circle cx="24" cy="24" r="20" fill="#D8E1EA" />
          <path d="M17 24h14M24 17v14" stroke="#6F7E90" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )
  }
}

type SmartHint = {
  category?: string
  amount?: string
  account?: string
  time?: string
  book?: string
}

type SmartEntryDraft = {
  flowType?: FlowType
  categoryId?: number
  categoryName?: string
  amountExpr?: string
  accountId?: number
  accountName?: string
  occurTime?: string
  timeLabel?: string
  bookName?: string
}

type EntryFieldPicker = 'category' | 'amount' | 'account' | 'time' | 'book' | 'reimburse' | null
type ImportPreviewItem = {
  id: number
  date: string
  time: string
  occurTime: string
  type: FlowType
  amount: number
  category: string
  subCategory: string
  account: string
  book: string
  note: string
  tags: string
  rawSummary: string
  accountType?: string
}

type XlsxLike = {
  read: (data: ArrayBuffer, options?: Record<string, unknown>) => { SheetNames: string[]; Sheets: Record<string, unknown> }
  utils: {
    sheet_to_json: (sheet: unknown, options?: Record<string, unknown>) => Array<Record<string, unknown>>
    aoa_to_sheet: (rows: unknown[][]) => unknown
    json_to_sheet: (rows: Record<string, unknown>[], options?: Record<string, unknown>) => unknown
    book_new: () => unknown
    book_append_sheet: (workbook: unknown, worksheet: unknown, name: string) => void
  }
  writeFile: (workbook: unknown, filename: string) => void
}

declare global {
  interface Window {
    XLSX?: XlsxLike
  }
}

let sheetJsLoader: Promise<XlsxLike> | null = null

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[data-sheetjs="${src}"]`) as HTMLScriptElement | null
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve()
        return
      }
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error(`load script failed: ${src}`)), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.dataset.sheetjs = src
    script.addEventListener('load', () => {
      script.dataset.loaded = '1'
      resolve()
    })
    script.addEventListener('error', () => reject(new Error(`load script failed: ${src}`)))
    document.body.appendChild(script)
  })
}

async function ensureSheetJs() {
  if (window.XLSX) return window.XLSX
  if (!sheetJsLoader) {
    sheetJsLoader = (async () => {
      const urls = [
        'https://cdn.yimubill.com/assets/xlsx.full.min.js',
        'https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js',
        'https://unpkg.com/xlsx/dist/xlsx.full.min.js',
      ]
      for (const url of urls) {
        try {
          await loadScript(url)
          if (window.XLSX) return window.XLSX
        } catch {
          // try next cdn
        }
      }
      throw new Error('Excel 解析库加载失败')
    })()
  }
  return sheetJsLoader
}

function normalizeCell(value: unknown) {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function pickCell(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) {
      const value = normalizeCell(row[key])
      if (value) return value
    }
  }
  return ''
}

function parseAmount(text: string) {
  const num = Number(text.replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(num)) return 0
  return num
}

function parseFlowType(typeText: string, amount: number): FlowType {
  const text = typeText.toLowerCase()
  if (text.includes('转')) return 'transfer'
  if (text.includes('income') || text.includes('收') || text.includes('入')) return 'income'
  if (text.includes('expense') || text.includes('支') || text.includes('出')) return 'expense'
  return amount < 0 ? 'expense' : 'income'
}

function parseOccurTime(dateText: string, timeText: string) {
  const date = dateText || dayjs().format('YYYY-MM-DD')
  const time = timeText || '00:00:00'
  const iso = dayjs(`${date} ${time}`)
  if (iso.isValid()) return iso.format('YYYY-MM-DDTHH:mm:ss')
  const fallback = dayjs(date)
  if (fallback.isValid()) return fallback.format('YYYY-MM-DDT00:00:00')
  return dayjs().format('YYYY-MM-DDTHH:mm:ss')
}

function normalizeHeaderText(value: unknown) {
  return normalizeCell(value)
    .replace(/[（(].*?[）)]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

function rowsToObjects(rows: unknown[][], headerIndex: number) {
  const header = (rows[headerIndex] ?? []).map((cell) => normalizeCell(cell) || `字段${Math.random()}`)
  const result: Array<Record<string, unknown>> = []
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row.some((cell) => normalizeCell(cell))) continue
    const item: Record<string, unknown> = {}
    header.forEach((key, index) => {
      item[key] = row[index]
    })
    result.push(item)
  }
  return result
}

function inferAccountType(name: string) {
  const text = name.replace(/\s+/g, '').toLowerCase()
  if (!text) return 'cash'
  if (text.includes('微信') || text.includes('零钱') || text.includes('零钱通')) return 'wechat'
  if (text.includes('支付宝') || text.includes('余额宝') || text.includes('花呗')) return text.includes('花呗') ? 'credit_card' : 'alipay'
  if (text.includes('白条') || text.includes('信用卡')) return 'credit_card'
  if (text.includes('银行卡') || text.includes('储蓄卡') || text.includes('银行')) return 'bank_card'
  if (text.includes('现金')) return 'cash'
  return 'cash'
}

function formatAccountTypeLabel(type?: string) {
  switch (type) {
    case 'wechat':
      return '资产-微信账户'
    case 'alipay':
      return '资产-支付宝'
    case 'credit_card':
      return '资产-信用卡'
    case 'bank_card':
      return '资产-银行卡'
    case 'cash':
    default:
      return '资产-资金账户'
  }
}

function normalizeImportAccountName(name: string) {
  const text = normalizeCell(name)
  if (!text || text === '/') return ''
  if (text === '零钱通') return '微信零钱通'
  if (text === '零钱') return '微信零钱'
  return text
}

function inferWechatCategory(flow: FlowType, tradeType: string, product: string, counterparty: string) {
  const source = `${tradeType} ${product} ${counterparty}`
  if (/转账|红包/.test(source)) return flow === 'income' ? '礼金人情' : '送礼人情'
  if (/退款/.test(source)) return flow === 'income' ? '其他' : '购物消费'
  if (/餐|饭|美团|外卖|奶茶|便利|超市|咖啡|烧烤|汉堡|炸鸡|面|粉/.test(source)) return '食品餐饮'
  if (/出行|地铁|公交|滴滴|打车|火车|高铁/.test(source)) return '出行交通'
  return '其他'
}

function parseWechatWorkbookRows(rows: unknown[][]) {
  const headerIndex = rows.findIndex((row) => {
    const headers = row.map((cell) => normalizeCell(cell))
    return headers.includes('交易时间') && headers.includes('收/支') && headers.includes('金额(元)')
  })
  if (headerIndex < 0) return null

  const previewItems: ImportPreviewItem[] = []
  let skipped = 0
  const dataRows = rowsToObjects(rows, headerIndex)
  for (const row of dataRows) {
    const occurText = pickCell(row, ['交易时间'])
    const directionText = pickCell(row, ['收/支'])
    const amountText = pickCell(row, ['金额(元)', '金额'])
    if (!occurText || !amountText || !directionText) {
      skipped += 1
      continue
    }
    const amountRaw = parseAmount(amountText)
    if (!amountRaw) {
      skipped += 1
      continue
    }
    const tradeType = pickCell(row, ['交易类型'])
    const product = pickCell(row, ['商品'])
    const counterparty = pickCell(row, ['交易对方'])
    const account = normalizeImportAccountName(pickCell(row, ['支付方式']))
    const flow: FlowType =
      directionText.includes('收入') || directionText.includes('收') ? 'income' : directionText.includes('支出') || directionText.includes('支') ? 'expense' : parseFlowType(tradeType, amountRaw)
    const category = inferWechatCategory(flow, tradeType, product, counterparty)
    const subCategory = product && product !== '/' ? product : tradeType
    const noteParts = [counterparty, product !== '/' ? product : '', pickCell(row, ['备注']) !== '/' ? pickCell(row, ['备注']) : ''].filter(Boolean)
    const occurTime = dayjs(occurText).isValid() ? dayjs(occurText).format('YYYY-MM-DDTHH:mm:ss') : parseOccurTime(occurText, '')
    const date = dayjs(occurTime).format('YYYY-MM-DD')
    const time = dayjs(occurTime).format('HH:mm')
    previewItems.push({
      id: previewItems.length + 1,
      date,
      time,
      occurTime,
      type: flow,
      amount: Math.abs(amountRaw),
      category,
      subCategory,
      account,
      accountType: account ? inferAccountType(account) : undefined,
      book: '日常账本',
      note: noteParts.join(' - '),
      tags: '',
      rawSummary: `${date} ${time} · ${flow === 'income' ? '收入' : '支出'} · ${Math.abs(amountRaw).toFixed(2)} · ${category} · ${account || '默认账户'}`.replace(/\s+/g, ' '),
    })
  }
  return { previewItems, skipped, formatLabel: '微信支付账单' as const }
}

function parseStructuredWorkbookRows(rows: unknown[][]) {
  const headerIndex = rows.findIndex((row) => {
    const headers = row.map((cell) => normalizeHeaderText(cell))
    return (
      headers.some((cell) => ['日期', '记账日期', '交易日期'].includes(cell)) &&
      headers.some((cell) => ['金额', '收支金额', 'amount', 'money'].includes(cell)) &&
      headers.some((cell) => ['收支类型', '收支', '类型', '账单类型', 'type'].includes(cell))
    )
  })
  if (headerIndex < 0) return null

  const previewItems: ImportPreviewItem[] = []
  let skipped = 0
  for (const row of rowsToObjects(rows, headerIndex)) {
    const typeText = pickCell(row, ['收支类型', '收支', '类型', '账单类型', '类型(收支)', 'Type'])
    const subCategoryText = pickCell(row, ['子分类', '二级分类', '二级类目', '二级分类名称'])
    const mainCategoryText = pickCell(row, ['分类', '分类名称', '一级分类', '一级类目', '类目'])
    const categoryText = subCategoryText || mainCategoryText
    const amountText = pickCell(row, ['金额', '收支金额', '金额(元)', '金额（元）', 'money', 'amount'])
    const accountText = normalizeImportAccountName(pickCell(row, ['账户', '账户名称', '资金账户', '账户名', '支付方式']))
    const noteText = pickCell(row, ['备注', '说明', '摘要'])
    const tagsText = pickCell(row, ['标签', 'tag', 'tags'])
    const dateText = pickCell(row, ['日期', '记账日期', '交易日期'])
    const timeText = pickCell(row, ['时间', '记账时间', '交易时间'])

    const amountRaw = parseAmount(amountText)
    if (!amountRaw) {
      skipped += 1
      continue
    }
    const type = parseFlowType(typeText, amountRaw)
    const occurTime = parseOccurTime(dateText, timeText)
    const date = dayjs(occurTime).format('YYYY-MM-DD')
    const time = dayjs(occurTime).format('HH:mm')
    const summary = `${date} ${time} · ${type === 'income' ? '收入' : type === 'expense' ? '支出' : '转账'} · ${amountRaw.toFixed(2)} · ${mainCategoryText || '-'} · ${subCategoryText || '-'} · ${accountText || '默认账户'} · ${noteText || '-'}`.replace(/\s+/g, ' ')
    previewItems.push({
      id: previewItems.length + 1,
      date,
      time,
      occurTime,
      type,
      amount: Math.abs(amountRaw),
      category: mainCategoryText || '',
      subCategory: subCategoryText || categoryText || '',
      account: accountText || '',
      accountType: accountText ? inferAccountType(accountText) : undefined,
      book: pickCell(row, ['账本', '所属账本', '账本名称']) || '日常账本',
      note: noteText,
      tags: tagsText,
      rawSummary: summary,
    })
  }
  return { previewItems, skipped, formatLabel: '通用账单表格' as const }
}

export function ClonePage() {
  const [mode, setMode] = useState<Mode>('home')
  const [homeAnchor, setHomeAnchor] = useState(dayjs())
  const month = homeAnchor.format('YYYY-MM')
  const [flowType, setFlowType] = useState<FlowType>('expense')
  const [amountExpr, setAmountExpr] = useState('')
  const [transferFeeExpr, setTransferFeeExpr] = useState('')
  const [note, setNote] = useState('')
  const [selectedEntryAccountId, setSelectedEntryAccountId] = useState<number>()
  const [entryOccurTime, setEntryOccurTime] = useState(() => dayjs().format('YYYY-MM-DDTHH:mm:ss'))
  const [books, setBooks] = useState<string[]>(['日常账本'])
  const [entryBookName, setEntryBookName] = useState('日常账本')
  const [selectedStatsBooks, setSelectedStatsBooks] = useState<string[]>(['日常账本'])
  const [entryReimburseMode, setEntryReimburseMode] = useState<'normal' | 'reimburse'>('normal')
  const [entryFieldPicker, setEntryFieldPicker] = useState<EntryFieldPicker>(null)
  const [entryAmountDraft, setEntryAmountDraft] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<number>()
  const [selectedTransactionId, setSelectedTransactionId] = useState<number>()
  const [excludeFromStats, setExcludeFromStats] = useState(false)
  const [excludeFromBudget, setExcludeFromBudget] = useState(false)
  const [syncBannerVisible, setSyncBannerVisible] = useState(false)
  const [leftPanelWidth, setLeftPanelWidth] = useState(panelWidthDefaults.home.left)
  const [listPanelWidth, setListPanelWidth] = useState(panelWidthDefaults.home.list)
  const [entryPanelWidth, setEntryPanelWidth] = useState(panelWidthDefaults.home.entry)
  const [searchFilters, setSearchFilters] = useState<SearchFilters>(() => defaultSearchFilters())
  const [selectedAssetAccountId, setSelectedAssetAccountId] = useState<number>()
  const [transferOutAccountId, setTransferOutAccountId] = useState<number>()
  const [transferInAccountId, setTransferInAccountId] = useState<number>()
  const [panelView, setPanelView] = useState<'book' | 'asset'>('book')
  const [assetDetailMode, setAssetDetailMode] = useState<'normal' | 'reconcile'>('normal')
  const [isResizing, setIsResizing] = useState(false)
  const [activeResizeHandle, setActiveResizeHandle] = useState<ResizeHandle | null>(null)

  const [statsTab, setStatsTab] = useState<StatsTab>('month')
  const [statsAnchor, setStatsAnchor] = useState<Dayjs>(dayjs())
  const [customRange, setCustomRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf('month'),
    dayjs().endOf('month'),
  ])
  const [showStatsMore, setShowStatsMore] = useState(false)
  const [statsCategoryPanel, setStatsCategoryPanel] = useState<StatsCategoryPanelState | null>(null)
  const [statsDetailRecordId, setStatsDetailRecordId] = useState<number>()
  const [statsCategoryView, setStatsCategoryView] = useState<StatsCategoryView>({
    expenseSecondary: false,
    incomeSecondary: false,
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsDraft, setSettingsDraft] = useState<UserProfile>({
    id: 0,
    login: '',
    displayName: '',
    email: '',
    timezone: 'Asia/Shanghai',
    reportEnabled: false,
    reportFrequency: 'DAILY',
    reportSendTime: '08:00',
  })
  const [messageFilter, setMessageFilter] = useState<'all' | 'unread'>('all')
  const [selectedExpensePrimary, setSelectedExpensePrimary] = useState<string>()
  const [importingBill, setImportingBill] = useState(false)
  const [exportingBill, setExportingBill] = useState(false)
  const [committingImport, setCommittingImport] = useState(false)
  const [importConfirmOpen, setImportConfirmOpen] = useState(false)
  const [importPreviewFileName, setImportPreviewFileName] = useState('')
  const [importFormatLabel, setImportFormatLabel] = useState('')
  const [importPreviewItems, setImportPreviewItems] = useState<ImportPreviewItem[]>([])
  const [selectedImportIds, setSelectedImportIds] = useState<number[]>([])
  const [activeImportId, setActiveImportId] = useState<number>()
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const clearAuth = useAuthStore((s) => s.clear)
  const authUser = useAuthStore((s) => s.user)
  const setAuthProfile = useAuthStore((s) => s.setProfile)
  const queryClient = useQueryClient()
  const resizeStartRef = useRef<{ x: number; left: number; list: number; entry: number; handle: ResizeHandle } | null>(
    null,
  )

  const monthStart = dayjs(`${month}-01`).startOf('month').format('YYYY-MM-DDTHH:mm:ss')
  const monthEnd = dayjs(`${month}-01`).endOf('month').format('YYYY-MM-DDTHH:mm:ss')

  const statsRange = useMemo(() => {
    if (statsTab === 'year') {
      return {
        from: statsAnchor.startOf('year'),
        to: statsAnchor.endOf('year'),
      }
    }
    if (statsTab === 'custom') {
      return {
        from: customRange[0].startOf('day'),
        to: customRange[1].endOf('day'),
      }
    }
    return {
      from: statsAnchor.startOf('month'),
      to: statsAnchor.endOf('month'),
    }
  }, [statsAnchor, statsTab, customRange])

  const statsMonthText =
    statsTab === 'year'
      ? `${statsAnchor.format('YYYY')}年`
      : statsTab === 'month'
        ? `${statsAnchor.format('YYYY年M月')}`
        : `${statsRange.from.format('YYYY-MM-DD')}  →  ${statsRange.to.format('YYYY-MM-DD')}`

  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: getAccounts })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const transactionsQuery = useQuery({
    queryKey: ['transactions-clone', month],
    queryFn: () => getTransactions({ page: 1, size: 300, from: monthStart, to: monthEnd }),
  })
  const statsTransactionsQuery = useQuery({
    queryKey: ['stats-transactions', statsTab, statsRange.from.toISOString(), statsRange.to.toISOString()],
    queryFn: () =>
      getTransactions({
        page: 1,
        size: 5000,
        from: statsRange.from.format('YYYY-MM-DDTHH:mm:ss'),
        to: statsRange.to.format('YYYY-MM-DDTHH:mm:ss'),
    }),
    enabled: mode === 'stats',
  })
  const profileQuery = useQuery({
    queryKey: ['auth-profile'],
    queryFn: getMyProfile,
    enabled: settingsOpen,
  })
  const unreadCountQuery = useQuery({
    queryKey: ['settings-unread-count'],
    queryFn: getUnreadCount,
    enabled: !!authUser,
  })
  const messagesQuery = useQuery({
    queryKey: ['settings-messages'],
    queryFn: () => getMessages(1, 12),
    enabled: settingsOpen,
  })

  const saveMutation = useMutation({
    mutationFn: createTransaction,
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const updateProfileMutation = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (profile) => {
      setAuthProfile(profile)
      setSettingsDraft(profile)
      queryClient.invalidateQueries({ queryKey: ['auth-profile'] })
      message.success('设置已保存')
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const markAllMessagesReadMutation = useMutation({
    mutationFn: markAllMessagesRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
      message.success('消息已全部标记为已读')
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const sendTestEmailMutation = useMutation({
    mutationFn: sendTestEmail,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
      message.success('测试邮件已发送')
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const sendDailyReportNowMutation = useMutation({
    mutationFn: sendDailyReportNow,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
      message.success(`已开始发送 ${result.reportDate} 的日报`)
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  useEffect(() => {
    if (!isResizing) return
    function onMove(event: MouseEvent) {
      if (!resizeStartRef.current) return
      const delta = event.clientX - resizeStartRef.current.x
      if (resizeStartRef.current.handle === 'left') {
        const total = resizeStartRef.current.left + resizeStartRef.current.list
        const nextLeft = Math.min(total - 1, Math.max(1, resizeStartRef.current.left + delta))
        const nextList = total - nextLeft
        setLeftPanelWidth(nextLeft)
        setListPanelWidth(nextList)
      } else if (resizeStartRef.current.handle === 'middle') {
        const nextList = Math.max(1, resizeStartRef.current.list + delta)
        setListPanelWidth(nextList)
      } else {
        const nextEntry = Math.max(1, resizeStartRef.current.entry - delta)
        setEntryPanelWidth(nextEntry)
      }
    }
    function onUp() {
      setIsResizing(false)
      setActiveResizeHandle(null)
      resizeStartRef.current = null
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [isResizing])

  useEffect(() => {
    if (!settingsOpen) return
    if (profileQuery.data) {
      setSettingsDraft(profileQuery.data)
      return
    }
    if (authUser) {
      setSettingsDraft({
        id: authUser.id,
        login: authUser.login,
        displayName: authUser.displayName,
        email: authUser.email ?? '',
        timezone: authUser.timezone ?? 'Asia/Shanghai',
        reportEnabled: authUser.reportEnabled,
        reportFrequency: authUser.reportFrequency || 'DAILY',
        reportSendTime: authUser.reportSendTime || '08:00',
      })
    }
  }, [settingsOpen, profileQuery.data, authUser])

  const categoryMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const c of categoriesQuery.data ?? []) map.set(c.id, c.name)
    return map
  }, [categoriesQuery.data])

  const accountMap = useMemo(() => {
    const map = new Map<number, Account>()
    for (const account of accountsQuery.data ?? []) map.set(account.id, account)
    return map
  }, [accountsQuery.data])

  const allAccounts = accountsQuery.data ?? []

  const categoryKeyMap = useMemo(() => {
    const map = new Map<string, Category>()
    for (const category of categoriesQuery.data ?? []) {
      map.set(`${category.type}:${category.name}`, category)
    }
    return map
  }, [categoriesQuery.data])

  const expensePrimaryCategories = useMemo(() => {
    return expenseCategoryDisplayOrder
      .map((name) => categoryKeyMap.get(`expense:${name}`))
      .filter((item): item is Category => !!item)
  }, [categoryKeyMap])

  const expensePrimaryRows = useMemo(() => chunkCategories(expensePrimaryCategories, 3), [expensePrimaryCategories])

  const incomeDisplayCategories = useMemo(() => {
    return incomeCategoryDisplayOrder
      .map((name) => categoryKeyMap.get(`income:${name}`))
      .filter((item): item is Category => !!item)
  }, [categoryKeyMap])
  const smartEntryDraft = useMemo(
    () => buildSmartEntryDraft(note, categoriesQuery.data ?? [], accountsQuery.data ?? [], entryBookName),
    [note, categoriesQuery.data, accountsQuery.data, entryBookName],
  )
  const hasSmartInput = note.trim().length > 0
  const hasPendingSmartCategory = hasSmartInput && !!smartEntryDraft.categoryName && !smartEntryDraft.categoryId

  const expenseSecondaryCategoryMap = useMemo(() => {
    const map = new Map<string, ExpenseSecondaryOption[]>()
    for (const group of expenseCategoryGroups) {
      const primaryCategory = categoryKeyMap.get(`expense:${group.name}`)
      const items = group.children
        .map((name) => {
          if (name === '其他') {
            return primaryCategory
              ? {
                  id: primaryCategory.id,
                  name: '其他',
                }
              : undefined
          }
          const category = categoryKeyMap.get(`expense:${name}`)
          return category
            ? {
                id: category.id,
                name: category.name,
              }
            : undefined
        })
        .filter((item): item is ExpenseSecondaryOption => !!item)
      map.set(group.name, items)
    }
    return map
  }, [categoryKeyMap])

  const selectedExpenseSecondaryCategories = useMemo(() => {
    if (!selectedExpensePrimary) return []
    return expenseSecondaryCategoryMap.get(selectedExpensePrimary) ?? []
  }, [expenseSecondaryCategoryMap, selectedExpensePrimary])

  const selectedExpensePrimaryRowIndex = useMemo(
    () => expensePrimaryRows.findIndex((row) => row.some((item) => item.name === selectedExpensePrimary)),
    [expensePrimaryRows, selectedExpensePrimary],
  )

  const transferFeeCategory = useMemo(
    () =>
      (categoriesQuery.data ?? []).find(
        (category) =>
          category.type === 'expense' &&
          ['手续费', '服务费', '转账手续费', '其他支出', '其他'].some((keyword) => category.name.includes(keyword)),
      ),
    [categoriesQuery.data],
  )

  useEffect(() => {
    if (flowType !== 'expense') return
    if (!expensePrimaryCategories.length) return

    const currentCategoryName =
      hasSmartInput && smartEntryDraft.categoryName
        ? smartEntryDraft.categoryName
        : selectedCategoryId
          ? categoryMap.get(selectedCategoryId)
          : smartEntryDraft.categoryName
    const derivedPrimary = resolveExpensePrimaryName(currentCategoryName)

    const nextPrimary =
      hasSmartInput && derivedPrimary && expensePrimaryCategories.some((item) => item.name === derivedPrimary)
        ? derivedPrimary
        : selectedExpensePrimary && expensePrimaryCategories.some((item) => item.name === selectedExpensePrimary)
          ? selectedExpensePrimary
          : derivedPrimary && expensePrimaryCategories.some((item) => item.name === derivedPrimary)
            ? derivedPrimary
            : expensePrimaryCategories[0].name

    if (selectedExpensePrimary !== nextPrimary) {
      setSelectedExpensePrimary(nextPrimary)
      return
    }

    if (hasPendingSmartCategory) {
      return
    }

    const primaryCategory = expensePrimaryCategories.find((item) => item.name === nextPrimary)
    const secondaryCategories = expenseSecondaryCategoryMap.get(nextPrimary) ?? []
    const availableIds = new Set([primaryCategory?.id, ...secondaryCategories.map((item) => item.id)].filter((id): id is number => !!id))

    if (!selectedCategoryId || !availableIds.has(selectedCategoryId)) {
      const fallbackCategory = secondaryCategories.find((item) => item.name === '其他') ?? secondaryCategories[0] ?? primaryCategory
      if (fallbackCategory && fallbackCategory.id !== selectedCategoryId) {
        setSelectedCategoryId(fallbackCategory.id)
      }
    }
  }, [
    flowType,
    expensePrimaryCategories,
    expenseSecondaryCategoryMap,
    selectedCategoryId,
    selectedExpensePrimary,
    categoryMap,
    hasPendingSmartCategory,
    hasSmartInput,
    smartEntryDraft.categoryName,
  ])

  useEffect(() => {
    if (flowType !== 'income') return
    if (!incomeDisplayCategories.length) return
    if (hasPendingSmartCategory) return
    if (!selectedCategoryId || !incomeDisplayCategories.some((item) => item.id === selectedCategoryId)) {
      setSelectedCategoryId(incomeDisplayCategories[0].id)
    }
  }, [flowType, incomeDisplayCategories, selectedCategoryId, hasPendingSmartCategory])

  useEffect(() => {
    if (!allAccounts.length) {
      setTransferOutAccountId(undefined)
      return
    }
    setTransferOutAccountId((current) => (current && allAccounts.some((item) => item.id === current) ? current : allAccounts[0].id))
  }, [allAccounts])

  useEffect(() => {
    if (!allAccounts.length) {
      setTransferInAccountId(undefined)
      return
    }
    setTransferInAccountId((current) => {
      if (current && allAccounts.some((item) => item.id === current) && (allAccounts.length === 1 || current !== transferOutAccountId)) {
        return current
      }
      return allAccounts.find((item) => item.id !== transferOutAccountId)?.id ?? allAccounts[0].id
    })
  }, [allAccounts, transferOutAccountId])

  useEffect(() => {
    if (!allAccounts.length) {
      setSelectedEntryAccountId(undefined)
      return
    }
    setSelectedEntryAccountId((current) => (current && allAccounts.some((item) => item.id === current) ? current : allAccounts[0].id))
  }, [allAccounts])

  const homeRecords = transactionsQuery.data?.records ?? []
  const refundSummaryMap = useMemo(() => buildRefundSummaryMap(homeRecords), [homeRecords])
  const searchableRecords = useMemo(
    () => homeRecords.filter((record) => !parseTransactionMeta(record.tags).refundForId),
    [homeRecords],
  )
  const listRecords = useMemo(
    () =>
      panelView === 'asset' && selectedAssetAccountId
        ? homeRecords.filter((x) => x.accountId === selectedAssetAccountId)
        : homeRecords.filter((x) => getTransactionBookName(x) === entryBookName),
    [entryBookName, homeRecords, panelView, selectedAssetAccountId],
  )
  const visibleListRecords = useMemo(
    () => listRecords.filter((record) => !parseTransactionMeta(record.tags).refundForId),
    [listRecords],
  )
  const searchFilteredRecords = useMemo(
    () => filterTransactionsForSearch(searchableRecords, searchFilters, refundSummaryMap, categoriesQuery.data ?? [], accountsQuery.data ?? []),
    [accountsQuery.data, categoriesQuery.data, refundSummaryMap, searchableRecords, searchFilters],
  )
  const activeRecords = mode === 'search' ? searchFilteredRecords : visibleListRecords

  const groupedTransactions = useMemo(() => {
    const records = activeRecords
    const groups = new Map<string, Array<(typeof records)[number]>>()
    for (const t of records) {
      const dateKey = dayjs(t.occurTime).format('M月D日')
      if (!groups.has(dateKey)) groups.set(dateKey, [])
      groups.get(dateKey)!.push(t)
    }
    return Array.from(groups.entries())
      .map(([dateKey, dayRecords]) => {
      const expense = dayRecords
        .filter((x) => x.type === 'expense')
        .reduce((sum, x) => sum + getTransactionDisplayAmount(x, refundSummaryMap), 0)
      const income = dayRecords.filter((x) => x.type === 'income').reduce((sum, x) => sum + Number(x.amount), 0)
      const sorted = [...dayRecords].sort((a, b) => dayjs(b.occurTime).valueOf() - dayjs(a.occurTime).valueOf())
      return { dateKey, expense, income, balance: income - expense, records: sorted }
      })
      .sort((a, b) => dayjs(b.records[0]?.occurTime).valueOf() - dayjs(a.records[0]?.occurTime).valueOf())
  }, [activeRecords, refundSummaryMap])

  const selectedAssetAccount = useMemo(
    () => (accountsQuery.data ?? []).find((a) => a.id === selectedAssetAccountId),
    [accountsQuery.data, selectedAssetAccountId],
  )
  const showAssetOverview = Boolean(panelView === 'asset' && selectedAssetAccount)
  const selectedImportItems = useMemo(
    () => importPreviewItems.filter((item) => selectedImportIds.includes(item.id)),
    [importPreviewItems, selectedImportIds],
  )
  const importMissingAccounts = useMemo(() => {
    const existingNames = new Set((accountsQuery.data ?? []).map((account) => account.name.trim()))
    const created = new Map<string, string>()
    for (const item of selectedImportItems) {
      const name = item.account.trim()
      if (!name || existingNames.has(name)) continue
      if (!created.has(name)) created.set(name, item.accountType || inferAccountType(name))
    }
    return Array.from(created.entries()).map(([name, type]) => ({ name, type }))
  }, [accountsQuery.data, selectedImportItems])

  useEffect(() => {
    const nextBooks = Array.from(
      new Set(['日常账本', ...books, ...(transactionsQuery.data?.records ?? []).map((record) => getTransactionBookName(record))]),
    )
    if (nextBooks.length !== books.length || nextBooks.some((book, index) => book !== books[index])) {
      setBooks(nextBooks)
    }
  }, [books, transactionsQuery.data?.records])

  const statsRecords = useMemo(
    () =>
      (statsTransactionsQuery.data?.records ?? []).filter((record) =>
        selectedStatsBooks.includes(getTransactionBookName(record)),
      ),
    [selectedStatsBooks, statsTransactionsQuery.data],
  )
  const statsSummary = useMemo(() => buildSummary(statsRecords), [statsRecords])
  const statsTrend = useMemo(
    () => buildTrend(statsRecords, statsTab, statsRange.from, statsRange.to),
    [statsRecords, statsRange.from, statsRange.to, statsTab],
  )
  const statsExpenseCategory = useMemo(
    () => buildCategoryRows(statsRecords, categoriesQuery.data ?? [], 'expense', statsCategoryView.expenseSecondary),
    [statsRecords, categoriesQuery.data, statsCategoryView.expenseSecondary],
  )
  const statsIncomeCategory = useMemo(
    () => buildCategoryRows(statsRecords, categoriesQuery.data ?? [], 'income', statsCategoryView.incomeSecondary),
    [statsRecords, categoriesQuery.data, statsCategoryView.incomeSecondary],
  )
  const statsReportRows = useMemo(
    () => buildReportRows(statsRecords, statsTab, statsRange.from, statsRange.to),
    [statsRecords, statsRange.from, statsRange.to, statsTab],
  )
  const statsCategoryPanelRecords = useMemo(() => {
    if (!statsCategoryPanel) return []
    return statsRecords
      .filter(
        (record) =>
          record.type === statsCategoryPanel.kind &&
          !!record.categoryId &&
          statsCategoryPanel.categoryIds.includes(record.categoryId),
      )
      .sort((a, b) => dayjs(b.occurTime).valueOf() - dayjs(a.occurTime).valueOf())
  }, [statsCategoryPanel, statsRecords])
  const statsDetailRecord = useMemo(
    () => statsRecords.find((record) => record.id === statsDetailRecordId),
    [statsDetailRecordId, statsRecords],
  )
  const statsCategoryPanelGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        label: string
        weekday: string
        income: number
        expense: number
        records: Transaction[]
      }
    >()
    for (const record of statsCategoryPanelRecords) {
      const dateKey = dayjs(record.occurTime).format('YYYY-MM-DD')
      const existing = groups.get(dateKey) ?? {
        label: dayjs(record.occurTime).format('M月D日'),
        weekday: weekdayNames[dayjs(record.occurTime).day()],
        income: 0,
        expense: 0,
        records: [],
      }
      if (record.type === 'income') existing.income += Number(record.amount)
      if (record.type === 'expense') existing.expense += Number(record.amount)
      existing.records.push(record)
      groups.set(dateKey, existing)
    }
    return Array.from(groups.entries())
      .sort((a, b) => dayjs(b[0]).valueOf() - dayjs(a[0]).valueOf())
      .map(([, value]) => ({
        ...value,
        records: value.records.sort((a, b) => dayjs(b.occurTime).valueOf() - dayjs(a.occurTime).valueOf()),
      }))
  }, [statsCategoryPanelRecords])
  useEffect(() => {
    if (statsDetailRecordId && !statsDetailRecord) {
      setStatsDetailRecordId(undefined)
    }
  }, [statsDetailRecord, statsDetailRecordId])

  const amount = calcExpressionValue(amountExpr)
  const transferFee = calcExpressionValue(transferFeeExpr)
  const selectedAccount = flowType === 'transfer' ? transferOutAccountId : selectedEntryAccountId
  const selectedTransferOutAccount = allAccounts.find((account) => account.id === transferOutAccountId)
  const selectedTransferInAccount = allAccounts.find((account) => account.id === transferInAccountId)
  const selectedEntryAccount = allAccounts.find((account) => account.id === selectedEntryAccountId)
  const listSummary = useMemo(() => {
    const expenseTotal = activeRecords
      .filter((record) => record.type === 'expense')
      .reduce((sum, record) => sum + getTransactionDisplayAmount(record, refundSummaryMap), 0)
    const incomeTotal = activeRecords
      .filter((record) => record.type === 'income')
      .reduce((sum, record) => sum + Number(record.amount), 0)
    return {
      expenseTotal,
      incomeTotal,
      balance: incomeTotal - expenseTotal,
    }
  }, [activeRecords, refundSummaryMap])
  const canSubmit =
    flowType === 'transfer'
      ? amount > 0 &&
        !!transferOutAccountId &&
        !!transferInAccountId &&
        transferOutAccountId !== transferInAccountId &&
        transferFee >= 0
      : amount > 0 && !!selectedAccount && !!selectedCategoryId
  const isHomeEmpty = activeRecords.length === 0
  const selectedTransaction = activeRecords.find((x) => x.id === selectedTransactionId)
  useEffect(() => {
    if (selectedTransactionId && !activeRecords.some((record) => record.id === selectedTransactionId)) {
      setSelectedTransactionId(undefined)
    }
  }, [activeRecords, selectedTransactionId])

  const summaryValue = isHomeEmpty
    ? { expenseTotal: 0, incomeTotal: 0, balance: 0 }
    : listSummary
  const smartHints = useMemo(
    () => buildSmartHints(note, categoriesQuery.data ?? [], accountsQuery.data ?? []),
    [note, categoriesQuery.data, accountsQuery.data],
  )
  const selectedCategoryName =
    hasSmartInput && smartEntryDraft.categoryName
      ? smartEntryDraft.categoryName
      : selectedCategoryId
        ? categoryMap.get(selectedCategoryId) ?? ''
        : ''
  const entryReimburseText = entryReimburseMode === 'reimburse' ? '报销' : '不报销'
  const entryTimeText = dayjs(entryOccurTime).format('M月D日 HH:mm')
  const bookOptions = useMemo(
    () =>
      Array.from(
        new Set([
          '日常账本',
          ...books,
          entryBookName,
          ...(transactionsQuery.data?.records ?? []).map((record) => getTransactionBookName(record)),
        ].filter((item): item is string => Boolean(item))),
      ),
    [books, entryBookName, transactionsQuery.data?.records],
  )

  useEffect(() => {
    setSelectedStatsBooks((current) => {
      const filtered = current.filter((book) => bookOptions.includes(book))
      return filtered.length ? filtered : ['日常账本']
    })
  }, [bookOptions])

  const isStatsCustom = mode === 'stats' && statsTab === 'custom'
  const hideReportPanel = mode === 'stats' && statsTab === 'custom'

  useEffect(() => {
    if (!note.trim()) return
    if (smartEntryDraft.flowType && smartEntryDraft.flowType !== flowType) {
      setFlowType(smartEntryDraft.flowType)
    }
    if (smartEntryDraft.amountExpr) {
      setAmountExpr(normalizeExpr(smartEntryDraft.amountExpr))
    }
    if (smartEntryDraft.accountId && smartEntryDraft.flowType !== 'transfer') {
      setSelectedEntryAccountId(smartEntryDraft.accountId)
    }
    if (smartEntryDraft.flowType !== 'transfer') {
      const resolvedSmartCategoryId =
        smartEntryDraft.categoryId ??
        (smartEntryDraft.categoryName ? categoryKeyMap.get(`${smartEntryDraft.flowType}:${smartEntryDraft.categoryName}`)?.id : undefined)
      if (resolvedSmartCategoryId) {
        setSelectedCategoryId(resolvedSmartCategoryId)
      } else if (smartEntryDraft.categoryName) {
        setSelectedCategoryId(undefined)
      }
    }
    if (smartEntryDraft.occurTime) {
      setEntryOccurTime(smartEntryDraft.occurTime)
    }
    if (smartEntryDraft.bookName) {
      setEntryBookName(smartEntryDraft.bookName)
    }
  }, [note, smartEntryDraft, categoryKeyMap])

  useEffect(() => {
    if (mode === 'import') return
    const defaults = panelWidthDefaults[mode]
    setLeftPanelWidth(defaults.left)
    setListPanelWidth(defaults.list)
    setEntryPanelWidth(defaults.entry)
    setIsResizing(false)
    setActiveResizeHandle(null)
    resizeStartRef.current = null
  }, [mode, hideReportPanel])

  const resetEntryForm = () => {
    setAmountExpr('')
    setTransferFeeExpr('')
    setNote('')
    setEntryOccurTime(dayjs().format('YYYY-MM-DDTHH:mm:ss'))
    setEntryReimburseMode('normal')
  }
  const openEntryFieldPicker = (field: Exclude<EntryFieldPicker, null>) => {
    if (field === 'amount') {
      setEntryAmountDraft(amountExpr)
    }
    setEntryFieldPicker(field)
  }
  const applyEntryAmountDraft = () => {
    setAmountExpr(normalizeExpr(entryAmountDraft))
    setEntryFieldPicker(null)
  }
  const refreshTransactionPanels = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transactions-clone'] }),
      queryClient.invalidateQueries({ queryKey: ['overview-clone'] }),
      queryClient.invalidateQueries({ queryKey: ['stats-transactions'] }),
    ])
  }
  const handleSubmitEntry = async () => {
    if (!canSubmit || saveMutation.isPending) return
    const occurTime = entryOccurTime
    const trimmedNote = note.trim()

    try {
      if (flowType === 'transfer') {
        const fallbackFeeNote =
          transferFee > 0 && !transferFeeCategory
            ? `${trimmedNote ? `${trimmedNote} | ` : ''}手续费 ${transferFee.toFixed(2)}`
            : trimmedNote
        await saveMutation.mutateAsync({
          accountId: transferOutAccountId!,
          categoryId: undefined,
          type: 'transfer',
          amount,
          occurTime,
          note: fallbackFeeNote,
          tags: composeTransactionTags('', entryBookName),
          transferTargetAccountId: transferInAccountId!,
        })

        if (transferFee > 0 && transferFeeCategory) {
          await saveMutation.mutateAsync({
            accountId: transferOutAccountId!,
            categoryId: transferFeeCategory.id,
            type: 'expense',
            amount: transferFee,
            occurTime,
            note: trimmedNote ? `${trimmedNote}（转账手续费）` : '转账手续费',
            tags: composeTransactionTags('', entryBookName),
          })
        }

        resetEntryForm()
        await refreshTransactionPanels()
        message.success(transferFee > 0 ? (transferFeeCategory ? '转账和手续费已保存' : '转账已保存，手续费已写入备注') : '转账已保存')
        return
      }

      await saveMutation.mutateAsync({
        accountId: selectedAccount!,
        categoryId: selectedCategoryId,
        type: flowType,
        amount,
        occurTime,
        note,
        tags: composeTransactionTags('', entryBookName, flowType === 'expense' ? entryReimburseMode : undefined),
      })
      resetEntryForm()
      await refreshTransactionPanels()
      message.success('记账成功')
    } catch {
      // onError message is handled by the mutation
    }
  }
  const onResizeStart = (event: ReactMouseEvent<HTMLButtonElement>, handle: ResizeHandle) => {
    event.preventDefault()
    resizeStartRef.current = {
      x: event.clientX,
      left: leftPanelWidth,
      list: listPanelWidth,
      entry: entryPanelWidth,
      handle,
    }
    setActiveResizeHandle(handle)
    setIsResizing(true)
  }
  const handleResync = async () => {
    await queryClient.invalidateQueries({ queryKey: ['accounts'] })
    await queryClient.invalidateQueries({ queryKey: ['categories'] })
    await queryClient.invalidateQueries({ queryKey: ['transactions-clone'] })
    await queryClient.invalidateQueries({ queryKey: ['overview-clone'] })
    await queryClient.invalidateQueries({ queryKey: ['stats-transactions'] })
    await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
    await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
    message.success('已重新同步本地数据')
  }

  const handleSaveSettings = async () => {
    await updateProfileMutation.mutateAsync({
      displayName: settingsDraft.displayName.trim(),
      email: settingsDraft.email?.trim() || undefined,
      timezone: settingsDraft.timezone?.trim() || 'Asia/Shanghai',
      reportEnabled: settingsDraft.reportEnabled,
      reportFrequency: settingsDraft.reportFrequency || 'DAILY',
      reportSendTime: settingsDraft.reportSendTime || '08:00',
    })
  }

  const handleOpenMessage = async (item: NotificationMessage) => {
    if (item.status === 'UNREAD') {
      await markMessageRead(item.id)
      await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
    }
  }

  const visibleMessages = useMemo(() => {
    const all = messagesQuery.data ?? []
    return messageFilter === 'unread' ? all.filter((item) => item.status === 'UNREAD') : all
  }, [messageFilter, messagesQuery.data])

  const handleDownloadTemplate = async () => {
    try {
      const XLSX = await ensureSheetJs()
      const rows = [
        ['日期', '时间', '收支类型', '分类', '子分类', '金额', '账户', '备注', '标签'],
        ['2026-05-29', '12:30:00', '支出', '食品餐饮', '午餐', '-35.00', '微信钱包', '工作日午餐', '工作,午餐'],
      ]
      const worksheet = XLSX.utils.aoa_to_sheet(rows)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, '导入模板')
      XLSX.writeFile(workbook, '一木记账_导入模板.xlsx')
    } catch (error) {
      message.error(readErrorMessage(error))
    }
  }

  const handleExportBill = async () => {
    setExportingBill(true)
    try {
      const XLSX = await ensureSheetJs()
      const allRecords: Transaction[] = []
      const size = 500
      let page = 1
      while (true) {
        const pageData = await getTransactions({
          page,
          size,
          from: '2000-01-01T00:00:00',
          to: dayjs().endOf('day').format('YYYY-MM-DDTHH:mm:ss'),
        })
        allRecords.push(...pageData.records)
        if (allRecords.length >= pageData.total || pageData.records.length < size) break
        page += 1
      }

      const rows = allRecords.map((record) => {
        const typeLabel = record.type === 'income' ? '收入' : record.type === 'expense' ? '支出' : '转账'
        const amount =
          record.type === 'expense' ? -Math.abs(Number(record.amount)) : Math.abs(Number(record.amount))
        return {
          日期: dayjs(record.occurTime).format('YYYY-MM-DD'),
          时间: dayjs(record.occurTime).format('HH:mm:ss'),
          收支类型: typeLabel,
          分类: categoryMap.get(record.categoryId ?? -1) ?? '',
          子分类: '',
          金额: amount.toFixed(2),
          账户: accountMap.get(record.accountId)?.name ?? '默认账户',
          备注: record.note ?? '',
          标签: record.tags ?? '',
        }
      })

      const worksheet = XLSX.utils.json_to_sheet(rows, {
        header: ['日期', '时间', '收支类型', '分类', '子分类', '金额', '账户', '备注', '标签'],
      })
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, '账单')
      XLSX.writeFile(workbook, `账单_${dayjs().format('MMDDHHmmss')}.xlsx`)
      message.success(`已导出 ${rows.length} 条账单`)
    } catch (error) {
      message.error(readErrorMessage(error))
    } finally {
      setExportingBill(false)
    }
  }

  const handleImportInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImportingBill(true)
    try {
      const XLSX = await ensureSheetJs()
      const data = await file.arrayBuffer()
      const workbook = XLSX.read(data, { type: 'array' })
      const sheetName = workbook.SheetNames?.[0]
      if (!sheetName) throw new Error('文件中没有可读取的工作表')
      const sheet = workbook.Sheets[sheetName]
      const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false }) as unknown as unknown[][]
      if (!rawRows.length) throw new Error('文件内容为空')

      const parsed =
        parseWechatWorkbookRows(rawRows) ??
        parseStructuredWorkbookRows(rawRows)
      if (!parsed) throw new Error('未识别到支持的账单格式，请检查表头或使用导入模板')
      const { previewItems, skipped, formatLabel } = parsed
      if (!previewItems.length) throw new Error('未识别到可导入账单记录')
      setImportFormatLabel(formatLabel)
      setImportPreviewFileName(file.name)
      setImportPreviewItems(previewItems)
      setSelectedImportIds(previewItems.map((x) => x.id))
      setActiveImportId(previewItems[0].id)
      setSettingsOpen(false)
      setMode('import')
      message.success(`已识别 ${formatLabel}，共 ${previewItems.length} 条账单${skipped ? `，跳过 ${skipped} 条` : ''}`)
    } catch (error) {
      setImportFormatLabel('')
      message.error(readErrorMessage(error))
    } finally {
      setImportingBill(false)
      event.target.value = ''
    }
  }

  const handleLogoutClick = async () => {
    try {
      await logout()
    } finally {
      clearAuth()
    }
  }

  const updateImportItem = (id: number, patch: Partial<ImportPreviewItem>) => {
    setImportPreviewItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const merged = { ...item, ...patch }
        const occur =
          patch.date !== undefined || patch.time !== undefined
            ? parseOccurTime(patch.date ?? merged.date, patch.time ?? merged.time)
            : merged.occurTime
        const occurDay = dayjs(occur)
        const date = occurDay.isValid() ? occurDay.format('YYYY-MM-DD') : merged.date
        const time = occurDay.isValid() ? occurDay.format('HH:mm') : merged.time
        return { ...merged, occurTime: occur, date, time }
      }),
    )
  }

  const commitSelectedImport = async () => {
    if (!selectedImportIds.length) {
      message.warning('请先选择要导入的记录')
      return
    }
    setCommittingImport(true)
    try {
      const accountCache = new Map((accountsQuery.data ?? []).map((x) => [x.name, x]))
      const categoryCache = new Map((categoriesQuery.data ?? []).map((x) => [`${x.type}:${x.name}`, x]))
      const ensureCategoryId = async (flow: FlowType, name: string) => {
        if (flow === 'transfer') return undefined
        const fallbackName = '其他'
        const pickedName = name || fallbackName
        const key = `${flow}:${pickedName}`
        let category = categoryCache.get(key)
        if (!category) {
          try {
            category = await createCategory({ name: pickedName, type: flow })
          } catch {
            const latestCategories = await getCategories()
            for (const item of latestCategories) {
              categoryCache.set(`${item.type}:${item.name}`, item)
            }
            category = categoryCache.get(key)
            if (!category) throw new Error(`分类创建失败：${pickedName}`)
          }
          categoryCache.set(key, category)
        }
        return category.id
      }

      const selected = importPreviewItems.filter((x) => selectedImportIds.includes(x.id))
      let imported = 0
      for (const item of selected) {
        let accountId = accountsQuery.data?.[0]?.id
        if (item.account) {
          let target = accountCache.get(item.account)
          if (!target) {
            target = await createAccount({ name: item.account, type: item.accountType || inferAccountType(item.account), initialBalance: 0 })
            accountCache.set(item.account, target)
          }
          accountId = target.id
        }
        if (!accountId) continue
        const categoryId = await ensureCategoryId(item.type, item.category || item.subCategory)
        await createTransaction({
          accountId,
          categoryId,
          type: item.type,
          amount: Math.abs(item.amount),
          occurTime: item.occurTime,
          note: item.note,
          tags: composeTransactionTags(item.tags, item.book),
          transferTargetAccountId: item.type === 'transfer' ? accountId : undefined,
        })
        imported += 1
      }

      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
      await queryClient.invalidateQueries({ queryKey: ['transactions-clone'] })
      await queryClient.invalidateQueries({ queryKey: ['overview-clone'] })
      await queryClient.invalidateQueries({ queryKey: ['stats-transactions'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-messages'] })
      await queryClient.invalidateQueries({ queryKey: ['settings-unread-count'] })
      message.success(`已导入 ${imported} 条账单`)
      setImportPreviewItems([])
      setSelectedImportIds([])
      setImportPreviewFileName('')
      setImportFormatLabel('')
      setActiveImportId(undefined)
      setMode('home')
    } catch (error) {
      message.error(readErrorMessage(error))
    } finally {
      setCommittingImport(false)
      setImportConfirmOpen(false)
    }
  }

  return (
    <div
      className={`clone-shell ${mode !== 'import' ? 'home-layout' : ''} ${hideReportPanel ? 'custom-no-report' : ''} ${isStatsCustom ? 'stats-custom-layout' : ''} ${mode === 'stats' && !isStatsCustom ? 'stats-merged-layout' : ''} ${mode === 'import' ? 'import-layout' : ''} ${isResizing ? 'is-resizing' : ''}`}
      style={
        mode !== 'import'
          ? ({
              ['--left-panel-width' as string]: `${leftPanelWidth}px`,
              ['--list-panel-width' as string]: `${listPanelWidth}px`,
              ['--entry-panel-width' as string]: `${entryPanelWidth}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <aside className="clone-rail">
        <div className="avatar-pill">A</div>
        <button className={`rail-btn ${mode === 'home' ? 'active' : ''}`} onClick={() => setMode('home')}>
          <WalletOutlined />
        </button>
        <button className={`rail-btn ${mode === 'stats' ? 'active' : ''}`} onClick={() => setMode('stats')}>
          <LineChartOutlined />
        </button>
        <button className={`rail-btn ${mode === 'search' ? 'active' : ''}`} onClick={() => setMode('search')}>
          <SearchOutlined />
        </button>
        {importPreviewItems.length > 0 && (
          <button
            className={`rail-btn ${mode === 'import' ? 'active' : ''}`}
            onClick={() => setMode('import')}
          >
            <ImportOutlined />
          </button>
        )}
        <div className="rail-spacer" />
        <button className="rail-btn">
          <ReloadOutlined />
        </button>
        <button className="rail-btn rail-settings-btn" onClick={() => setSettingsOpen(true)}>
          <SettingOutlined />
          {!!unreadCountQuery.data && unreadCountQuery.data > 0 && (
            <span className="rail-badge">{unreadCountQuery.data > 99 ? '99+' : unreadCountQuery.data}</span>
          )}
        </button>
      </aside>

      {syncBannerVisible && mode === 'home' && (
        <div className="sync-banner">
          <div className="sync-banner-left">
            <AlertOutlined />
            <span>部分数据正在同步中，如长时间未更新可点击左侧“手动同步”</span>
          </div>
          <button type="button" className="sync-banner-close" onClick={() => setSyncBannerVisible(false)}>
            <CloseOutlined />
          </button>
        </div>
      )}

      <section className="left-panel">
        {mode === 'home' && (
          <HomeSide
            accounts={accountsQuery.data ?? []}
            tags={collectTagsFromTransactions(transactionsQuery.data?.records ?? [])}
            selectedAssetAccountId={selectedAssetAccountId}
            panelView={panelView}
            books={bookOptions}
            bookName={entryBookName}
            onSelectBookName={setEntryBookName}
            onCreateBookName={(name) => {
              setBooks((current) => (current.includes(name) ? current : [...current, name]))
              setEntryBookName(name)
            }}
            onRenameBookName={(nextName) => {
              setBooks((current) =>
                current.map((book) => (book === entryBookName ? nextName : book)).filter((book, index, arr) => arr.indexOf(book) === index),
              )
              setSelectedStatsBooks((current) =>
                current.map((book) => (book === entryBookName ? nextName : book)).filter((book, index, arr) => arr.indexOf(book) === index),
              )
              setEntryBookName(nextName)
            }}
            onSelectBookView={() => {
              setPanelView('book')
              setSelectedTransactionId(undefined)
            }}
            onSelectAssetAccount={(id, activate) => {
              setSelectedAssetAccountId(id)
              if (id && activate) setPanelView('asset')
            }}
          />
        )}
        {mode === 'stats' && (
          <StatsSide
            statsTab={statsTab}
            setStatsTab={setStatsTab}
            statsAnchor={statsAnchor}
            setStatsAnchor={setStatsAnchor}
            customRange={customRange}
            setCustomRange={setCustomRange}
            statsMonthText={statsMonthText}
            summary={statsSummary}
            showStatsMore={showStatsMore}
            setShowStatsMore={setShowStatsMore}
            books={bookOptions}
            selectedBooks={selectedStatsBooks}
            onToggleBook={(book) =>
              setSelectedStatsBooks((current) =>
                current.includes(book) ? current.filter((item) => item !== book) : [...current, book],
              )
            }
            onClearBooks={() => setSelectedStatsBooks([])}
          />
        )}
        {mode === 'search' && (
          <SearchSide
            filters={searchFilters}
            onChangeFilters={setSearchFilters}
            books={bookOptions}
            accounts={accountsQuery.data ?? []}
            categories={categoriesQuery.data ?? []}
            tags={collectTagsFromTransactions(transactionsQuery.data?.records ?? [])}
          />
        )}
        {mode === 'import' && (
          <ImportPreviewMain
            fileName={importPreviewFileName}
            items={importPreviewItems}
            selectedIds={selectedImportIds}
            activeId={activeImportId}
            onSetActive={setActiveImportId}
            onToggleOne={(id) =>
              setSelectedImportIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
              )
            }
            onToggleAll={() =>
              setSelectedImportIds((prev) =>
                prev.length === importPreviewItems.length ? [] : importPreviewItems.map((x) => x.id),
              )
            }
            onImport={() => {
              if (!selectedImportIds.length) {
                message.warning('请先选择要导入的记录')
                return
              }
              setImportConfirmOpen(true)
            }}
            importing={committingImport}
          />
        )}
      </section>
      {mode !== 'import' && (
        <div className={`resize-divider-wrap resize-divider-left ${activeResizeHandle === 'left' ? 'active' : ''}`}>
          <button
            type="button"
            className="resize-divider"
            aria-label="拖拽调整面板宽度"
            onMouseDown={(event) => onResizeStart(event, 'left')}
          />
        </div>
      )}

      <section className="list-panel">
        {mode === 'stats' ? (
          isStatsCustom ? (
            <StatsCustomMain
              trend={statsTrend}
              expenseRows={statsExpenseCategory}
              incomeRows={statsIncomeCategory}
              categoryView={statsCategoryView}
              onToggleSecondary={(kind) =>
                setStatsCategoryView((current) => ({
                  ...current,
                  [kind === 'expense' ? 'expenseSecondary' : 'incomeSecondary']:
                    !current[kind === 'expense' ? 'expenseSecondary' : 'incomeSecondary'],
                }))
              }
              onSelectCategory={(row, kind) =>
                setStatsCategoryPanel({ categoryId: row.id, categoryIds: row.categoryIds, categoryName: row.name, kind })
              }
            />
          ) : (
            <StatsMainLeft
              trend={statsTrend}
              expenseRows={statsExpenseCategory}
              incomeRows={statsIncomeCategory}
              categoryView={statsCategoryView}
              onToggleSecondary={(kind) =>
                setStatsCategoryView((current) => ({
                  ...current,
                  [kind === 'expense' ? 'expenseSecondary' : 'incomeSecondary']:
                    !current[kind === 'expense' ? 'expenseSecondary' : 'incomeSecondary'],
                }))
              }
              onSelectCategory={(row, kind) =>
                setStatsCategoryPanel({ categoryId: row.id, categoryIds: row.categoryIds, categoryName: row.name, kind })
              }
            />
          )
        ) : (
          <div className={`home-list-stack ${showAssetOverview ? 'asset-view' : 'book-view'}`}>
            {showAssetOverview && selectedAssetAccount ? (
              <AssetOverviewCard
                account={selectedAssetAccount}
                detailMode={assetDetailMode}
                onChangeMode={setAssetDetailMode}
              />
            ) : (
              <div className="summary-card">
                <div className="month-chip month-chip-picker">
                  <button type="button" onClick={() => setHomeAnchor((v) => v.subtract(1, 'month'))}>
                    <LeftOutlined />
                  </button>
                  <span>{homeAnchor.format('YYYY年M月')}</span>
                  <button type="button" onClick={() => setHomeAnchor((v) => v.add(1, 'month'))}>
                    <RightOutlined />
                  </button>
                </div>
                <div className="summary-grid">
                  <StatCell label="支出" value={summaryValue.expenseTotal} tone="expense" />
                  <StatCell label="收入" value={summaryValue.incomeTotal} tone="income" />
                  <StatCell label="结余" value={summaryValue.balance} tone="balance" />
                </div>
              </div>
            )}
            <div className="bill-list-card">
              {transactionsQuery.isLoading && (
                <div className="loading-line">
                  <Spin size="small" />
                </div>
              )}
              {groupedTransactions.map((group) => (
                <div key={group.dateKey} className="day-group">
                  <div className="day-head">
                    <div className="day-title">{group.dateKey}</div>
                    <div className="day-summary">
                      <span className="income">收入 +{group.income.toFixed(2)}</span>
                      <span className="expense">支出 -{group.expense.toFixed(2)}</span>
                      <span className="balance">结余 {group.balance >= 0 ? '+' : ''}{group.balance.toFixed(2)}</span>
                    </div>
                  </div>
                  {group.records.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`bill-row ${selectedTransactionId === t.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedTransactionId(t.id)
                        setExcludeFromStats(false)
                        setExcludeFromBudget(false)
                      }}
                    >
                      <div>
                        <div className="bill-name">
                          <span className="bill-icon">{pickCategoryIcon(categoryMap.get(t.categoryId ?? -1) ?? t.type)}</span>
                          <span>{categoryMap.get(t.categoryId ?? -1) ?? t.type}</span>
                          {refundSummaryMap.get(t.id)?.refundedAmount ? (
                            <span className="bill-refund-chip">退{refundSummaryMap.get(t.id)!.refundedAmount.toFixed(2)}</span>
                          ) : null}
                        </div>
                        <div className="bill-meta-line">
                          <span className="bill-time">{dayjs(t.occurTime).format('HH:mm')}</span>
                          {t.note ? <span className="bill-note">{t.note}</span> : null}
                        </div>
                      </div>
                      <div className="bill-row-right">
                        <div className={`bill-amount ${t.type === 'income' ? 'income' : 'expense'}`}>
                          {t.type === 'income' ? '+' : '-'}
                          {getTransactionDisplayAmount(t, refundSummaryMap).toFixed(2)}
                        </div>
                        <div className="bill-account">
                          {panelView === 'asset' && selectedAssetAccount
                            ? assetDetailMode === 'reconcile'
                              ? `余额 ¥${Number(selectedAssetAccount.initialBalance ?? 0).toFixed(2)}`
                              : '日常账本'
                            : accountMap.get(t.accountId)?.name ?? '默认账户'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
              {!groupedTransactions.length && <EmptyState text="还没有账单，先记一笔吧" />}
            </div>
          </div>
        )}
      </section>

      <section className="detail-panel">
        {mode === 'stats' ? null : mode === 'import' ? (
          <ImportPreviewDetail
            item={importPreviewItems.find((x) => x.id === activeImportId)}
            onChangeField={(id, field, value) => {
              if (field === 'amount') {
                updateImportItem(id, { amount: Math.abs(parseAmount(value) || 0) })
                return
              }
              if (field === 'type') {
                const flow: FlowType =
                  value === '收入' || value === 'income'
                    ? 'income'
                    : value === '转账' || value === 'transfer'
                      ? 'transfer'
                      : 'expense'
                updateImportItem(id, { type: flow })
                return
              }
              updateImportItem(id, { [field]: value } as Partial<ImportPreviewItem>)
            }}
          />
        ) : (
          <BillDetail
            selectedTransaction={selectedTransaction}
            categoryName={selectedTransaction ? categoryMap.get(selectedTransaction.categoryId ?? -1) ?? selectedTransaction.type : ''}
            accountName={selectedTransaction ? accountMap.get(selectedTransaction.accountId)?.name ?? '默认账户' : ''}
            accounts={allAccounts}
            categories={categoriesQuery.data ?? []}
            refundSummaryMap={refundSummaryMap}
            excludeFromStats={excludeFromStats}
            setExcludeFromStats={setExcludeFromStats}
            excludeFromBudget={excludeFromBudget}
            setExcludeFromBudget={setExcludeFromBudget}
            emptyText={isHomeEmpty ? '暂无账单明细' : '请选择一条账单查看详情'}
          />
        )}
      </section>

      {mode !== 'import' && !hideReportPanel && !isStatsCustom && (
        <div className={`resize-divider-wrap resize-divider-middle ${activeResizeHandle === 'middle' ? 'active' : ''}`}>
          <button
            type="button"
            className="resize-divider"
            aria-label="拖拽调整流水和详情宽度"
            onMouseDown={(event) => onResizeStart(event, 'middle')}
          />
        </div>
      )}

      {mode !== 'import' && !hideReportPanel && (
        <div className={`resize-divider-wrap resize-divider-right ${activeResizeHandle === 'right' ? 'active' : ''}`}>
          <button
            type="button"
            className="resize-divider"
            aria-label="拖拽调整详情和记账宽度"
            onMouseDown={(event) => onResizeStart(event, 'right')}
          />
        </div>
      )}

      {mode !== 'import' && !hideReportPanel && (
        <section className="entry-panel">
          {mode === 'stats' ? (
          <StatsReportPanel rows={statsReportRows} statsTab={statsTab} />
          ) : (
          <>
            <div className="entry-top">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="输入账单，如：午餐30，微信买菜25.5"
                suffix={
                  <button
                    type="button"
                    className="entry-note-suffix"
                    onClick={handleSubmitEntry}
                    disabled={!canSubmit || saveMutation.isPending}
                    aria-label="完成记账"
                  >
                    <PlusOutlined />
                  </button>
                }
                className="entry-note"
              />
              <div className="smart-tags">
                <button type="button" className={`smart-tag ${hasSmartInput && selectedCategoryName ? 'active' : ''}`} onClick={() => openEntryFieldPicker('category')}>
                  <span className="smart-tag-icon">
                    <TagsOutlined />
                  </span>
                  <span>分类</span>
                  <b>{hasSmartInput ? selectedCategoryName || smartEntryDraft.categoryName || smartHints.category || '未选择' : '分类'}</b>
                </button>
                <button type="button" className={`smart-tag ${hasSmartInput && amount > 0 ? 'active amount' : ''}`} onClick={() => openEntryFieldPicker('amount')}>
                  <span className="smart-tag-icon">
                    <FileTextOutlined />
                  </span>
                  <span>金额</span>
                  <b>{hasSmartInput ? (amount > 0 ? `${flowType === 'income' ? '+' : '-'}¥${amount.toFixed(2)}` : smartHints.amount ? `¥${smartHints.amount}` : '未填写') : '金额'}</b>
                </button>
                <button type="button" className={`smart-tag ${hasSmartInput && selectedEntryAccount?.name ? 'active' : ''}`} onClick={() => openEntryFieldPicker('account')}>
                  <span className="smart-tag-icon">
                    <BankOutlined />
                  </span>
                  <span>账户</span>
                  <b>{hasSmartInput ? selectedEntryAccount?.name ?? smartHints.account ?? '默认账户' : '账户'}</b>
                </button>
                <button type="button" className={`smart-tag ${hasSmartInput ? 'active' : ''}`} onClick={() => openEntryFieldPicker('time')}>
                  <span className="smart-tag-icon">
                    <AlertOutlined />
                  </span>
                  <span>时间</span>
                  <b>{hasSmartInput ? entryTimeText : '时间'}</b>
                </button>
                <button type="button" className={`smart-tag ${hasSmartInput ? 'active' : ''}`} onClick={() => openEntryFieldPicker('book')}>
                  <span className="smart-tag-icon">
                    <WalletOutlined />
                  </span>
                  <span>账本</span>
                  <b>{hasSmartInput ? entryBookName : '账本'}</b>
                </button>
                <button type="button" className={`smart-tag ${hasSmartInput ? 'active' : ''}`} onClick={() => openEntryFieldPicker('reimburse')}>
                  <span className="smart-tag-icon">
                    <TagsOutlined />
                  </span>
                  <span>报销/优惠</span>
                  <b>{hasSmartInput ? entryReimburseText : '报销/优惠'}</b>
                </button>
              </div>
            </div>

            <div className="entry-scroll">
              <div className="entry-scroll-inner">
                <Segmented
                  className="entry-type-tabs"
                  block
                  value={flowType}
                  onChange={(v) => {
                    setFlowType(v as FlowType)
                    setSelectedCategoryId(undefined)
                    if (v !== 'expense') {
                      setSelectedExpensePrimary(undefined)
                    }
                  }}
                  options={[
                    { label: '支出', value: 'expense' },
                    { label: '收入', value: 'income' },
                    { label: '转账', value: 'transfer' },
                  ]}
                />

                {flowType === 'transfer' ? (
                  <div className="transfer-panel">
                    <div className="transfer-account-card">
                      <div className="transfer-label-row">
                        <span className="transfer-label">转出账户</span>
                        <span className="transfer-current">{selectedTransferOutAccount?.name ?? '请选择账户'}</span>
                      </div>
                      <div className="transfer-select-wrap">
                        <select
                          className="transfer-select"
                          value={transferOutAccountId ?? ''}
                          onChange={(event) => setTransferOutAccountId(event.target.value ? Number(event.target.value) : undefined)}
                        >
                          <option value="" disabled>
                            请选择转出账户
                          </option>
                          {allAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name}
                            </option>
                          ))}
                        </select>
                        <DownOutlined className="transfer-select-arrow" />
                      </div>
                    </div>

                    <button
                      type="button"
                      className="transfer-swap-btn"
                      onClick={() => {
                        setTransferOutAccountId(transferInAccountId)
                        setTransferInAccountId(transferOutAccountId)
                      }}
                      disabled={!transferOutAccountId || !transferInAccountId}
                    >
                      <SwapOutlined />
                      <span>互换账户</span>
                    </button>

                    <div className="transfer-account-card">
                      <div className="transfer-label-row">
                        <span className="transfer-label">转入账户</span>
                        <span className="transfer-current">{selectedTransferInAccount?.name ?? '请选择账户'}</span>
                      </div>
                      <div className="transfer-select-wrap">
                        <select
                          className="transfer-select"
                          value={transferInAccountId ?? ''}
                          onChange={(event) => setTransferInAccountId(event.target.value ? Number(event.target.value) : undefined)}
                        >
                          <option value="" disabled>
                            请选择转入账户
                          </option>
                          {allAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name}
                            </option>
                          ))}
                        </select>
                        <DownOutlined className="transfer-select-arrow" />
                      </div>
                    </div>

                    <div className="transfer-fee-card">
                      <div className="transfer-label-row fee">
                        <span className="transfer-label">手续费</span>
                        <span className="transfer-current">{transferFee > 0 ? `${transferFee.toFixed(2)} 元` : '可选'}</span>
                      </div>
                      <div className="transfer-fee-input-wrap">
                        <input
                          className="transfer-fee-input"
                          inputMode="decimal"
                          placeholder="输入手续费"
                          value={transferFeeExpr}
                          onChange={(event: ChangeEvent<HTMLInputElement>) => setTransferFeeExpr(normalizeExpr(event.target.value))}
                        />
                        <span className="transfer-fee-unit">元</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  flowType === 'expense' ? (
                    <div className="category-stack">
                      {expensePrimaryRows.map((row, rowIndex) => (
                        <div key={`expense-row-${rowIndex}`} className="primary-row-block">
                          <div className="category-grid primary-grid">
                            {row.map((category) => {
                              const groupChildren = expenseSecondaryCategoryMap.get(category.name) ?? []
                              const isActive = selectedExpensePrimary === category.name
                              return (
                                <button
                                  key={category.id}
                                  className={`cat-btn cat-primary-btn ${isActive ? 'active' : ''}`}
                                  onClick={() => {
                                    setSelectedExpensePrimary(category.name)
                                    const fallbackCategory =
                                      groupChildren.find((item) => item.name === '其他') ?? groupChildren[0] ?? category
                                    setSelectedCategoryId(fallbackCategory.id)
                                  }}
                                >
                                  <span className="cat-icon">{pickCategoryIcon(category.name)}</span>
                                  <span>{category.name}</span>
                                </button>
                              )
                            })}
                          </div>

                          {selectedExpensePrimaryRowIndex === rowIndex && selectedExpensePrimary && selectedExpenseSecondaryCategories.length > 0 && (
                            <div className="subcategory-panel">
                              <div className="subcategory-grid">
                                {selectedExpenseSecondaryCategories.map((category) => (
                                  <button
                                    key={`${selectedExpensePrimary}-${category.id}-${category.name}`}
                                    className={`subcat-btn ${selectedCategoryId === category.id ? 'active' : ''}`}
                                    onClick={() => setSelectedCategoryId(category.id)}
                                  >
                                    <span className="subcat-icon">{pickCategoryIcon(category.name)}</span>
                                    <span>{category.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="category-grid income-category-grid">
                      {incomeDisplayCategories.map((category) => (
                        <button
                          key={category.id}
                          className={`cat-btn ${selectedCategoryId === category.id ? 'active' : ''}`}
                          onClick={() => setSelectedCategoryId(category.id)}
                        >
                          <span className="cat-icon">{pickCategoryIcon(category.name)}</span>
                          <span>{category.name}</span>
                        </button>
                      ))}
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="entry-bottom">
              <div className="meta-line capsule-line">
                <button type="button" className="meta-pill" onClick={() => openEntryFieldPicker('book')}>
                  <WalletOutlined />
                  <span>{entryBookName}</span>
                </button>
                <button type="button" className="meta-pill" onClick={() => openEntryFieldPicker('time')}>
                  <AlertOutlined />
                  <span>{dayjs(entryOccurTime).format('M月D日 HH:mm')}</span>
                </button>
                <button type="button" className="meta-pill" onClick={() => openEntryFieldPicker('account')}>
                  <BankOutlined />
                  <span>
                  {flowType === 'transfer'
                    ? `转出：${selectedTransferOutAccount?.name ?? '未选择'}`
                    : `账户：${selectedEntryAccount?.name ?? '默认账户'}`}
                  </span>
                </button>
                <button type="button" className="meta-pill" onClick={() => openEntryFieldPicker('reimburse')}>
                  <TagsOutlined />
                  <span>
                  {flowType === 'transfer'
                    ? `转入：${selectedTransferInAccount?.name ?? '未选择'}`
                    : flowType === 'expense'
                      ? `报销/优惠：${entryReimburseText}`
                      : '报销/优惠：普通'}
                  </span>
                </button>
              </div>

              <div className="amount-box">
                <div className="amount-head">
                  <span className="amount-caption">
                    {flowType === 'expense' ? '支出金额' : flowType === 'income' ? '收入金额' : '转账金额'}
                  </span>
                  <span className="expr-result">{amountExpr || '点击键盘输入金额'}</span>
                </div>
                <div className={`expr-text expr-text-${flowType}`}>¥{amount.toFixed(2)}</div>
              </div>

              <div className="keypad">
                {calcKeypad.map((k) => (
                  <button
                    key={k}
                    className={`key-btn ${'+-*/'.includes(k) ? 'key-btn-op' : ''}`}
                    onClick={() => setAmountExpr((prev) => normalizeExpr(`${prev}${k}`))}
                  >
                    {k === '*' ? '×' : k === '/' ? '÷' : k}
                  </button>
                ))}
                <button className="key-btn wide key-btn-muted" onClick={() => setAmountExpr((x) => x.slice(0, -1))}>
                  退格
                </button>
                <button className="key-btn zero key-btn-muted" onClick={() => setAmountExpr('')}>
                  清空
                </button>
                <Button
                  type="primary"
                  className="done-btn"
                  loading={saveMutation.isPending}
                  disabled={!canSubmit}
                  onClick={handleSubmitEntry}
                >
                  完成
                </Button>
              </div>
            </div>
          </>
          )}
        </section>
      )}

      <Modal
        open={entryFieldPicker !== null}
        footer={null}
        onCancel={() => setEntryFieldPicker(null)}
        centered
        width={420}
        destroyOnClose
      >
        <div className="entry-picker-modal">
          <div className="entry-picker-title">
            {entryFieldPicker === 'category'
              ? '选择分类'
              : entryFieldPicker === 'amount'
                ? '修改金额'
                : entryFieldPicker === 'account'
                  ? '选择账户'
                : entryFieldPicker === 'time'
                  ? '选择时间'
                  : entryFieldPicker === 'book'
                    ? '选择账本'
                    : '选择报销/优惠'}
          </div>

          {entryFieldPicker === 'category' && (
            <div className="entry-picker-body">
              {flowType === 'expense' ? (
                <div className="entry-picker-groups">
                  {expenseCategoryGroups.map((group) => {
                    const groupItems = expenseSecondaryCategoryMap.get(group.name) ?? []
                    if (!groupItems.length) return null
                    return (
                      <div key={group.name} className="entry-picker-group">
                        <div className="entry-picker-group-label">{group.name}</div>
                        <div className="entry-picker-chip-grid">
                          {groupItems.map((category) => (
                            <button
                              key={`picker-${group.name}-${category.id}`}
                              type="button"
                              className={`entry-picker-chip ${selectedCategoryId === category.id ? 'active' : ''}`}
                              onClick={() => {
                                setSelectedExpensePrimary(group.name)
                                setSelectedCategoryId(category.id)
                                setEntryFieldPicker(null)
                              }}
                            >
                              <span className="entry-picker-chip-icon">{pickCategoryIcon(category.name)}</span>
                              <span>{category.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="entry-picker-chip-grid income">
                  {incomeDisplayCategories.map((category) => (
                    <button
                      key={`picker-income-${category.id}`}
                      type="button"
                      className={`entry-picker-chip ${selectedCategoryId === category.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedCategoryId(category.id)
                        setEntryFieldPicker(null)
                      }}
                    >
                      <span className="entry-picker-chip-icon">{pickCategoryIcon(category.name)}</span>
                      <span>{category.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {entryFieldPicker === 'amount' && (
            <div className="entry-picker-body amount">
              <Input
                autoFocus
                value={entryAmountDraft}
                onChange={(event) => setEntryAmountDraft(normalizeExpr(event.target.value))}
                placeholder="输入金额，如 11 或 11.50"
                className="entry-picker-input"
                onPressEnter={applyEntryAmountDraft}
              />
              <div className="entry-picker-actions">
                <Button onClick={() => setEntryFieldPicker(null)}>取消</Button>
                <Button type="primary" onClick={applyEntryAmountDraft}>
                  确认
                </Button>
              </div>
            </div>
          )}

          {entryFieldPicker === 'account' && (
            <div className="entry-picker-body">
              <div className="entry-picker-list">
                {allAccounts.map((account) => (
                  <button
                    key={`picker-account-${account.id}`}
                    type="button"
                    className={`entry-picker-row ${selectedEntryAccountId === account.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedEntryAccountId(account.id)
                      setEntryFieldPicker(null)
                    }}
                  >
                    <span className="entry-picker-row-main">
                      <span className="entry-picker-row-icon">{resolveAccountBadge(account.name, account.type)}</span>
                      <span>{account.name}</span>
                    </span>
                    <b>{Number(account.initialBalance ?? 0).toFixed(2)}</b>
                  </button>
                ))}
              </div>
            </div>
          )}

          {entryFieldPicker === 'time' && (
            <div className="entry-picker-body amount">
              <DatePicker
                locale={zhCN.DatePicker}
                showTime={{ format: 'HH:mm' }}
                format="M月D日 HH:mm"
                value={dayjs(entryOccurTime)}
                onChange={(value) => {
                  if (!value) return
                  setEntryOccurTime(value.format('YYYY-MM-DDTHH:mm:ss'))
                }}
                className="entry-picker-datetime"
              />
              <div className="entry-picker-actions">
                <Button onClick={() => setEntryOccurTime(dayjs().format('YYYY-MM-DDTHH:mm:ss'))}>现在</Button>
                <Button type="primary" onClick={() => setEntryFieldPicker(null)}>
                  完成
                </Button>
              </div>
            </div>
          )}

          {entryFieldPicker === 'book' && (
            <div className="entry-picker-body">
              <div className="entry-picker-list">
                {bookOptions.map((book) => (
                  <button
                    key={`picker-book-${book}`}
                    type="button"
                    className={`entry-picker-row ${entryBookName === book ? 'active' : ''}`}
                    onClick={() => {
                      setEntryBookName(book)
                      setEntryFieldPicker(null)
                    }}
                  >
                    <span className="entry-picker-row-main">
                      <span className="entry-picker-row-icon">
                        <WalletOutlined />
                      </span>
                      <span>{book}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {entryFieldPicker === 'reimburse' && (
            <div className="entry-picker-body">
              <div className="entry-picker-list">
                {[
                  { key: 'normal', label: '不报销' },
                  { key: 'reimburse', label: '报销' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`entry-picker-row ${entryReimburseMode === item.key ? 'active' : ''}`}
                    onClick={() => {
                      setEntryReimburseMode(item.key as 'normal' | 'reimburse')
                      setEntryFieldPicker(null)
                    }}
                  >
                    <span className="entry-picker-row-main">
                      <span className="entry-picker-row-icon">
                        <TagsOutlined />
                      </span>
                      <span>{item.label}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <input
        ref={importInputRef}
        type="file"
        accept=".xls,.xlsx,.csv"
        className="bill-import-input"
        onChange={handleImportInputChange}
      />

      <Modal open={settingsOpen} footer={null} onCancel={() => setSettingsOpen(false)} centered width={640} destroyOnClose>
        <div className="settings-menu">
          <div className="settings-panel">
            <div className="settings-panel-header">
              <div>
                <div className="settings-panel-title">账号与日报</div>
                <div className="settings-panel-desc">登录信息、邮箱、时区和日报发送设置</div>
              </div>
              <span className="settings-user-login">{settingsDraft.login || authUser?.login || '当前账号'}</span>
            </div>

            <div className="settings-form-grid">
              <label className="settings-field">
                <span>昵称</span>
                <Input
                  value={settingsDraft.displayName}
                  placeholder="请输入昵称"
                  onChange={(event) => setSettingsDraft((current) => ({ ...current, displayName: event.target.value }))}
                />
              </label>
              <label className="settings-field">
                <span>邮箱</span>
                <Input
                  value={settingsDraft.email}
                  placeholder="用于接收日报"
                  onChange={(event) => setSettingsDraft((current) => ({ ...current, email: event.target.value }))}
                />
              </label>
              <label className="settings-field">
                <span>时区</span>
                <Input
                  value={settingsDraft.timezone}
                  placeholder="Asia/Shanghai"
                  onChange={(event) => setSettingsDraft((current) => ({ ...current, timezone: event.target.value }))}
                />
              </label>
              <label className="settings-field">
                <span>发送时间</span>
                <Input
                  value={settingsDraft.reportSendTime}
                  placeholder="08:00"
                  onChange={(event) => setSettingsDraft((current) => ({ ...current, reportSendTime: event.target.value }))}
                />
              </label>
            </div>

            <div className="settings-switch-row">
              <div className="settings-switch-copy">
                <b>开启记账日报</b>
                <small>每天按你的时区和发送时间投递到账户邮箱</small>
              </div>
              <Switch
                checked={settingsDraft.reportEnabled}
                onChange={(checked) => setSettingsDraft((current) => ({ ...current, reportEnabled: checked }))}
              />
            </div>

            <div className="settings-frequency-row">
              <span>频率</span>
              <Segmented
                options={[{ label: '每天', value: 'DAILY' }]}
                value={settingsDraft.reportFrequency}
                onChange={(value) => setSettingsDraft((current) => ({ ...current, reportFrequency: String(value) }))}
              />
              <Button type="primary" onClick={handleSaveSettings} loading={updateProfileMutation.isPending}>
                保存设置
              </Button>
            </div>

            <div className="settings-action-row">
              <Button className="settings-action-btn" onClick={() => sendTestEmailMutation.mutate()} loading={sendTestEmailMutation.isPending}>
                测试邮件
              </Button>
              <Button className="settings-action-btn primary" onClick={() => sendDailyReportNowMutation.mutate()} loading={sendDailyReportNowMutation.isPending}>
                手动发送日报
              </Button>
            </div>
          </div>

          <button type="button" className="settings-item" onClick={handleResync}>
            <span className="settings-item-icon mint">
              <CloudSyncOutlined />
            </span>
            <span className="settings-item-main">
              <b>重新云同步</b>
              <small>清除本地缓存，重新获取数据</small>
            </span>
          </button>

          <div className="settings-group">
            <button type="button" className="settings-item" onClick={() => importInputRef.current?.click()} disabled={importingBill}>
              <span className="settings-item-icon blue">
                <ImportOutlined />
              </span>
              <span className="settings-item-main">
                <b>{importingBill ? '账单导入中...' : '账单导入'}</b>
                <small>从文件导入账单数据</small>
              </span>
            </button>

            <button type="button" className="settings-item" onClick={handleExportBill} disabled={exportingBill}>
              <span className="settings-item-icon orange">
                <ExportOutlined />
              </span>
              <span className="settings-item-main">
                <b>{exportingBill ? '账单导出中...' : '账单导出'}</b>
                <small>导出账单为 Excel 文件</small>
              </span>
            </button>

            <button type="button" className="settings-item" onClick={handleDownloadTemplate}>
              <span className="settings-item-icon cyan">
                <DownloadOutlined />
              </span>
              <span className="settings-item-main">
                <b>账单模板下载</b>
              <small>下载 Excel 导入模板</small>
            </span>
          </button>
        </div>

          <div className="settings-panel">
            <div className="settings-panel-header">
              <div>
                <div className="settings-panel-title">系统消息</div>
                <div className="settings-panel-desc">导入结果、日报发送结果和系统提醒</div>
              </div>
              <Button
                type="text"
                size="small"
                onClick={() => markAllMessagesReadMutation.mutate()}
                loading={markAllMessagesReadMutation.isPending}
              >
                全部已读{unreadCountQuery.data ? ` (${unreadCountQuery.data})` : ''}
              </Button>
            </div>

            <div className="settings-message-toolbar">
              <Segmented
                size="small"
                options={[
                  { label: '全部', value: 'all' },
                  { label: `未读${unreadCountQuery.data ? ` (${unreadCountQuery.data})` : ''}`, value: 'unread' },
                ]}
                value={messageFilter}
                onChange={(value) => setMessageFilter(value as 'all' | 'unread')}
              />
            </div>

            <div className="settings-message-list">
              {visibleMessages.length ? (
                visibleMessages.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`settings-message-item ${item.status === 'UNREAD' ? 'unread' : ''}`}
                    onClick={() => {
                      handleOpenMessage(item).catch((error) => message.error(readErrorMessage(error)))
                    }}
                  >
                    <div className="settings-message-head">
                      <b>{item.title}</b>
                      {item.status === 'UNREAD' && <span className="settings-message-badge">未读</span>}
                    </div>
                    <div className="settings-message-content">{item.content}</div>
                    <div className="settings-message-time">{dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}</div>
                  </button>
                ))
              ) : (
                <div className="settings-message-empty">{messageFilter === 'unread' ? '暂无未读消息' : '暂无系统消息'}</div>
              )}
            </div>
          </div>

          <button type="button" className="settings-item ghost" onClick={handleLogoutClick}>
            <span className="settings-item-main">
              <b>退出登录</b>
              <small>返回登录页</small>
            </span>
          </button>
        </div>
      </Modal>

      <Modal
        open={importConfirmOpen}
        footer={null}
        centered
        onCancel={() => setImportConfirmOpen(false)}
        width={560}
        destroyOnClose
      >
        <div className="import-confirm-modal">
          <div className="import-confirm-title">确认导入</div>
          <div className="import-confirm-text">
            已识别为{importFormatLabel ? `「${importFormatLabel}」` : '账单文件'}，共选择 {selectedImportIds.length} 条账单，是否确认导入？
          </div>
          {importMissingAccounts.length > 0 && (
            <div className="import-confirm-account-box">
              <div className="import-confirm-account-title">将自动添加到资产中的账户</div>
              <div className="import-confirm-account-list">
                {importMissingAccounts.map((account) => (
                  <div key={account.name} className="import-confirm-account-item">
                    <span>{account.name}</span>
                    <small>{formatAccountTypeLabel(account.type)}</small>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="import-confirm-actions">
            <Button onClick={() => setImportConfirmOpen(false)}>取消</Button>
            <Button type="primary" loading={committingImport} onClick={commitSelectedImport}>
              确认导入
            </Button>
          </div>
        </div>
      </Modal>

      <Drawer
        open={!!statsCategoryPanel}
        onClose={() => {
          setStatsCategoryPanel(null)
          setStatsDetailRecordId(undefined)
        }}
        placement="right"
        width={430}
        closeIcon={<CloseOutlined />}
        title={statsCategoryPanel ? `${statsCategoryPanel.kind === 'expense' ? '支出' : '收入'} - ${statsCategoryPanel.categoryName}` : ''}
        className="stats-category-drawer"
      >
        <div className="stats-category-drawer-body">
          {statsCategoryPanelGroups.length ? (
            statsCategoryPanelGroups.map((group) => (
              <section key={`${group.label}-${group.weekday}`} className="stats-category-day-group">
                <header className="stats-category-day-head">
                  <div className="stats-category-day-title">
                    {group.label} {group.weekday}
                  </div>
                  <div className="stats-category-day-summary">
                    <span>
                      收入 <b className="income">{group.income.toFixed(2)}</b>
                    </span>
                    <span>
                      支出 <b className="expense">{group.expense.toFixed(2)}</b>
                    </span>
                  </div>
                </header>
                <div className="stats-category-day-list">
                  {group.records.map((record) => (
                    <button
                      key={record.id}
                      type="button"
                      className="stats-category-record"
                      onClick={() => setStatsDetailRecordId(record.id)}
                    >
                      <div className="stats-category-record-left">
                        <div className="stats-category-record-icon">
                          {pickCategoryIcon(statsCategoryPanel?.categoryName ?? categoryMap.get(record.categoryId ?? -1) ?? record.type)}
                        </div>
                        <div className="stats-category-record-copy">
                          <div className="stats-category-record-title">
                            {statsCategoryPanel?.categoryName}
                            {record.note ? `-${record.note}` : ''}
                          </div>
                          <div className="stats-category-record-sub">
                            {dayjs(record.occurTime).format('HH:mm')} {accountMap.get(record.accountId)?.name ?? '默认账户'}
                          </div>
                        </div>
                      </div>
                      <div className={`stats-category-record-amount ${record.type === 'income' ? 'income' : 'expense'}`}>
                        {record.type === 'income' ? '+' : '-'}
                        {Number(record.amount).toFixed(2)}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <EmptyState text="当前统计区间暂无相关记录" compact />
          )}
        </div>
      </Drawer>

      <Modal
        open={!!statsDetailRecord}
        onCancel={() => setStatsDetailRecordId(undefined)}
        footer={null}
        centered
        width={560}
        destroyOnClose
        className="stats-record-detail-modal"
      >
        <BillDetail
          selectedTransaction={statsDetailRecord}
          categoryName={statsDetailRecord ? categoryMap.get(statsDetailRecord.categoryId ?? -1) ?? statsDetailRecord.type : ''}
          accountName={statsDetailRecord ? accountMap.get(statsDetailRecord.accountId)?.name ?? '默认账户' : ''}
          accounts={allAccounts}
          categories={categoriesQuery.data ?? []}
          refundSummaryMap={buildRefundSummaryMap(statsRecords)}
          excludeFromStats={false}
          setExcludeFromStats={() => undefined}
          excludeFromBudget={false}
          setExcludeFromBudget={() => undefined}
          emptyText="请选择一条流水"
          onDeleted={() => setStatsDetailRecordId(undefined)}
        />
      </Modal>
    </div>
  )
}

function StatCell({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'expense' | 'income' | 'balance'
}) {
  return (
    <div className="stat-cell">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone}`}>{Number(value).toFixed(2)}</div>
    </div>
  )
}

function AssetOverviewCard({
  account,
  detailMode,
  onChangeMode,
}: {
  account: Account
  detailMode: 'normal' | 'reconcile'
  onChangeMode: (mode: 'normal' | 'reconcile') => void
}) {
  const raw = Number(account.initialBalance ?? 0)
  const isDebt = account.type === 'credit_card' || account.type === 'debt' || raw < 0
  const debtValue = raw < 0 ? Math.abs(raw) : 0

  return (
    <div className="asset-overview-card">
      <div className="asset-overview-head">
        <div className="asset-overview-title-wrap">
          <div className="asset-overview-avatar">{account.name.slice(0, 1)}</div>
          <div>
            <div className="asset-overview-title">{account.name}</div>
            <div className="asset-overview-sub">{isDebt ? '信用卡' : '账户'}</div>
          </div>
        </div>
        <button type="button" className="asset-overview-more">
          <EllipsisOutlined />
        </button>
      </div>
      <div className={`asset-overview-balance ${isDebt ? 'debt' : ''}`}>
        <div className="asset-overview-balance-label">{isDebt ? '剩余欠款' : '账户余额'}</div>
        <div className="asset-overview-balance-value">¥{(isDebt ? debtValue : raw).toFixed(2)}</div>
      </div>
      <div className="asset-overview-dual">
        <div className="asset-overview-meta-item">
          <span className="asset-overview-meta-label">出账日</span>
          <span className="asset-overview-meta-value">未设置</span>
        </div>
        <div className="asset-overview-meta-item">
          <span className="asset-overview-meta-label">还款日</span>
          <span className="asset-overview-meta-value">未设置</span>
        </div>
      </div>
      <div className="asset-overview-mode">
        <button type="button" className={detailMode === 'normal' ? 'active' : ''} onClick={() => onChangeMode('normal')}>
          普通模式
        </button>
        <button type="button" className={detailMode === 'reconcile' ? 'active' : ''} onClick={() => onChangeMode('reconcile')}>
          对账模式
        </button>
      </div>
    </div>
  )
}

function StatsSide({
  statsTab,
  setStatsTab,
  statsAnchor,
  setStatsAnchor,
  customRange,
  setCustomRange,
  statsMonthText,
  summary,
  showStatsMore,
  setShowStatsMore,
  books,
  selectedBooks,
  onToggleBook,
  onClearBooks,
}: {
  statsTab: StatsTab
  setStatsTab: (v: StatsTab) => void
  statsAnchor: Dayjs
  setStatsAnchor: (v: Dayjs) => void
  customRange: [Dayjs, Dayjs]
  setCustomRange: (v: [Dayjs, Dayjs]) => void
  statsMonthText: string
  summary: { expense: number; income: number; balance: number }
  showStatsMore: boolean
  setShowStatsMore: (v: boolean) => void
  books: string[]
  selectedBooks: string[]
  onToggleBook: (book: string) => void
  onClearBooks: () => void
}) {
  return (
    <div className="stats-side-stack">
      <div className="left-card">
        <div className="tab-row">
          <button className={`tab ${statsTab === 'month' ? 'active' : ''}`} onClick={() => setStatsTab('month')}>
            月统计
          </button>
          <button className={`tab ${statsTab === 'year' ? 'active' : ''}`} onClick={() => setStatsTab('year')}>
            年统计
          </button>
          <button className={`tab ${statsTab === 'custom' ? 'active' : ''}`} onClick={() => setStatsTab('custom')}>
            自定义
          </button>
        </div>

        {statsTab === 'custom' ? (
          <div className="custom-picker-wrap">
            <Checkbox checked>选择日期范围</Checkbox>
            <RangePicker
              locale={zhCN.DatePicker}
              value={customRange}
              onChange={(values) => {
                if (values && values[0] && values[1]) {
                  setCustomRange([values[0], values[1]])
                }
              }}
              allowClear={false}
              format="YYYY年M月D日"
            />
          </div>
        ) : (
          <div className="month-picker">
            <button
              onClick={() =>
                setStatsAnchor(statsTab === 'year' ? statsAnchor.subtract(1, 'year') : statsAnchor.subtract(1, 'month'))
              }
            >
              {'<'}
            </button>
            <span>{statsMonthText}</span>
            <button
              onClick={() =>
                setStatsAnchor(statsTab === 'year' ? statsAnchor.add(1, 'year') : statsAnchor.add(1, 'month'))
              }
            >
              {'>'}
            </button>
          </div>
        )}
      </div>

      <div className={`left-card stats-summary-card ${showStatsMore ? 'expanded' : ''}`}>
        <div className="summary-grid">
          <StatCell label="支出" value={summary.expense} tone="expense" />
          <StatCell label="收入" value={summary.income} tone="income" />
          <StatCell label="结余" value={summary.balance} tone="balance" />
        </div>
        <div className="stats-more-switch" onClick={() => setShowStatsMore(!showStatsMore)}>
          {showStatsMore ? '收起详情' : '查看更多'} <DownOutlined className={showStatsMore ? 'arrow-open' : 'arrow-close'} />
        </div>
        {showStatsMore && (
          <div className="stats-more-expand">
            <div className="stats-more-card">
              <div className="stats-more-title">📊 日均统计</div>
              <div className="stats-more-line">
                <span>日均支出</span>
                <b>{(summary.expense / Math.max(1, dayjs().date())).toFixed(2)}</b>
              </div>
              <div className="stats-more-line">
                <span>日均收入</span>
                <b>{(summary.income / Math.max(1, dayjs().date())).toFixed(2)}</b>
              </div>
              <div className="stats-more-line">
                <span>日均结余</span>
                <b>{(summary.balance / Math.max(1, dayjs().date())).toFixed(2)}</b>
              </div>
            </div>

            <div className="stats-more-card">
              <div className="stats-more-title">💰 资金往来</div>
              {['转账', '还款', '收款', '应付/借入', '应收/借出', '手续费'].map((k) => (
                <div className="stats-more-line" key={k}>
                  <span>{k}</span>
                  <b>0.00</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="left-card stats-book-card">
        <div className="stats-book-header">
          <span>统计账本</span>
          <a onClick={onClearBooks}>取消全选</a>
        </div>
        {books.map((book) => {
          const checked = selectedBooks.includes(book)
          return (
            <button key={book} type="button" className={`stats-book-item ${checked ? 'active' : ''}`} onClick={() => onToggleBook(book)}>
              <CheckSquareFilled style={{ color: checked ? '#39ae8d' : '#c8d1dc' }} />
              <span>{book}</span>
            </button>
          )
        })}
      </div>

    </div>
  )
}

function StatsMainLeft({
  trend,
  expenseRows,
  incomeRows,
  categoryView,
  onToggleSecondary,
  onSelectCategory,
}: {
  trend: Array<{ key: string; expense: number; income: number }>
  expenseRows: CategoryRow[]
  incomeRows: CategoryRow[]
  categoryView: StatsCategoryView
  onToggleSecondary: (kind: 'expense' | 'income') => void
  onSelectCategory: (row: CategoryRow, kind: 'expense' | 'income') => void
}) {
  return (
    <div className="stats-main-grid">
      <TrendCard trend={trend} />

      <div className="stats-pair-grid">
        <div className="stats-row-card">
          <div className="stats-card-head">
            <div className="stats-card-title">支出分类</div>
            <label className="stats-sub-toggle">
              <Checkbox checked={categoryView.expenseSecondary} onChange={() => onToggleSecondary('expense')} />
              <span>二级分类</span>
            </label>
          </div>
          {expenseRows.length ? <CategoryDonut rows={expenseRows} /> : <EmptyState text="暂无数据" compact />}
        </div>

        <div className="stats-row-card stats-detail-card">
          <div className="stats-card-title">支出明细</div>
          {expenseRows.length ? (
            <CategoryDetailList rows={expenseRows} kind="expense" onRowClick={(row) => onSelectCategory(row, 'expense')} />
          ) : (
            <EmptyState text="暂无支出记录" compact />
          )}
        </div>
      </div>

      <div className="stats-pair-grid">
        <div className="stats-row-card">
          <div className="stats-card-head">
            <div className="stats-card-title">收入分类</div>
            <label className="stats-sub-toggle">
              <Checkbox checked={categoryView.incomeSecondary} onChange={() => onToggleSecondary('income')} />
              <span>二级分类</span>
            </label>
          </div>
          {incomeRows.length ? <CategoryDonut rows={incomeRows} /> : <EmptyState text="暂无数据" compact />}
        </div>

        <div className="stats-row-card stats-detail-card">
          <div className="stats-card-title">收入明细</div>
          {incomeRows.length ? (
            <CategoryDetailList rows={incomeRows} kind="income" onRowClick={(row) => onSelectCategory(row, 'income')} />
          ) : (
            <EmptyState text="暂无收入记录" compact />
          )}
        </div>
      </div>
    </div>
  )
}

function StatsCustomMain({
  trend,
  expenseRows,
  incomeRows,
  categoryView,
  onToggleSecondary,
  onSelectCategory,
}: {
  trend: Array<{ key: string; expense: number; income: number }>
  expenseRows: CategoryRow[]
  incomeRows: CategoryRow[]
  categoryView: StatsCategoryView
  onToggleSecondary: (kind: 'expense' | 'income') => void
  onSelectCategory: (row: CategoryRow, kind: 'expense' | 'income') => void
}) {
  return (
    <div className="stats-custom-main-grid">
      <TrendCard trend={trend} className="stats-custom-trend-card" />

      <div className="stats-row-card">
        <div className="stats-card-head">
          <div className="stats-card-title">支出分类</div>
          <label className="stats-sub-toggle">
            <Checkbox checked={categoryView.expenseSecondary} onChange={() => onToggleSecondary('expense')} />
            <span>二级分类</span>
          </label>
        </div>
        {expenseRows.length ? <CategoryDonut rows={expenseRows} /> : <EmptyState text="暂无数据" compact />}
      </div>

      <div className="stats-row-card stats-detail-card">
        <div className="stats-card-title">支出明细</div>
        {expenseRows.length ? (
          <CategoryDetailList rows={expenseRows} kind="expense" onRowClick={(row) => onSelectCategory(row, 'expense')} />
        ) : (
          <EmptyState text="暂无支出记录" compact />
        )}
      </div>

      <div className="stats-row-card">
        <div className="stats-card-head">
          <div className="stats-card-title">收入分类</div>
          <label className="stats-sub-toggle">
            <Checkbox checked={categoryView.incomeSecondary} onChange={() => onToggleSecondary('income')} />
            <span>二级分类</span>
          </label>
        </div>
        {incomeRows.length ? <CategoryDonut rows={incomeRows} /> : <EmptyState text="暂无数据" compact />}
      </div>

      <div className="stats-row-card stats-detail-card">
        <div className="stats-card-title">收入明细</div>
        {incomeRows.length ? (
          <CategoryDetailList rows={incomeRows} kind="income" onRowClick={(row) => onSelectCategory(row, 'income')} />
        ) : (
          <EmptyState text="暂无收入记录" compact />
        )}
      </div>
    </div>
  )
}

function TrendCard({
  trend,
  className = '',
}: {
  trend: Array<{ key: string; expense: number; income: number }>
  className?: string
}) {
  const maxValue = Math.max(0, ...trend.flatMap((item) => [item.income, item.expense]))
  const yAxisMax = maxValue > 0 ? Math.ceil(maxValue / 300) * 300 : 300
  return (
    <div className={`stats-trend-card ${className}`.trim()}>
      <div className="stats-card-title">收支趋势</div>
      <ReactECharts
        className="stats-trend-echart"
        style={{ height: '100%', width: '100%' }}
        autoResize
        option={{
          animation: true,
          animationDuration: 380,
          animationDurationUpdate: 320,
          animationEasing: 'cubicOut',
          animationEasingUpdate: 'cubicOut',
          grid: { top: 18, left: 42, right: 18, bottom: 30, containLabel: false },
          tooltip: {
            trigger: 'axis',
            backgroundColor: '#fff',
            borderWidth: 0,
            padding: [14, 18],
            textStyle: {
              color: '#4b5563',
              fontSize: 13,
            },
            extraCssText:
              'border-radius:16px;box-shadow:0 18px 36px rgba(15,23,42,0.12);',
            axisPointer: {
              type: 'line',
              lineStyle: {
                color: '#d2d8e1',
                width: 1.5,
              },
            },
            formatter: (params: Array<{ axisValueLabel: string; seriesName: string; value: number; color: string }>) => {
              const incomeValue = params.find((item) => item.seriesName === '收入')?.value ?? 0
              const expenseValue = params.find((item) => item.seriesName === '支出')?.value ?? 0
              const balanceValue = incomeValue - expenseValue
              const title = params[0]?.axisValueLabel ?? ''
              return [
                `<div class="trend-tooltip-title">${title}</div>`,
                `<div class="trend-tooltip-row"><span class="trend-tooltip-dot income"></span><span>收入</span><b>+${incomeValue.toFixed(2)}</b></div>`,
                `<div class="trend-tooltip-row"><span class="trend-tooltip-dot expense"></span><span>支出</span><b>-${expenseValue.toFixed(2)}</b></div>`,
                `<div class="trend-tooltip-row"><span class="trend-tooltip-dot balance"></span><span>结余</span><b>${balanceValue >= 0 ? '+' : ''}${balanceValue.toFixed(2)}</b></div>`,
              ].join('')
            },
          },
          xAxis: {
            type: 'category',
            boundaryGap: false,
            data: trend.map((x) => x.key),
            axisTick: { show: false },
            axisLine: {
              lineStyle: {
                color: '#9aa5b5',
                width: 1.2,
              },
            },
            axisLabel: {
              color: '#687385',
              fontSize: 12,
              margin: 12,
              formatter: (value: string) => {
                if (/^\d{2}\/\d{2}$/.test(value)) return `${Number(value.split('/')[1])}日`
                return value
              },
            },
          },
          yAxis: {
            type: 'value',
            min: 0,
            max: yAxisMax,
            interval: yAxisMax / 4,
            splitLine: { show: false },
            axisTick: { show: false },
            axisLine: {
              show: true,
              lineStyle: {
                color: '#9aa5b5',
                width: 1.2,
              },
            },
            axisLabel: {
              color: '#687385',
              fontSize: 12,
              margin: 8,
            },
          },
          legend: {
            right: 6,
            top: 0,
            itemWidth: 10,
            itemHeight: 10,
            icon: 'circle',
            textStyle: {
              color: '#687385',
              fontSize: 12,
            },
            data: ['收入', '支出'],
          },
          series: [
            {
              name: '收入',
              type: 'line',
              smooth: true,
              showSymbol: false,
              symbol: 'circle',
              symbolSize: 8,
              data: trend.map((x) => x.income),
              lineStyle: {
                width: 4,
                color: '#48b59e',
              },
              itemStyle: {
                color: '#48b59e',
                borderColor: '#fff',
                borderWidth: 2,
              },
              areaStyle: {
                color: {
                  type: 'linear',
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: 'rgba(72,181,158,0.28)' },
                    { offset: 1, color: 'rgba(72,181,158,0.03)' },
                  ],
                },
              },
            },
            {
              name: '支出',
              type: 'line',
              smooth: true,
              showSymbol: false,
              data: trend.map((x) => x.expense),
              symbol: 'circle',
              symbolSize: 8,
              lineStyle: {
                width: 4,
                color: '#ff5b57',
              },
              itemStyle: {
                color: '#ff5b57',
                borderColor: '#fff',
                borderWidth: 2,
              },
            },
          ],
        }}
      />
    </div>
  )
}

function StatsReportPanel({
  rows,
  statsTab,
}: {
  rows: Array<{ label: string; income: number; expense: number; balance: number }>
  statsTab: StatsTab
}) {
  return (
    <div className="report-panel">
      <div className="report-head">
        <div className="report-title">{statsTab === 'year' ? '月报表' : '日报表'}</div>
        <span className="report-count">{rows.length}条</span>
      </div>
      <div className="report-table-head">
        <span>日期</span>
        <span>收入</span>
        <span>支出</span>
        <span>结余</span>
      </div>
      <div className="report-table-body">
        {rows.map((row) => (
          <div key={row.label} className="report-row">
            <span>{row.label}</span>
            <span>{row.income ? `+${row.income.toFixed(2)}` : '-'}</span>
            <span className={row.expense ? 'expense' : ''}>{row.expense ? `-${row.expense.toFixed(2)}` : '-'}</span>
            <span className={row.balance >= 0 ? 'income' : 'expense'}>
              {row.balance >= 0 ? '+' : ''}
              {row.balance.toFixed(2)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

type CategoryRow = {
  id: number
  categoryIds: number[]
  name: string
  amount: number
  percent: number
  count: number
}

function CategoryDonut({ rows }: { rows: CategoryRow[] }) {
  return (
    <div className="cat-donut-wrap">
      <ReactECharts
        className="cat-donut-chart"
        autoResize
        style={{ height: 150, width: 180 }}
        option={{
          animation: true,
          animationDuration: 320,
          animationDurationUpdate: 280,
          tooltip: {
            trigger: 'item',
            appendToBody: true,
            confine: false,
            extraCssText: 'z-index: 9999;',
            formatter: (params: { name: string; value: number; percent: number }) =>
              `${params.name}<br/>金额：${params.value.toFixed(2)}<br/>占比：${params.percent.toFixed(1)}%`,
          },
          series: [
            {
              type: 'pie',
              radius: ['42%', '70%'],
              label: { show: false },
              labelLine: { show: false },
              data: rows.map((x) => ({ name: x.name, value: x.amount })),
            },
          ],
        }}
      />
      <div className="cat-legend">
        {rows.map((row) => (
          <div key={row.name} className="cat-legend-line">
            <span>{row.name}</span>
            <span>
              -{row.amount.toFixed(2)} {row.percent.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CategoryDetailList({
  rows,
  kind = 'expense',
  onRowClick,
}: {
  rows: CategoryRow[]
  kind?: 'expense' | 'income'
  onRowClick?: (row: CategoryRow) => void
}) {
  return (
    <div className="cat-detail-list">
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          className={`cat-detail-row ${onRowClick ? 'clickable' : ''}`}
          onClick={() => onRowClick?.(row)}
        >
          <div>
            <div className="cat-detail-name">{row.name}</div>
            <div className="cat-detail-sub">{row.count}笔</div>
          </div>
          <div className={`cat-detail-val ${kind}`}>
            <div>{kind === 'income' ? '+' : '-'}{row.amount.toFixed(2)}</div>
            <div>{row.percent.toFixed(1)}%</div>
          </div>
        </button>
      ))}
    </div>
  )
}

function HomeSide({
  accounts,
  tags,
  selectedAssetAccountId,
  panelView,
  books,
  bookName,
  onSelectBookName,
  onCreateBookName,
  onRenameBookName,
  onSelectBookView,
  onSelectAssetAccount,
}: {
  accounts: Array<{ id: number; name: string; initialBalance: number; type?: string }>
  tags: string[]
  selectedAssetAccountId?: number
  panelView: 'book' | 'asset'
  books: string[]
  bookName: string
  onSelectBookName: (name: string) => void
  onCreateBookName: (name: string) => void
  onRenameBookName: (name: string) => void
  onSelectBookView: () => void
  onSelectAssetAccount: (id?: number, activate?: boolean) => void
}) {
  const total = accounts.reduce((sum, a) => sum + Number(a.initialBalance ?? 0), 0)
  const queryClient = useQueryClient()
  const [openSections, setOpenSections] = useState({ account: false, asset: false, tag: false })
  const [assetTab, setAssetTab] = useState<AssetTab>('fund')
  const [bookMenuOpen, setBookMenuOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null)
  const [draftName, setDraftName] = useState('')
  const [showTransferDebt, setShowTransferDebt] = useState(true)
  const [showFinance, setShowFinance] = useState(true)
  const [assetModalOpen, setAssetModalOpen] = useState(false)
  const [assetModalStep, setAssetModalStep] = useState<'pick' | 'form'>('pick')
  const [assetType, setAssetType] = useState<'fund' | 'credit' | 'reimburse'>('fund')
  const [assetName, setAssetName] = useState('')
  const [assetBind, setAssetBind] = useState('wechat')
  const [assetBalance, setAssetBalance] = useState('')
  const [assetCreditLimit, setAssetCreditLimit] = useState('')
  const [assetBillDay, setAssetBillDay] = useState('')
  const [assetRepayDay, setAssetRepayDay] = useState('')
  const [assetNote, setAssetNote] = useState('')
  const [assetIncludeInTotal, setAssetIncludeInTotal] = useState(true)
  const [assetGroupOpen, setAssetGroupOpen] = useState(true)
  const [hideAssetAccountList, setHideAssetAccountList] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const assetBodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (!menuRef.current) return
      if (!menuRef.current.contains(e.target as Node)) setBookMenuOpen(false)
    }
    if (bookMenuOpen) document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [bookMenuOpen])

  const createAccountMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: () => {
      message.success('账户创建成功')
      setAssetModalOpen(false)
      setAssetModalStep('pick')
      setAssetName('')
      setAssetBalance('')
      setAssetCreditLimit('')
      setAssetBillDay('')
      setAssetRepayDay('')
      setAssetNote('')
      setAssetIncludeInTotal(true)
      queryClient.invalidateQueries({ queryKey: ['accounts'] })
    },
    onError: (error) => message.error(readErrorMessage(error)),
  })

  const assetAccounts = useMemo(
    () =>
      accounts.filter((x) => {
        const type = x.type ?? 'cash'
        return priorityMap[assetTab].includes(type)
      }),
    [accounts, assetTab],
  )

  const assetTabCounts = useMemo(
    () => ({
      fund: accounts.filter((x) => priorityMap.fund.includes(x.type ?? 'cash')).length,
      reimburse: accounts.filter((x) => priorityMap.reimburse.includes(x.type ?? 'cash')).length,
      debt: accounts.filter((x) => priorityMap.debt.includes(x.type ?? 'cash')).length,
      finance: accounts.filter((x) => priorityMap.finance.includes(x.type ?? 'cash')).length,
    }),
    [accounts],
  )

  useEffect(() => {
    const root = assetBodyRef.current
    if (!root || !openSections.asset) {
      setHideAssetAccountList(false)
      return
    }

    const update = () => {
      const listArea = root.querySelector('.asset-list-area') as HTMLElement | null
      if (!listArea) {
        setHideAssetAccountList(false)
        return
      }

      const rootRect = root.getBoundingClientRect()
      const listRect = listArea.getBoundingClientRect()
      const availableHeight = rootRect.bottom - listRect.top
      setHideAssetAccountList(availableHeight < 150)
    }

    update()

    const observer = new ResizeObserver(update)
    observer.observe(root)

    return () => observer.disconnect()
  }, [openSections.asset, assetTab, assetGroupOpen, assetAccounts.length, selectedAssetAccountId])

  useEffect(() => {
    if (!accounts.length) {
      onSelectAssetAccount(undefined)
      return
    }
    if (!selectedAssetAccountId) {
      onSelectAssetAccount(accounts[0].id, false)
    }
  }, [accounts, onSelectAssetAccount, selectedAssetAccountId])

  function openCreateBook() {
    setDraftName('')
    setShowTransferDebt(true)
    setShowFinance(true)
    setModalMode('create')
    setBookMenuOpen(false)
  }

  function openEditBook() {
    setDraftName(bookName)
    setModalMode('edit')
    setBookMenuOpen(false)
  }

  function submitBook() {
    const name = draftName.trim()
    if (!name) {
      message.error('请输入账本名称')
      return
    }
    if (modalMode === 'create' && books.includes(name)) {
      message.error('账本名称已存在')
      return
    }
    if (modalMode === 'edit' && name !== bookName && books.includes(name)) {
      message.error('账本名称已存在')
      return
    }
    if (modalMode === 'create') {
      onCreateBookName(name)
    } else {
      onRenameBookName(name)
    }
    setModalMode(null)
    message.success(modalMode === 'create' ? '账本创建成功' : '账本已保存')
  }

  function openAssetCreate() {
    setAssetModalStep('pick')
    setAssetType('fund')
    setAssetName('')
    setAssetBind('wechat')
    setAssetBalance('')
    setAssetCreditLimit('')
    setAssetBillDay('')
    setAssetRepayDay('')
    setAssetNote('')
    setAssetIncludeInTotal(true)
    setAssetModalOpen(true)
  }

  function submitAsset() {
    const name = assetName.trim()
    if (!name) {
      message.error('请输入账户名称')
      return
    }
    const mappedType =
      assetType === 'fund'
        ? assetBind === 'wechat'
          ? 'wechat'
          : assetBind === 'alipay'
            ? 'alipay'
            : assetBind === 'bank'
              ? 'bank_card'
              : 'cash'
        : assetType === 'credit'
          ? 'credit_card'
          : 'reimburse'
    const initialBalance =
      assetType === 'credit'
        ? -Math.abs(parseAmount(assetBalance) || 0)
        : parseAmount(assetBalance) || 0
    createAccountMutation.mutate({ name, type: mappedType, initialBalance })
  }

  const sectionHeader = (
    key: 'account' | 'asset' | 'tag',
    title: string,
    count: number,
    icon: ReactNode,
    onAdd?: () => void,
  ) => (
    <button
      className="section-head"
      onClick={() => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))}
      type="button"
    >
      <div className="head-left">
        <span className="head-icon">{icon}</span>
        <span className="head-title">{title}</span>
        <span className="head-count">{count}</span>
      </div>
      <div className="head-right">
        <button
          type="button"
          className="head-icon-btn"
          onClick={(e) => {
            e.stopPropagation()
            onAdd?.()
          }}
        >
          <PlusOutlined />
        </button>
        <DownOutlined className={openSections[key] ? 'arrow-open' : 'arrow-close'} />
      </div>
    </button>
  )

  const expandedCount = Number(openSections.account) + Number(openSections.asset) + Number(openSections.tag)
  const assetGroupLabelMap: Record<AssetTab, string> = {
    fund: '账户',
    reimburse: '报销',
    debt: '信用卡',
    finance: '理财',
  }

  const resolveAssetBadge = (account: { name: string; type?: string }) => {
    const type = account.type ?? 'cash'
    const n = account.name
    if (n.includes('支付宝') || type === 'alipay') return { text: '支', cls: 'alipay' }
    if (n.includes('微信') || type === 'wechat') return { text: '微', cls: 'wechat' }
    if (type === 'bank_card' || n.includes('银行卡')) return { text: '银', cls: 'bank' }
    if (type === 'credit_card') return { text: '卡', cls: 'credit' }
    if (type === 'reimburse') return { text: '报', cls: 'reimburse' }
    return { text: '现', cls: 'cash' }
  }

  return (
    <>
      <div className="home-side-stack" data-expanded-count={expandedCount}>
        <div className={`left-card account-card ${openSections.account ? 'expanded' : 'collapsed'}`}>
          {sectionHeader('account', '账本', books.length, <WalletOutlined />, openCreateBook)}
          {openSections.account && (
            <div className="left-expand-body account-body">
              {books.map((book) => (
                <div
                  key={book}
                  className={`book-item-row ${panelView === 'book' && bookName === book ? 'active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelectBookName(book)
                    onSelectBookView()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectBookName(book)
                      onSelectBookView()
                    }
                  }}
                >
                  <div className="book-item-main">
                    <div className="book-item-icon">
                      <WalletOutlined />
                    </div>
                    <div className="book-item-name">{book}</div>
                  </div>
                  {book === bookName && (
                    <>
                      <button
                        className="book-more-btn"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setBookMenuOpen((v) => !v)
                        }}
                      >
                        <EllipsisOutlined />
                      </button>
                      {bookMenuOpen && (
                        <div className="book-menu-pop" ref={menuRef}>
                          <button className="book-menu-item" type="button" onClick={openEditBook}>
                            <span className="menu-item-icon">
                              <FormOutlined />
                            </span>
                            <span>编辑账本</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`left-card asset-card ${openSections.asset ? 'expanded' : 'collapsed'}`}>
          {sectionHeader('asset', '资产', accounts.length, <BankOutlined />, openAssetCreate)}
          {openSections.asset && (
            <div className="left-expand-body asset-body" ref={assetBodyRef}>
              <div className="asset-top-line">总资产（不含理财）</div>
              <div className="asset-value">¥{total.toFixed(2)}</div>
              <div className="asset-triple">
                <div>
                  <div className="mini-muted">净资产</div>
                  <div className="asset-green">¥{total.toFixed(2)}</div>
                </div>
                <div>
                  <div className="asset-divider" />
                </div>
                <div>
                  <div className="mini-muted">负债</div>
                  <div className="asset-red">¥0.00</div>
                </div>
              </div>
              <div className="asset-tabs">
                <button type="button" className={assetTab === 'fund' ? 'active' : ''} onClick={() => setAssetTab('fund')}>
                  资金账户
                  {assetTabCounts.fund > 0 && <span className="asset-tab-count">{assetTabCounts.fund}</span>}
                </button>
                <button type="button" className={assetTab === 'reimburse' ? 'active' : ''} onClick={() => setAssetTab('reimburse')}>
                  报销
                  {assetTabCounts.reimburse > 0 && <span className="asset-tab-count">{assetTabCounts.reimburse}</span>}
                </button>
                <button type="button" className={assetTab === 'debt' ? 'active' : ''} onClick={() => setAssetTab('debt')}>
                  债务
                  {assetTabCounts.debt > 0 && <span className="asset-tab-count">{assetTabCounts.debt}</span>}
                </button>
                <button type="button" className={assetTab === 'finance' ? 'active' : ''} onClick={() => setAssetTab('finance')}>
                  理财
                  {assetTabCounts.finance > 0 && <span className="asset-tab-count">{assetTabCounts.finance}</span>}
                </button>
              </div>
              {!hideAssetAccountList && (
                <div className="asset-list-area">
                  <button type="button" className="asset-list-head" onClick={() => setAssetGroupOpen((v) => !v)}>
                    <span className="asset-list-title">
                      {assetGroupLabelMap[assetTab]} <em>{assetAccounts.length}</em>
                    </span>
                    <DownOutlined className={`asset-list-arrow ${assetGroupOpen ? 'open' : ''}`} />
                </button>
                {assetGroupOpen && (assetAccounts.length ? (
                  <div className="asset-account-list">
                    {assetAccounts.map((a) => {
                      const badge = resolveAssetBadge(a)
                      return (
                        <button
                          key={a.id}
                          type="button"
                          className={`asset-account-row ${selectedAssetAccountId === a.id ? 'active' : ''}`}
                          onClick={() => onSelectAssetAccount(a.id, true)}
                        >
                          <span className="asset-account-surface">
                            <span className="asset-account-main">
                              <span className={`asset-account-icon ${badge.cls}`}>{badge.text}</span>
                              <span className="asset-account-name">{a.name}</span>
                            </span>
                            <span className="asset-account-amount">¥{Number(a.initialBalance).toFixed(2)}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <EmptyState text="暂无账户" compact />
                ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className={`left-card tag-card ${openSections.tag ? 'expanded' : 'collapsed'}`}>
          {sectionHeader('tag', '标签', tags.length, <TagsOutlined />)}
          {openSections.tag && (
            <div className="left-expand-body tag-body">
              {tags.length ? (
                <div className="tag-cloud">
                  {tags.map((tag) => (
                    <span key={tag} className="tag-chip">
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : (
                <EmptyState text="暂无标签" compact className="empty-state-tag" />
              )}
            </div>
          )}
        </div>
      </div>

      <BookModal
        open={modalMode !== null}
        mode={modalMode ?? 'create'}
        name={draftName}
        setName={setDraftName}
        showTransferDebt={showTransferDebt}
        setShowTransferDebt={setShowTransferDebt}
        showFinance={showFinance}
        setShowFinance={setShowFinance}
        onClose={() => setModalMode(null)}
        onSubmit={submitBook}
      />

      <AssetModal
        open={assetModalOpen}
        step={assetModalStep}
        setStep={setAssetModalStep}
        type={assetType}
        setType={setAssetType}
        bind={assetBind}
        setBind={setAssetBind}
        name={assetName}
        setName={setAssetName}
        balance={assetBalance}
        setBalance={setAssetBalance}
        creditLimit={assetCreditLimit}
        setCreditLimit={setAssetCreditLimit}
        billDay={assetBillDay}
        setBillDay={setAssetBillDay}
        repayDay={assetRepayDay}
        setRepayDay={setAssetRepayDay}
        note={assetNote}
        setNote={setAssetNote}
        includeInTotal={assetIncludeInTotal}
        setIncludeInTotal={setAssetIncludeInTotal}
        loading={createAccountMutation.isPending}
        onClose={() => {
          setAssetModalOpen(false)
          setAssetModalStep('pick')
        }}
        onSubmit={submitAsset}
      />
    </>
  )
}

function BookModal(props: {
  open: boolean
  mode: 'create' | 'edit'
  name: string
  setName: (v: string) => void
  showTransferDebt: boolean
  setShowTransferDebt: (v: boolean) => void
  showFinance: boolean
  setShowFinance: (v: boolean) => void
  onClose: () => void
  onSubmit: () => void
}) {
  const {
    open,
    mode,
    name,
    setName,
    showTransferDebt,
    setShowTransferDebt,
    showFinance,
    setShowFinance,
    onClose,
    onSubmit,
  } = props
  return (
    <Modal open={open} footer={null} centered closable={false} onCancel={onClose} width={840} maskClosable>
      <div className="book-modal">
        <button className="book-modal-close" type="button" onClick={onClose}>
          <CloseOutlined />
        </button>
        <div className="book-modal-icon">{mode === 'create' ? <WalletOutlined /> : <FormOutlined />}</div>
        <div className="book-modal-title">{mode === 'create' ? '新建账本' : '编辑账本'}</div>
        <div className="book-modal-subtitle">
          {mode === 'create' ? '创建一个新的记账本来管理你的财务' : '修改账本名称和显示设置'}
        </div>

        <div className="book-modal-label">
          <FormOutlined />
          <span>账本名称</span>
        </div>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="请输入账本名称" className="book-modal-input" />

        <div className="book-setting-list">
          <div className="book-setting-item">
            <div className="setting-left">
              <SwapOutlined />
              <div>
                <div className="setting-title">显示转账/债务流水</div>
                <div className="setting-desc">在账单列表中展示转账和借贷记录</div>
              </div>
            </div>
            <Switch checked={showTransferDebt} onChange={setShowTransferDebt} />
          </div>
          <div className="book-setting-item">
            <div className="setting-left">
              <StarOutlined />
              <div>
                <div className="setting-title">显示理财流水</div>
                <div className="setting-desc">在账单列表中展示投资理财记录</div>
              </div>
            </div>
            <Switch checked={showFinance} onChange={setShowFinance} />
          </div>
        </div>

        <div className="book-modal-footer">
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" onClick={onSubmit}>
            {mode === 'create' ? '创建' : '保存'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function AssetModal(props: {
  open: boolean
  step: 'pick' | 'form'
  setStep: (v: 'pick' | 'form') => void
  type: 'fund' | 'credit' | 'reimburse'
  setType: (v: 'fund' | 'credit' | 'reimburse') => void
  bind: string
  setBind: (v: string) => void
  name: string
  setName: (v: string) => void
  balance: string
  setBalance: (v: string) => void
  creditLimit: string
  setCreditLimit: (v: string) => void
  billDay: string
  setBillDay: (v: string) => void
  repayDay: string
  setRepayDay: (v: string) => void
  note: string
  setNote: (v: string) => void
  includeInTotal: boolean
  setIncludeInTotal: (v: boolean) => void
  loading: boolean
  onClose: () => void
  onSubmit: () => void
}) {
  const {
    open,
    step,
    setStep,
    type,
    setType,
    bind,
    setBind,
    name,
    setName,
    balance,
    setBalance,
    creditLimit,
    setCreditLimit,
    billDay,
    setBillDay,
    repayDay,
    setRepayDay,
    note,
    setNote,
    includeInTotal,
    setIncludeInTotal,
    loading,
    onClose,
    onSubmit,
  } = props
  const iconOptions = [
    { key: 'cash', label: '现金', short: '￥' },
    { key: 'wechat', label: '微信', short: '微' },
    { key: 'alipay', label: '支付宝', short: '支' },
    { key: 'bank', label: '银行卡', short: '卡' },
    { key: 'credit', label: '信用卡', short: '卡' },
    { key: 'member', label: '会员卡', short: '会' },
    { key: 'meal', label: '饭卡', short: '饭' },
    { key: 'bus', label: '公交卡', short: '公' },
    { key: 'huabei', label: '花呗', short: '花' },
    { key: 'baitiao', label: '白条', short: '白' },
    { key: 'qq', label: 'QQ钱包', short: 'Q' },
    { key: 'stock', label: '股票', short: '股' },
    { key: 'fund', label: '基金', short: '基' },
    { key: 'finance', label: '理财', short: '理' },
    { key: 'deposit', label: '存款', short: '存' },
    { key: 'asset', label: '固定资产', short: '固' },
    { key: 'house', label: '房子', short: '房' },
    { key: 'car', label: '车', short: '车' },
    { key: 'insurance', label: '保险', short: '保' },
    { key: 'reimburse', label: '报销', short: '报' },
    { key: 'pawn', label: '押金', short: '押' },
    { key: 'crypto', label: '虚拟货币', short: 'B' },
    { key: 'book', label: '账本', short: '账' },
    { key: 'other', label: '其他', short: '其' },
    { key: 'loanOut', label: '借出', short: '借' },
    { key: 'loanIn', label: '借入', short: '借' },
  ] as const
  const currentIconLabel = iconOptions.find((option) => option.key === bind)?.label ?? '现金'

  const iconActive = (key: string) => {
    return bind === key
  }

  const iconClick = (key: string) => {
    setBind(key)
  }

  const enterTypeForm = (nextType: 'fund' | 'credit' | 'reimburse') => {
    setType(nextType)
    setStep('form')
  }

  return (
    <Modal
      open={open}
      footer={null}
      centered
      closable={false}
      onCancel={onClose}
      width={step === 'pick' ? 920 : 700}
      maskClosable
      className={step === 'pick' ? 'asset-picker-modal' : 'asset-editor-modal'}
    >
      <div className={`asset-modal asset-modal-${step}`}>
        <button className="book-modal-close" type="button" onClick={onClose}>
          <CloseOutlined />
        </button>
        {step === 'pick' ? (
          <>
            <div className="book-modal-icon asset-pick-icon">
              <CreditCardOutlined />
            </div>
            <div className="book-modal-title">新建账户</div>
            <div className="book-modal-subtitle">选择一个账户类型开始创建</div>

            <div className="asset-type-list">
              <button className={`asset-type-item ${type === 'fund' ? 'active' : ''}`} type="button" onClick={() => enterTypeForm('fund')}>
                <div className="asset-type-main">
                  <div className="asset-type-icon fund">
                    <span className="asset-type-icon-coin">￥</span>
                  </div>
                  <div className="asset-type-copy">
                    <div className="asset-type-title">资金账户</div>
                    <div className="asset-type-desc">储蓄卡、现金、电子钱包</div>
                  </div>
                </div>
                <RightOutlined className="asset-arrow" />
              </button>
              <button className={`asset-type-item ${type === 'credit' ? 'active' : ''}`} type="button" onClick={() => enterTypeForm('credit')}>
                <div className="asset-type-main">
                  <div className="asset-type-icon credit">
                    <CreditCardOutlined />
                  </div>
                  <div className="asset-type-copy">
                    <div className="asset-type-title">信用卡</div>
                    <div className="asset-type-desc">信用卡、花呗、白条</div>
                  </div>
                </div>
                <RightOutlined className="asset-arrow" />
              </button>
              <button className={`asset-type-item ${type === 'reimburse' ? 'active' : ''}`} type="button" onClick={() => enterTypeForm('reimburse')}>
                <div className="asset-type-main">
                  <div className="asset-type-icon reimburse">
                    <FileTextOutlined />
                  </div>
                  <div className="asset-type-copy">
                    <div className="asset-type-title">报销账户</div>
                    <div className="asset-type-desc">待报销的费用记录</div>
                  </div>
                </div>
                <RightOutlined className="asset-arrow" />
              </button>
            </div>
          </>
        ) : (
          <>
            <button className="asset-modal-back" type="button" onClick={() => setStep('pick')}>
              <LeftOutlined />
              <span>返回</span>
            </button>

            <div className={`asset-modal-hero ${type}`}>
              <div className="asset-modal-hero-icon">{type === 'fund' ? '￥' : type === 'credit' ? '卡' : '￥'}</div>
            </div>
            <div className="book-modal-title">{type === 'fund' ? '添加资金账户' : type === 'credit' ? '添加信用卡' : '添加报销'}</div>
            <div className="book-modal-subtitle">当前图标：{currentIconLabel}</div>

            <div className="asset-form-label">
              <span className="asset-form-badge purple">☺</span>
              <span>选择图标</span>
            </div>
            <div className="asset-icon-panel">
              <div className="asset-icon-grid">
                {iconOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={`asset-icon-option ${iconActive(option.key) ? 'active' : ''}`}
                    onClick={() => iconClick(option.key)}
                  >
                    <span className="asset-icon-option-mark">
                      <AssetOptionIcon iconKey={option.key} />
                    </span>
                    <span className="asset-icon-option-label">{option.label}</span>
                  </button>
                ))}
              </div>
              <div className="asset-icon-panel-footer">
                <span className="asset-icon-panel-footer-mark">▭</span>
                <span>银行卡图标</span>
                <DownOutlined />
              </div>
            </div>

            <div className="asset-form-section">
              <div className="asset-form-row">
                <label className="asset-form-field wide">
                  <span className="asset-form-field-label">
                    <span className="asset-form-badge blue">✎</span>
                    <span>账户名称</span>
                  </span>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="请输入账户名称" className="asset-form-input" />
                </label>
              </div>

              {type === 'credit' ? (
                <>
                  <div className="asset-form-row">
                    <label className="asset-form-field wide">
                      <span className="asset-form-field-label">
                        <span className="asset-form-badge orange">$</span>
                        <span>当前欠款</span>
                      </span>
                      <Input value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="¥ 0.00" className="asset-form-input" />
                    </label>
                  </div>
                  <div className="asset-credit-panel">
                    <label className="asset-form-field wide">
                      <span className="asset-form-field-label">
                        <span className="asset-form-badge mint">▭</span>
                        <span>总额度</span>
                      </span>
                      <Input value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="¥ 0.00" className="asset-form-input" />
                    </label>
                    <div className="asset-inline-fields">
                      <label className="asset-form-field">
                        <span className="asset-form-field-label plain">出账日</span>
                        <Input value={billDay} onChange={(e) => setBillDay(e.target.value)} placeholder="如: 5" className="asset-form-input" />
                      </label>
                      <label className="asset-form-field">
                        <span className="asset-form-field-label plain">还款日</span>
                        <Input value={repayDay} onChange={(e) => setRepayDay(e.target.value)} placeholder="如: 20" className="asset-form-input" />
                      </label>
                    </div>
                  </div>
                </>
              ) : (
                <div className="asset-form-row">
                  <label className="asset-form-field wide">
                    <span className="asset-form-field-label">
                      <span className="asset-form-badge orange">$</span>
                      <span>{type === 'fund' ? '账户余额' : '账户余额'}</span>
                    </span>
                    <Input value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="¥ 0.00" className="asset-form-input" />
                  </label>
                </div>
              )}

              <div className="asset-form-row">
                <label className="asset-form-field wide">
                  <span className="asset-form-field-label">
                    <span className="asset-form-badge yellow">□</span>
                    <span>分组</span>
                  </span>
                  <Input value={type === 'fund' ? '资金账户' : type === 'credit' ? '信用卡' : '报销'} readOnly className="asset-form-input" />
                </label>
              </div>

              <div className="asset-form-row">
                <label className="asset-form-field wide">
                  <span className="asset-form-field-label">
                    <span className="asset-form-badge violet">▢</span>
                    <span>备注</span>
                  </span>
                  <Input.TextArea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="请输入备注（选填）"
                    className="asset-form-textarea"
                    autoSize={{ minRows: 3, maxRows: 4 }}
                  />
                </label>
              </div>

              <div className="asset-toggle-card">
                <div className="asset-toggle-left">
                  <span className="asset-form-badge mint">☑</span>
                  <div>
                    <div className="asset-toggle-title">计入总资产</div>
                    <div className="asset-toggle-desc">该账户余额将计入资产总额</div>
                  </div>
                </div>
                <Switch checked={includeInTotal} onChange={setIncludeInTotal} />
              </div>
            </div>

            <div className="book-modal-footer">
              <Button onClick={onClose}>取消</Button>
              <Button type="primary" loading={loading} onClick={onSubmit}>
                创建
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function SearchSide({
  filters,
  onChangeFilters,
  books,
  accounts,
  categories,
  tags,
}: {
  filters: SearchFilters
  onChangeFilters: (updater: SearchFilters | ((current: SearchFilters) => SearchFilters)) => void
  books: string[]
  accounts: Account[]
  categories: Category[]
  tags: string[]
}) {
  const categoryNames = Array.from(new Set(categories.map((item) => item.name))).slice(0, 8)
  const visibleTags = tags.slice(0, 8)
  const reimburseOptions = ['所有报销', '待报销', '已报销', '不报销']
  const otherOptions = [
    '支出',
    '收入',
    '退款',
    '转账',
    '还款',
    '收款',
    '借入',
    '借出',
    '理财',
    '重复账单',
    '带附件',
    '不计入收支',
    '仅计入收支',
    '不计入预算',
    '仅计入预算',
    '优惠',
    '无优惠',
  ]
  const resetSearchFilters = () => {
    onChangeFilters(defaultSearchFilters())
  }
  const updateFilter = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    onChangeFilters((current) => ({ ...current, [key]: value }))
  }
  const toggleChip = (value: string, key: 'selectedBooks' | 'selectedAccounts' | 'selectedReimburse' | 'selectedCategories' | 'selectedTags' | 'selectedOthers') => {
    onChangeFilters((current) => ({
      ...current,
      [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value],
    }))
  }
  return (
    <div className="search-filter-card">
      <div className="search-filter-head">
        <div className="search-filter-title">
          <SearchOutlined />
          <span>搜索筛选</span>
        </div>
        <button type="button" className="search-reset-chip" onClick={resetSearchFilters}>
          重置
        </button>
      </div>

      <div className="search-filter-body">
        <SearchFilterSection title="日期">
          <div className="search-input-row">
            <DatePicker
              locale={zhCN.DatePicker}
              value={filters.startDate}
              onChange={(value) => updateFilter('startDate', value)}
              placeholder="起始日期"
              className="search-date-picker"
              format="YYYY年M月D日"
            />
            <span className="search-input-sep">-</span>
            <DatePicker
              locale={zhCN.DatePicker}
              value={filters.endDate}
              onChange={(value) => updateFilter('endDate', value)}
              placeholder="截止日期"
              className="search-date-picker"
              format="YYYY年M月D日"
            />
          </div>
        </SearchFilterSection>

        <SearchFilterSection title="金额">
          <div className="search-input-row">
            <InputNumber
              value={filters.minAmount}
              onChange={(value) => updateFilter('minAmount', typeof value === 'number' ? value : null)}
              placeholder="最低"
              className="search-number-input"
            />
            <span className="search-input-sep">-</span>
            <InputNumber
              value={filters.maxAmount}
              onChange={(value) => updateFilter('maxAmount', typeof value === 'number' ? value : null)}
              placeholder="最高"
              className="search-number-input"
            />
          </div>
        </SearchFilterSection>

        <SearchFilterSection title="备注">
          <Input
            value={filters.noteKeywords}
            onChange={(event) => updateFilter('noteKeywords', event.target.value)}
            placeholder="多个关键词可用空格分隔"
            className="search-note-input"
          />
        </SearchFilterSection>

        <div className="search-filter-divider" />

        <SearchFilterSelector
          title="账本"
          items={books}
          selectedItems={filters.selectedBooks}
          onToggleItem={(item) => toggleChip(item, 'selectedBooks')}
          onClear={() => updateFilter('selectedBooks', [])}
        />
        <SearchFilterSelector
          title="账户"
          items={accounts.map((item) => item.name)}
          selectedItems={filters.selectedAccounts}
          onToggleItem={(item) => toggleChip(item, 'selectedAccounts')}
          onClear={() => updateFilter('selectedAccounts', [])}
        />
        <SearchFilterSelector
          title="报销"
          items={reimburseOptions}
          selectedItems={filters.selectedReimburse}
          onToggleItem={(item) => toggleChip(item, 'selectedReimburse')}
          onClear={() => updateFilter('selectedReimburse', [])}
        />
        <SearchFilterSelector
          title="分类"
          items={categoryNames}
          selectedItems={filters.selectedCategories}
          onToggleItem={(item) => toggleChip(item, 'selectedCategories')}
          onClear={() => updateFilter('selectedCategories', [])}
        />
        <SearchFilterSelector
          title="标签"
          items={visibleTags}
          selectedItems={filters.selectedTags}
          onToggleItem={(item) => toggleChip(item, 'selectedTags')}
          onClear={() => updateFilter('selectedTags', [])}
        />

        <div className="search-filter-divider" />

        <SearchFilterSection title="其他">
          <div className="search-option-grid">
            {otherOptions.map((item) => (
              <button
                key={item}
                type="button"
                className={`search-option-chip ${filters.selectedOthers.includes(item) ? 'active' : ''}`}
                onClick={() => toggleChip(item, 'selectedOthers')}
              >
                {item}
              </button>
            ))}
          </div>
        </SearchFilterSection>
      </div>

      <div className="search-filter-footer">
        <button type="button" className="search-footer-btn ghost" onClick={resetSearchFilters}>
          重置
        </button>
        <button type="button" className="search-footer-btn primary">
          搜索
        </button>
      </div>
    </div>
  )
}

function SearchFilterSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="search-filter-section">
      <div className="search-filter-section-title">{title}</div>
      {children}
    </section>
  )
}

function SearchFilterSelector({
  title,
  items,
  selectedItems,
  onToggleItem,
  onClear,
}: {
  title: string
  items: string[]
  selectedItems: string[]
  onToggleItem: (item: string) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="search-filter-section">
      <div className="search-selector-head">
        <div className="search-selector-head-main">
          <div className="search-filter-section-title compact">{title}</div>
          <div className="search-selector-line">
            <Popover
              open={open}
              onOpenChange={setOpen}
              trigger="click"
              placement="bottomLeft"
              overlayClassName="search-selector-popover"
              content={
                <div className="search-selector-popover-list">
                  {items.length ? (
                    items.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`search-selector-popover-item ${selectedItems.includes(item) ? 'active' : ''}`}
                        onClick={() => onToggleItem(item)}
                      >
                        {item}
                      </button>
                    ))
                  ) : (
                    <div className="search-selector-empty">暂无可选项</div>
                  )}
                </div>
              }
            >
              <button type="button" className="search-add-chip">
                <PlusOutlined />
                <span>添加</span>
              </button>
            </Popover>
          </div>
        </div>
        {selectedItems.length > 0 ? (
          <button type="button" className="search-clear-link" onClick={onClear}>
            清除
          </button>
        ) : null}
      </div>
      {selectedItems.length > 0 && (
        <div className="search-selector-selected">
          <div className="search-selector-tags">
            {selectedItems.map((item) => (
              <button key={item} type="button" className="search-selector-tag active" onClick={() => onToggleItem(item)}>
                <span>{item}</span>
                <CloseOutlined />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function ImportPreviewMain({
  fileName,
  items,
  selectedIds,
  activeId,
  importing,
  onSetActive,
  onToggleOne,
  onToggleAll,
  onImport,
}: {
  fileName: string
  items: ImportPreviewItem[]
  selectedIds: number[]
  activeId?: number
  importing: boolean
  onSetActive: (id: number) => void
  onToggleOne: (id: number) => void
  onToggleAll: () => void
  onImport: () => void
}) {
  const incomeTotal = items.filter((x) => x.type === 'income').reduce((sum, x) => sum + Math.abs(x.amount), 0)
  const expenseTotal = items.filter((x) => x.type === 'expense').reduce((sum, x) => sum + Math.abs(x.amount), 0)
  const allChecked = selectedIds.length > 0 && selectedIds.length === items.length
  return (
    <div className="import-main">
      <div className="import-top-card">
        <div className="import-file-line">
          <div className="import-file-icon">
            <ExportOutlined />
          </div>
          <div>
            <div className="import-file-name">{fileName || '导入文件'}</div>
            <div className="import-file-sub">共 {items.length} 条 · 已选 {selectedIds.length} 条</div>
          </div>
        </div>
        <div className="import-stat-line">
          <span>支出 ¥{expenseTotal.toFixed(2)}</span>
          <span>收入 ¥{incomeTotal.toFixed(2)}</span>
          <span>匹配 {selectedIds.length}/{items.length}</span>
        </div>
      </div>

      <div className="import-toolbar">
        <button type="button" onClick={onToggleAll}>
          {allChecked ? '取消全选' : '全选'}
        </button>
        <Button type="primary" loading={importing} onClick={onImport}>
          导入账单
        </Button>
      </div>

      <div className="import-list-card">
        {items.map((item) => {
          const checked = selectedIds.includes(item.id)
          const active = activeId === item.id
          return (
            <div
              key={item.id}
              className={`import-row ${active ? 'active' : ''}`}
              onClick={() => onSetActive(item.id)}
            >
              <Checkbox checked={checked} onChange={() => onToggleOne(item.id)} />
              <span className="import-row-index">{item.id}</span>
              <div className="import-row-main">
                <div className="import-row-raw">{item.rawSummary}</div>
                <div className="import-row-title">
                  <span>{item.subCategory || item.category || (item.type === 'income' ? '收入' : '支出')}</span>
                  <span className={item.type === 'income' ? 'income' : 'expense'}>
                    {item.type === 'income' ? '+' : '-'}
                    {Math.abs(item.amount).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ImportPreviewDetail({
  item,
  onChangeField,
}: {
  item?: ImportPreviewItem
  onChangeField: (
    id: number,
    field: 'category' | 'subCategory' | 'date' | 'time' | 'account' | 'book' | 'note' | 'tags' | 'type' | 'amount',
    value: string,
  ) => void
}) {
  const [editingKey, setEditingKey] = useState<
    'category' | 'subCategory' | 'date' | 'time' | 'account' | 'book' | 'note' | 'tags' | 'type' | 'amount' | null
  >(null)
  const [draftValue, setDraftValue] = useState('')
  if (!item) return <EmptyState text="请选择一条导入记录" compact />
  const rows = [
    { key: 'category' as const, label: '账单分类', value: item.category || '' },
    { key: 'subCategory' as const, label: '二级分类', value: item.subCategory || '' },
    { key: 'date' as const, label: '账单日期', value: item.date || '' },
    { key: 'time' as const, label: '账单时间', value: item.time || '' },
    { key: 'account' as const, label: '收支账户', value: item.account || '' },
    { key: 'book' as const, label: '所属账本', value: item.book || '' },
    { key: 'note' as const, label: '备注', value: item.note || '' },
    { key: 'tags' as const, label: '标签', value: item.tags || '' },
    {
      key: 'type' as const,
      label: '收支类型',
      value: item.type === 'income' ? '收入' : item.type === 'expense' ? '支出' : '转账',
    },
    { key: 'amount' as const, label: '金额', value: String(item.amount ?? '') },
  ]
  const commitEdit = () => {
    if (!editingKey) return
    onChangeField(item.id, editingKey, draftValue.trim())
    setEditingKey(null)
    setDraftValue('')
  }
  return (
    <div className="import-detail-card">
      <div className="import-detail-head">
        <div className="import-detail-title">{item.subCategory || item.category || '未分类'}</div>
        <div className={`import-detail-amount ${item.type === 'income' ? 'income' : 'expense'}`}>
          {item.type === 'income' ? '+' : '-'}
          {Math.abs(item.amount).toFixed(2)}
        </div>
      </div>
      <div className="import-detail-grid">
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            className={`import-detail-line ${editingKey === row.key ? 'editing' : ''}`}
            onClick={() => {
              setEditingKey(row.key)
              setDraftValue(row.value)
            }}
          >
            <span>{row.label}</span>
            {editingKey === row.key ? (
              <Input
                autoFocus
                value={draftValue}
                onChange={(event) => setDraftValue(event.target.value)}
                onBlur={commitEdit}
                onPressEnter={commitEdit}
                className="import-detail-input"
                onClick={(event) => event.stopPropagation()}
              />
            ) : (
              <>
                <b>{row.value || '-'}</b>
                <RightOutlined className="import-detail-arrow" />
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function BillDetail({
  selectedTransaction,
  categoryName,
  accountName,
  accounts,
  categories,
  refundSummaryMap,
  excludeFromStats,
  setExcludeFromStats,
  excludeFromBudget,
  setExcludeFromBudget,
  emptyText,
  onDeleted,
}: {
  selectedTransaction?: Transaction
  categoryName: string
  accountName: string
  accounts: Account[]
  categories: Category[]
  refundSummaryMap: Map<number, RefundMeta>
  excludeFromStats: boolean
  setExcludeFromStats: (v: boolean) => void
  excludeFromBudget: boolean
  setExcludeFromBudget: (v: boolean) => void
  emptyText: string
  onDeleted?: () => void
}) {
  const queryClient = useQueryClient()
  const [noteModalOpen, setNoteModalOpen] = useState(false)
  const [refundModalOpen, setRefundModalOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState(selectedTransaction?.note ?? '')
  const [refundAccountId, setRefundAccountId] = useState<number>()
  const [refundAmount, setRefundAmount] = useState('')
  const [refundOccurTime, setRefundOccurTime] = useState(dayjs().format('YYYY-MM-DDTHH:mm:ss'))
  const [refundNote, setRefundNote] = useState('')
  const updateNoteMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Omit<Transaction, 'id'> }) => updateTransaction(id, payload),
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const refundMutation = useMutation({
    mutationFn: (payload: Omit<Transaction, 'id'>) => createTransaction(payload),
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteTransaction(id),
    onError: (error) => message.error(readErrorMessage(error)),
  })
  const refreshPanels = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transactions-clone'] }),
      queryClient.invalidateQueries({ queryKey: ['overview-clone'] }),
      queryClient.invalidateQueries({ queryKey: ['stats-transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['accounts'] }),
    ])
  }
  useEffect(() => {
    setNoteDraft(selectedTransaction?.note ?? '')
    setNoteModalOpen(false)
    setRefundModalOpen(false)
    setDeleteConfirmOpen(false)
    setRefundAccountId(selectedTransaction?.accountId)
    setRefundAmount(selectedTransaction ? Number(selectedTransaction.amount).toFixed(2) : '')
    setRefundOccurTime(dayjs().format('YYYY-MM-DDTHH:mm:ss'))
    setRefundNote(selectedTransaction?.note ?? '')
  }, [selectedTransaction?.id, selectedTransaction?.note])
  if (!selectedTransaction) {
    return <EmptyState text={emptyText} className="empty-state-detail" />
  }
  const isIncome = selectedTransaction.type === 'income'
  const canRefund = selectedTransaction.type === 'expense'
  const refundMeta = refundSummaryMap.get(selectedTransaction.id)
  const displaySignedAmount = `${isIncome ? '+' : '-'}${getTransactionDisplayAmount(selectedTransaction, refundSummaryMap).toFixed(2)}`
  const noteText = selectedTransaction.note?.trim() || '添加备注'
  const tagText = getVisibleTransactionTags(selectedTransaction.tags).join(' ') || '添加标签'
  const detailDate = dayjs(selectedTransaction.occurTime).format('YYYY-MM-DD HH:mm')
  const recordTime = dayjs(selectedTransaction.occurTime).format('YYYY-MM-DD HH:mm:ss')
  const accountDisplay = accountName || '默认账户'
  const refundAmountValue = parseAmount(refundAmount)
  const refundBookName = getTransactionBookName(selectedTransaction)
  const refundCategory =
    categories.find((item) => item.type === 'income' && item.name === '其他') ??
    categories.find((item) => item.type === 'income' && item.name === '报销') ??
    categories.find((item) => item.type === 'income')
  const handleSaveNote = async () => {
    const trimmedNote = noteDraft.trim()
    try {
      await updateNoteMutation.mutateAsync({
        id: selectedTransaction.id,
        payload: {
          accountId: selectedTransaction.accountId,
          categoryId: selectedTransaction.categoryId,
          type: selectedTransaction.type,
          amount: selectedTransaction.amount,
          occurTime: selectedTransaction.occurTime,
          note: trimmedNote,
          tags: selectedTransaction.tags ?? '',
          transferTargetAccountId: selectedTransaction.transferTargetAccountId,
        },
      })
      setNoteModalOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions-clone'] }),
        queryClient.invalidateQueries({ queryKey: ['overview-clone'] }),
        queryClient.invalidateQueries({ queryKey: ['stats-transactions'] }),
      ])
      message.success('备注已更新')
    } catch {
      // handled by mutation onError
    }
  }
  const handleConfirmRefund = async () => {
    if (!refundAccountId) {
      message.warning('请选择退款账户')
      return
    }
    if (!refundAmountValue || refundAmountValue <= 0) {
      message.warning('请输入退款金额')
      return
    }
    if (refundAmountValue > Number(selectedTransaction.amount)) {
      message.warning('退款金额不能超过原账单金额')
      return
    }
    if (!refundCategory?.id) {
      message.warning('缺少可用的收入分类')
      return
    }
    try {
      await refundMutation.mutateAsync({
        accountId: refundAccountId,
        categoryId: refundCategory.id,
        type: 'income',
        amount: refundAmountValue,
        occurTime: refundOccurTime,
        note: refundNote.trim() || `${categoryName}退款`,
        tags: composeTransactionTags(
          selectedTransaction.tags ?? '',
          refundBookName,
          undefined,
          selectedTransaction.id,
        ),
      })
      setRefundModalOpen(false)
      await refreshPanels()
      message.success('退款已记录')
    } catch {
      // handled by mutation onError
    }
  }
  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(selectedTransaction.id)
      setDeleteConfirmOpen(false)
      await refreshPanels()
      onDeleted?.()
      message.success('账单已删除')
    } catch {
      // handled by mutation onError
    }
  }
  return (
    <>
      <div className="bill-detail-card">
        <div className="bill-detail-hero">
          <div className="bill-detail-hero-main">
            <div className="bill-detail-hero-icon">{pickCategoryIcon(categoryName)}</div>
            <div className="bill-detail-hero-copy">
              <div className="bill-detail-hero-title">{categoryName}</div>
              <div className="bill-detail-hero-time">{dayjs(selectedTransaction.occurTime).format('MM-DD HH:mm')}</div>
              {refundMeta?.refundedAmount ? <div className="bill-detail-refund-chip">退{refundMeta.refundedAmount.toFixed(2)}</div> : null}
              <div className="bill-detail-hero-note">{noteText}</div>
            </div>
          </div>
          <div className="bill-detail-hero-side">
            <div className={`bill-detail-amount ${isIncome ? 'income' : 'expense'}`}>{displaySignedAmount}</div>
            <div className="bill-detail-account-chip">
              <StarOutlined />
              <span>{accountDisplay}</span>
            </div>
          </div>
        </div>

        <div className="bill-detail-section">
          <DetailRow label="账单分类" value={<span className="detail-category-value"><span className="detail-category-icon">{pickCategoryIcon(categoryName)}</span><span>{categoryName}</span></span>} />
          <DetailRow label="账单日期" value={detailDate} />
          <DetailRow label="收支账户" value={<span className="detail-account-value"><span className="detail-account-dot"><StarOutlined /></span><span>{accountDisplay}</span></span>} />
          <DetailRow label="备注" value={noteText} action onClick={() => setNoteModalOpen(true)} />
          <DetailRow label="标签" value={tagText} />
          <DetailRow label="附件" value={<span className="detail-muted-value">暂无附件</span>} />
        </div>

        <div className="bill-detail-section bill-detail-section-switch">
          <div className="detail-switch-row">
            <span>不计入收支</span>
            <Switch checked={excludeFromStats} onChange={setExcludeFromStats} />
          </div>
          <div className="detail-switch-row">
            <span>不计入预算</span>
            <Switch checked={excludeFromBudget} onChange={setExcludeFromBudget} />
          </div>
        </div>

        <div className="bill-detail-section">
          <DetailRow label="所属账本" value={getTransactionBookName(selectedTransaction)} />
          <DetailRow label="地点信息" value={<span className="detail-placeholder-value">添加地点</span>} action />
          <DetailRow label="记录时间" value={recordTime} />
          <DetailRow label="记录方式" value="导入记账" />
          <DetailRow label="关联账单" value="无关联" action />
        </div>

        <div className={`bill-detail-actions ${canRefund ? '' : 'single'}`}>
          {canRefund && (
            <button type="button" className="bill-detail-btn bill-detail-btn-refund" onClick={() => setRefundModalOpen(true)}>
              退款
            </button>
          )}
          <Popover
            open={deleteConfirmOpen}
            onOpenChange={setDeleteConfirmOpen}
            trigger="click"
            placement="top"
            overlayClassName="delete-action-popover"
            content={
              <div className="delete-confirm-modal">
                <div className="delete-confirm-head">
                  <span className="delete-confirm-icon">
                    <AlertOutlined />
                  </span>
                  <span className="delete-confirm-title">确定删除这笔账单吗？</span>
                </div>
                <div className="delete-confirm-actions">
                  <button type="button" className="delete-confirm-btn cancel" onClick={() => setDeleteConfirmOpen(false)}>
                    取消
                  </button>
                  <button type="button" className="delete-confirm-btn confirm" onClick={handleDelete} disabled={deleteMutation.isPending}>
                    {deleteMutation.isPending ? '删除中' : '确定'}
                  </button>
                </div>
              </div>
            }
          >
            <button type="button" className="bill-detail-btn bill-detail-btn-delete">
              删除
            </button>
          </Popover>
        </div>
      </div>

      <Modal
        open={noteModalOpen}
        onCancel={() => setNoteModalOpen(false)}
        footer={null}
        centered
        width={420}
        destroyOnClose
        closable={false}
        maskClosable
      >
        <div className="detail-note-modal">
          <div className="detail-note-modal-title">修改备注</div>
          <Input.TextArea
            autoFocus
            value={noteDraft}
            onChange={(event) => setNoteDraft(event.target.value)}
            placeholder="输入备注"
            autoSize={{ minRows: 4, maxRows: 6 }}
            maxLength={255}
            className="detail-note-modal-input"
          />
          <div className="detail-note-modal-actions">
            <Button onClick={() => setNoteModalOpen(false)}>取消</Button>
            <Button type="primary" loading={updateNoteMutation.isPending} onClick={handleSaveNote}>
              保存
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={refundModalOpen}
        onCancel={() => setRefundModalOpen(false)}
        footer={null}
        centered
        width={500}
        destroyOnClose
        closable={false}
        maskClosable
        className="refund-action-modal"
      >
        <div className="refund-modal">
          <div className="refund-modal-title">退款</div>
          <div className="refund-modal-tip">支出退款，退款金额会转入你选择的账户</div>

          <div className="refund-modal-field">
            <label>退款账户</label>
            <select value={refundAccountId} onChange={(event) => setRefundAccountId(Number(event.target.value))}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>

          <div className="refund-modal-field">
            <label>退款金额</label>
            <div className="refund-modal-amount-row">
              <Input value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} placeholder="输入退款金额" />
              <button type="button" className="refund-modal-all" onClick={() => setRefundAmount(Number(selectedTransaction.amount).toFixed(2))}>
                全额
              </button>
            </div>
            <div className="refund-modal-hint">可退款金额：¥{Number(selectedTransaction.amount).toFixed(2)}</div>
          </div>

          <div className="refund-modal-field">
            <label>退款时间</label>
            <DatePicker
              locale={zhCN.DatePicker}
              showTime
              value={dayjs(refundOccurTime)}
              onChange={(value) => value && setRefundOccurTime(value.format('YYYY-MM-DDTHH:mm:ss'))}
              format="YYYY年MM月DD日 HH:mm"
              className="refund-modal-date"
            />
          </div>

          <div className="refund-modal-field">
            <label>备注</label>
            <Input value={refundNote} onChange={(event) => setRefundNote(event.target.value)} placeholder="输入备注（可选）" />
          </div>

          <button type="button" className="refund-modal-submit" onClick={handleConfirmRefund} disabled={refundMutation.isPending}>
            {refundMutation.isPending ? '处理中...' : '确认退款'}
          </button>
        </div>
      </Modal>

    </>
  )
}

function DetailRow({
  label,
  value,
  extra,
  action = false,
  onClick,
}: {
  label: string
  value: ReactNode
  extra?: ReactNode
  action?: boolean
  onClick?: () => void
}) {
  const content = (
    <>
      <span className="detail-row-label">{label}</span>
      <div className="detail-row-right">
        <span>{value}</span>
        {extra}
        {action ? <RightOutlined className="detail-row-arrow" /> : null}
      </div>
    </>
  )
  if (onClick) {
    return (
      <button type="button" className="detail-row detail-row-button" onClick={onClick}>
        {content}
      </button>
    )
  }
  return <div className="detail-row">{content}</div>
}

function EmptyState({ text, compact = false, className = '' }: { text: string; compact?: boolean; className?: string }) {
  return (
    <div className={`empty-state ${compact ? 'compact' : ''} ${className}`.trim()}>
      <div className="empty-illus">
        <div className="empty-blob blob-main" />
        <div className="empty-blob blob-shadow" />
        <div className="empty-pencil">
          <EditOutlined />
        </div>
      </div>
      <div className="empty-state-text">{text}</div>
    </div>
  )
}

function collectTagsFromTransactions(records: Transaction[]) {
  const tags = new Set<string>()
  for (const record of records) {
    getVisibleTransactionTags(record.tags).forEach((tag) => tags.add(tag))
  }
  return Array.from(tags).slice(0, 20)
}

function parseTransactionMeta(tags?: string) {
  const parts = (tags ?? '')
    .split(/[,\s，、]+/)
    .map((x) => x.trim())
    .filter(Boolean)
  const visibleTags: string[] = []
  let bookName: string | undefined
  let reimburseMode: 'normal' | 'reimburse' | undefined
  let refundForId: number | undefined
  for (const part of parts) {
    if (part.startsWith('__book__:')) {
      bookName = decodeURIComponent(part.slice('__book__:'.length))
      continue
    }
    if (part.startsWith('__reimburse__:')) {
      const mode = part.slice('__reimburse__:'.length)
      reimburseMode = mode === 'reimburse' ? 'reimburse' : 'normal'
      continue
    }
    if (part.startsWith('reimburse:')) {
      const legacyMode = part.slice('reimburse:'.length)
      reimburseMode = legacyMode === 'reimburse' ? 'reimburse' : 'normal'
      continue
    }
    if (part.startsWith('__refund_for__:')) {
      const raw = Number(part.slice('__refund_for__:'.length))
      refundForId = Number.isFinite(raw) ? raw : undefined
      continue
    }
    visibleTags.push(part)
  }
  return { bookName, reimburseMode, refundForId, visibleTags }
}

function composeTransactionTags(
  baseTags: string,
  bookName: string,
  reimburseMode?: 'normal' | 'reimburse',
  refundForId?: number,
) {
  const visibleTags = getVisibleTransactionTags(baseTags)
  const metaParts = [`__book__:${encodeURIComponent(bookName || '日常账本')}`]
  if (reimburseMode) metaParts.push(`__reimburse__:${reimburseMode}`)
  if (refundForId) metaParts.push(`__refund_for__:${refundForId}`)
  return [...metaParts, ...visibleTags].join(' ')
}

function getVisibleTransactionTags(tags?: string) {
  return parseTransactionMeta(tags).visibleTags
}

function getTransactionBookName(transaction: Transaction) {
  return parseTransactionMeta(transaction.tags).bookName || '日常账本'
}

function buildRefundSummaryMap(records: Transaction[]) {
  const map = new Map<number, RefundMeta>()
  for (const record of records) {
    if (record.type !== 'income') continue
    const refundForId = parseTransactionMeta(record.tags).refundForId
    if (!refundForId) continue
    const current = map.get(refundForId) ?? { sourceTransactionId: refundForId, refundedAmount: 0 }
    current.refundedAmount += Number(record.amount)
    map.set(refundForId, current)
  }
  return map
}

function getTransactionDisplayAmount(transaction: Transaction, refundSummaryMap: Map<number, RefundMeta>) {
  if (transaction.type !== 'expense') return Number(transaction.amount)
  const refundedAmount = refundSummaryMap.get(transaction.id)?.refundedAmount ?? 0
  return Math.max(0, Number(transaction.amount) - refundedAmount)
}

function filterTransactionsForSearch(
  records: Transaction[],
  filters: SearchFilters,
  refundSummaryMap: Map<number, RefundMeta>,
  categories: Category[],
  accounts: Account[],
) {
  const categoryMap = new Map(categories.map((item) => [item.id, item.name] as const))
  const accountMap = new Map(accounts.map((item) => [item.id, item.name] as const))
  const keywords = filters.noteKeywords
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean)

  return records.filter((record) => {
    const meta = parseTransactionMeta(record.tags)
    const displayAmount = getTransactionDisplayAmount(record, refundSummaryMap)
    const occur = dayjs(record.occurTime)
    const categoryName = categoryMap.get(record.categoryId ?? -1) ?? ''
    const accountName = accountMap.get(record.accountId) ?? ''
    const visibleTags = getVisibleTransactionTags(record.tags)

    if (filters.startDate && occur.isBefore(filters.startDate.startOf('day'))) return false
    if (filters.endDate && occur.isAfter(filters.endDate.endOf('day'))) return false
    if (filters.minAmount !== null && displayAmount < filters.minAmount) return false
    if (filters.maxAmount !== null && displayAmount > filters.maxAmount) return false
    if (filters.selectedBooks.length && !filters.selectedBooks.includes(getTransactionBookName(record))) return false
    if (filters.selectedAccounts.length && !filters.selectedAccounts.includes(accountName)) return false
    if (filters.selectedCategories.length && !filters.selectedCategories.includes(categoryName)) return false
    if (filters.selectedTags.length && !filters.selectedTags.every((tag) => visibleTags.includes(tag))) return false
    if (
      keywords.length &&
      !keywords.every((keyword) =>
        `${record.note ?? ''} ${categoryName} ${accountName} ${visibleTags.join(' ')}`.includes(keyword),
      )
    ) {
      return false
    }
    if (filters.selectedReimburse.length) {
      const matchesReimburse = filters.selectedReimburse.some((item) => {
        if (item === '所有报销') return meta.reimburseMode === 'reimburse'
        if (item === '不报销') return meta.reimburseMode !== 'reimburse'
        if (item === '待报销') return visibleTags.includes('待报销')
        if (item === '已报销') return visibleTags.includes('已报销')
        return false
      })
      if (!matchesReimburse) return false
    }
    if (filters.selectedOthers.length) {
      const matchesOthers = filters.selectedOthers.every((item) => {
        switch (item) {
          case '支出':
            return record.type === 'expense'
          case '收入':
            return record.type === 'income'
          case '退款':
            return Boolean(refundSummaryMap.get(record.id)?.refundedAmount) || Boolean(meta.refundForId) || /退款/.test(record.note ?? '')
          case '转账':
            return record.type === 'transfer'
          case '还款':
            return /还款/.test(record.note ?? '') || /还款/.test(categoryName)
          case '收款':
            return /收款/.test(record.note ?? '') || /收款/.test(categoryName)
          case '借入':
            return /借入/.test(record.note ?? '') || categoryName === '借入'
          case '借出':
            return /借出/.test(record.note ?? '') || categoryName === '借出'
          case '理财':
            return /理财/.test(record.note ?? '') || /理财/.test(categoryName)
          case '重复账单':
            return /重复/.test(record.note ?? '')
          case '带附件':
            return /附件/.test(record.note ?? '')
          case '不计入收支':
            return visibleTags.includes('不计入收支')
          case '仅计入收支':
            return visibleTags.includes('仅计入收支')
          case '不计入预算':
            return visibleTags.includes('不计入预算')
          case '仅计入预算':
            return visibleTags.includes('仅计入预算')
          case '优惠':
            return /优惠/.test(record.note ?? '') || visibleTags.includes('优惠')
          case '无优惠':
            return !(/优惠/.test(record.note ?? '') || visibleTags.includes('优惠'))
          default:
            return true
        }
      })
      if (!matchesOthers) return false
    }

    return true
  })
}

function pickCategoryIcon(name: string) {
  if (/餐|外卖|饭|食/.test(name)) return '🍜'
  if (/交通|地铁|打车|公交/.test(name)) return '🚇'
  if (/购物|超市|日用/.test(name)) return '🛍️'
  if (/住房|房租|水电/.test(name)) return '🏠'
  if (/工资|奖金|收入/.test(name)) return '💰'
  if (/转账|还款/.test(name)) return '🔁'
  return '🧾'
}

function resolveAccountBadge(name: string, type?: string) {
  const normalized = `${name}${type ?? ''}`
  if (/微信|wechat/i.test(normalized)) return '微'
  if (/支付宝|alipay/i.test(normalized)) return '支'
  if (/银行|bank|卡/.test(normalized)) return '银'
  if (/现金|cash/i.test(normalized)) return '现'
  return '账'
}

function buildSmartHints(note: string, categories: Array<{ name: string }>, accounts: Array<{ name: string }>): SmartHint {
  const text = note.trim()
  if (!text) return {}
  const amountMatch = text.match(/(\d+(?:\.\d{1,2})?)/)
  const category = categories.find((x) => text.includes(x.name))?.name
  const account =
    accounts.find((x) => text.includes(x.name))?.name ??
    (text.includes('微信') ? '微信' : text.includes('支付宝') ? '支付宝' : text.includes('银行卡') ? '银行卡' : undefined)
  const time = text.includes('昨天')
    ? '昨天'
    : text.includes('今天')
      ? '今天'
      : text.includes('明天')
        ? '明天'
        : text.match(/\d{1,2}:\d{2}/)?.[0]
  return {
    category,
    amount: amountMatch?.[1],
    account,
    time,
    book: text.includes('日常账本') ? '日常账本' : undefined,
  }
}

function parseNaturalOccurTime(text: string) {
  const source = text.trim()
  if (!source) return undefined
  let base = dayjs()
  if (source.includes('昨天')) base = base.subtract(1, 'day')
  if (source.includes('明天')) base = base.add(1, 'day')
  if (source.includes('前天')) base = base.subtract(2, 'day')

  const mmdd = source.match(/(\d{1,2})[-/.月](\d{1,2})/)
  if (mmdd) {
    base = base.month(Number(mmdd[1]) - 1).date(Number(mmdd[2]))
  }

  const timeMatch = source.match(/(\d{1,2}):(\d{2})/)
  if (timeMatch) {
    base = base.hour(Number(timeMatch[1])).minute(Number(timeMatch[2])).second(0)
  } else if (source.includes('中午')) {
    base = base.hour(12).minute(0).second(0)
  } else if (source.includes('下午')) {
    base = base.hour(15).minute(0).second(0)
  } else if (source.includes('晚上')) {
    base = base.hour(19).minute(0).second(0)
  } else if (source.includes('早上') || source.includes('早餐')) {
    base = base.hour(8).minute(0).second(0)
  }

  return base.format('YYYY-MM-DDTHH:mm:ss')
}

function inferFlowTypeFromText(text: string): FlowType {
  if (/转账|转入|转出|互转/.test(text)) return 'transfer'
  if (/工资|奖金|报销|补贴|收到|入账|盈利|中奖|兼职|借入|礼金/.test(text)) return 'income'
  return 'expense'
}

function guessCategoryNameFromText(text: string, flowType: FlowType, categories: Category[]) {
  const normalized = text.replace(/\s+/g, '')
  const flowCategories = categories.filter((item) => item.type === flowType)
  const byName = flowCategories.find((item) => normalized.includes(item.name))
  if (byName) return byName.name

  const keywordMap: Array<[RegExp, string]> =
    flowType === 'income'
      ? [
          [/报销/, '报销'],
          [/补贴/, '补贴'],
          [/二手|闲置/, '二手闲置'],
          [/工资/, '工资'],
          [/兼职|外快/, '兼职外快'],
          [/奖金/, '奖金'],
          [/借入/, '借入'],
          [/礼金|红包|人情/, '礼金人情'],
          [/理财|收益|盈利/, '理财盈利'],
          [/中奖/, '中奖'],
        ]
      : [
          [/早餐/, '早餐'],
          [/午餐|午饭|中午|米饭|快餐|盖饭|面|粉|外卖/, '午餐'],
          [/晚餐|晚饭|晚上吃饭|夜宵/, '晚餐'],
          [/药|药店/, '买药'],
          [/医院|挂号|门诊/, '医院'],
          [/保健|滋补/, '滋补保健'],
          [/打赏/, '打赏'],
          [/红包/, '红包'],
          [/借出/, '借出'],
          [/礼物/, '礼物'],
          [/长辈|孝敬/, '孝敬长辈'],
          [/培训|考试/, '培训考试'],
          [/书|杂志/, '书报杂志'],
          [/学费/, '学费'],
          [/家政|清洁/, '家政清洁'],
          [/车位/, '车位费'],
          [/房租|还贷/, '房租还贷'],
          [/物业/, '物业费'],
          [/燃气/, '燃气费'],
          [/水费/, '水费'],
          [/电费/, '电费'],
          [/话费|宽带|网费/, '话费宽带'],
          [/演出|live|音乐节/, '演出'],
          [/酒吧/, '酒吧'],
          [/桌游|棋牌/, '棋牌桌游'],
          [/按摩|足浴/, '足浴按摩'],
          [/健身|运动/, '运动健身'],
          [/电影|唱歌|ktv/, '电影唱歌'],
          [/旅游|度假/, '旅游度假'],
          [/保养|修车/, '保养修车'],
          [/飞机|机票/, '飞机'],
          [/火车|高铁/, '火车'],
          [/加油/, '加油'],
          [/停车/, '停车费'],
          [/公交|地铁/, '公共交通'],
          [/打车|滴滴/, '打车'],
          [/粮油|调味/, '粮油调味'],
          [/请客/, '请客吃饭'],
          [/生鲜|买菜|蔬菜|水果/, '生鲜食品'],
          [/零食/, '休闲零食'],
          [/饮料|酒水|奶茶|咖啡/, '饮料酒水'],
          [/装修|装饰/, '装修装饰'],
          [/办公/, '办公用品'],
          [/宠物/, '宠物用品'],
          [/服饰|运动鞋|球鞋|衣服/, '服饰运动'],
          [/母婴|玩具/, '母婴玩具'],
          [/腕表|配饰|首饰/, '配饰腕表'],
          [/电器|家电/, '生活电器'],
          [/充值|话费充值/, '虚拟充值'],
          [/手机|数码/, '手机数码'],
          [/美妆|护肤|个护/, '个护美妆'],
          [/家居|日用/, '日常家居'],
          [/慈善|捐助/, '慈善捐助'],
          [/理财/, '理财支出'],
          [/罚款|赔偿/, '罚款赔偿'],
        ]

  for (const [pattern, name] of keywordMap) {
    if (pattern.test(normalized)) {
      return name
    }
  }
  return flowCategories.find((item) => item.name === '其他')?.name ?? flowCategories[0]?.name
}

function guessAccountFromText(text: string, accounts: Account[]) {
  const normalized = text.replace(/\s+/g, '')
  const direct = accounts.find((account) => normalized.includes(account.name.replace(/\s+/g, '')))
  if (direct) return direct
  if (/微信/.test(normalized)) return accounts.find((item) => /微信/.test(item.name) || item.type === 'wechat')
  if (/支付宝/.test(normalized)) return accounts.find((item) => /支付宝/.test(item.name) || item.type === 'alipay')
  if (/银行卡|银行|储蓄卡/.test(normalized)) return accounts.find((item) => item.type === 'bank_card')
  if (/现金/.test(normalized)) return accounts.find((item) => item.type === 'cash')
  return undefined
}

function buildSmartEntryDraft(note: string, categories: Category[], accounts: Account[], bookName: string): SmartEntryDraft {
  const text = note.trim()
  if (!text) return {}
  const flowType = inferFlowTypeFromText(text)
  const categoryName = flowType === 'transfer' ? undefined : guessCategoryNameFromText(text, flowType, categories)
  const category = categoryName ? categories.find((item) => item.type === flowType && item.name === categoryName) : undefined
  const amountMatch = text.match(/(\d+(?:\.\d{1,2})?)/)
  const account = flowType === 'transfer' ? undefined : guessAccountFromText(text, accounts)
  const occurTime = parseNaturalOccurTime(text)
  return {
    flowType,
    categoryId: category?.id,
    categoryName: categoryName,
    amountExpr: amountMatch?.[1],
    accountId: account?.id,
    accountName: account?.name,
    occurTime,
    timeLabel: occurTime ? dayjs(occurTime).format('MM-DD HH:mm') : undefined,
    bookName: text.includes('账本') ? bookName : bookName,
  }
}

function normalizeExpr(expr: string) {
  return expr.replace(/[^0-9+\-*/.]/g, '').replace(/([+\-*/]){2,}/g, '$1')
}

function calcExpressionValue(expr: string) {
  const safe = normalizeExpr(expr)
  if (!safe) return 0
  try {
    const value = Function(`"use strict"; return (${safe})`)()
    if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) return 0
    return Number(value.toFixed(2))
  } catch {
    return 0
  }
}

function buildSummary(records: Transaction[]) {
  const expense = records.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0)
  const income = records.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0)
  return { expense, income, balance: income - expense }
}

function buildTrend(records: Transaction[], tab: StatsTab, from: Dayjs, to: Dayjs) {
  const result: Array<{ key: string; expense: number; income: number }> = []
  if (tab === 'year') {
    for (let m = 1; m <= 12; m += 1) {
      const monthRecords = records.filter((x) => dayjs(x.occurTime).month() + 1 === m)
      const expense = monthRecords.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0)
      const income = monthRecords.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0)
      result.push({ key: `${m}月`, expense, income })
    }
    return result
  }
  let cursor = from.startOf('day')
  while (cursor.isBefore(to) || cursor.isSame(to, 'day')) {
    const dateKey = cursor.format('YYYY-MM-DD')
    const daily = records.filter((x) => dayjs(x.occurTime).format('YYYY-MM-DD') === dateKey)
    const expense = daily.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0)
    const income = daily.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0)
    result.push({ key: cursor.format('MM/DD'), expense, income })
    cursor = cursor.add(1, 'day')
  }
  return result
}

function buildCategoryRows(
  records: Transaction[],
  categories: Array<{ id: number; name: string }>,
  kind: 'expense' | 'income',
  useSecondary = false,
) {
  const map = new Map<number, string>()
  categories.forEach((c) => map.set(c.id, c.name))
  const filtered = records.filter((x) => x.type === kind && x.categoryId)
  const total = filtered.reduce((s, x) => s + Number(x.amount), 0)
  const grouped = new Map<string, { id: number; name: string; amount: number; count: number; categoryIds: number[] }>()
  filtered.forEach((t) => {
    const categoryId = t.categoryId!
    const categoryName = map.get(categoryId) ?? `分类${categoryId}`
    const primaryName = kind === 'expense' ? resolveExpensePrimaryName(categoryName) ?? categoryName : categoryName
    const groupedName = useSecondary
      ? primaryName === categoryName
        ? categoryName
        : `${primaryName}-${categoryName}`
      : primaryName
    const groupedId = useSecondary ? categoryId : categories.find((item) => item.name === primaryName)?.id ?? categoryId
    const key = `${groupedId}:${groupedName}`
    const prev = grouped.get(key) ?? { id: groupedId, name: groupedName, amount: 0, count: 0, categoryIds: [] }
    grouped.set(key, {
      ...prev,
      amount: prev.amount + Number(t.amount),
      count: prev.count + 1,
      categoryIds: prev.categoryIds.includes(categoryId) ? prev.categoryIds : [...prev.categoryIds, categoryId],
    })
  })
  return Array.from(grouped.values())
    .map((row) => ({
      id: row.id,
      categoryIds: row.categoryIds,
      name: row.name,
      amount: row.amount,
      percent: total > 0 ? (row.amount / total) * 100 : 0,
      count: row.count,
    }))
    .sort((a, b) => b.amount - a.amount)
}

function buildReportRows(records: Transaction[], tab: StatsTab, from: Dayjs, to: Dayjs) {
  if (tab === 'year') {
    const rows = []
    for (let m = 1; m <= 12; m += 1) {
      const monthRecords = records.filter((x) => dayjs(x.occurTime).month() + 1 === m)
      const income = monthRecords.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0)
      const expense = monthRecords.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0)
      rows.push({ label: `${m}月`, income, expense, balance: income - expense })
    }
    return rows
  }
  const rows = []
  let cursor = from.startOf('day')
  while (cursor.isBefore(to) || cursor.isSame(to, 'day')) {
    const k = cursor.format('YYYY-MM-DD')
    const dayRows = records.filter((x) => dayjs(x.occurTime).format('YYYY-MM-DD') === k)
    const income = dayRows.filter((x) => x.type === 'income').reduce((s, x) => s + Number(x.amount), 0)
    const expense = dayRows.filter((x) => x.type === 'expense').reduce((s, x) => s + Number(x.amount), 0)
    rows.push({ label: `${cursor.date()}日`, income, expense, balance: income - expense })
    cursor = cursor.add(1, 'day')
  }
  return rows
}
