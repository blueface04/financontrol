export type Currency = 'DOP' | 'USD' | 'EUR'
export type TransactionType = 'income' | 'expense'
export type RecurrenceFrequency = 'monthly' | 'biweekly'
export type ThemeMode = 'light' | 'dark'
export type NavSection = 'dashboard' | 'settings' | 'support'
export type DashboardAnchor = 'overview' | 'budgets' | 'goals' | 'reports' | 'transactions'
export type SettingsView = 'main' | 'profile' | 'language' | 'region' | 'notifications' | 'security' | 'data'
export type BudgetAlertLevel = 'normal' | 'warning' | 'exceeded'
export type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

export type Transaction = {
  id: string
  user_id: string
  type: TransactionType
  description: string
  amount: number
  currency: Currency
  category: string
  transaction_date: string
  is_recurring?: boolean
  recurrence_frequency?: RecurrenceFrequency | null
  created_at: string
}

export type TransactionInput = Omit<Transaction, 'id' | 'user_id' | 'created_at'>

export type Budget = {
  id: string
  user_id: string
  category: string
  monthly_limit: number
  currency: Currency
  month: number
  year: number
  created_at: string
}

export type BudgetInput = Omit<Budget, 'id' | 'user_id' | 'created_at'>

export type SavingsGoal = {
  id: string
  user_id: string
  title: string
  target_amount: number
  current_amount: number
  currency: Currency
  target_date: string | null
  created_at: string
}

export type GoalInput = Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>

export type Preferences = {
  theme: ThemeMode
  defaultCurrency: Currency
  alertThreshold: number
}

/** Resultado de una operación: null si fue bien, o el mensaje de error. */
export type ActionResult = string | null
